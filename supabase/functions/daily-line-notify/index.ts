import {
  createSupabaseAirQualityCacheRepo,
  formatBangkokDate,
  getAirQualityForecastForLocation,
} from '../_shared/air-quality.ts';
import { AppError, jsonError, jsonSuccess } from '../_shared/errors.ts';
import { decryptLineUserId, timingSafeEqual } from '../_shared/line-crypto.ts';
import {
  buildDailyPm25FlexMessage,
  type LineMessagePayload,
} from '../_shared/line-messages.ts';
import { logEvent } from '../_shared/logger.ts';
import { getSupabaseAdmin } from '../_shared/supabase.ts';

async function pushLineMessage(
  toUserId: string,
  message: LineMessagePayload,
  accessToken: string,
): Promise<{ ok: boolean; status: number }> {
  const res = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      to: toUserId,
      messages: [message],
    }),
  });
  return { ok: res.ok, status: res.status };
}

/**
 * Daily 07:00 AM Cron Job สำหรับแจ้งเตือนค่าฝุ่นวันนี้และพยากรณ์ล่วงหน้า 3 วันผ่าน LINE Flex Message
 * ข้อจำกัด (CLAUDE.md & schema.sql): ห้าม log หรือเก็บข้อมูลสุขภาพลง notification_logs
 */
Deno.serve(async (req: Request) => {
  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const endpoint = 'daily-line-notify';

  try {
    if (req.method !== 'POST') {
      throw new AppError(
        'METHOD_NOT_ALLOWED',
        `ไม่รองรับ HTTP method ${req.method}`,
        405,
      );
    }

    const cronSecret = Deno.env.get('CRON_SECRET')?.trim();
    const rawAuth = req.headers.get('authorization')?.trim() ?? '';
    const bearerMatch = rawAuth.match(/^Bearer\s+(.+)$/i);
    const authToken = bearerMatch ? bearerMatch[1].trim() : '';
    if (!cronSecret || !authToken || !timingSafeEqual(authToken, cronSecret)) {
      throw new AppError(
        'INVALID_INPUT',
        'ไม่ได้รับอนุญาตให้รัน Cron Job',
        401,
      );
    }

    const channelAccessToken =
      Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN')?.trim();
    const channelSecret = Deno.env.get('LINE_CHANNEL_SECRET')?.trim() ?? '';
    const encryptionKey =
      Deno.env.get('LINE_ID_ENCRYPTION_KEY')?.trim() ?? channelSecret;

    if (!channelAccessToken || !encryptionKey) {
      throw new AppError(
        'INTERNAL_ERROR',
        'ยังไม่ได้ตั้งค่า LINE credentials',
        500,
      );
    }

    const supabase = getSupabaseAdmin();
    const cacheRepo = createSupabaseAirQualityCacheRepo(supabase);
    const todayStr = formatBangkokDate(new Date());

    const { data: activeLinks, error: linksErr } = await supabase
      .from('line_links')
      .select(
        'id, session_id, location_id, line_user_id_encrypted, alert_pm25_threshold',
      )
      .eq('status', 'linked')
      .not('line_user_id_encrypted', 'is', null);

    if (linksErr) {
      throw new AppError(
        'DATABASE_ERROR',
        'ไม่สามารถดึงรายการแจ้งเตือนได้',
        500,
      );
    }

    let sentCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const link of activeLinks ?? []) {
      // 1. ตรวจสอบ deduplication ว่าส่งวันนี้ไปแล้วหรือยัง
      const { data: alreadySent } = await supabase
        .from('notification_logs')
        .select('id')
        .eq('line_link_id', link.id)
        .eq('notification_date', todayStr)
        .eq('status', 'sent')
        .maybeSingle();

      if (alreadySent) {
        skippedCount++;
        continue;
      }

      // 2. ดึง location ล่าสุดของ user
      const { data: locRow } = link.location_id
        ? await supabase
            .from('locations')
            .select('id, lat, lng, district_name, province_name')
            .eq('id', link.location_id)
            .maybeSingle()
        : await supabase
            .from('locations')
            .select('id, lat, lng, district_name, province_name')
            .eq('session_id', link.session_id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();

      if (!locRow) {
        skippedCount++;
        continue;
      }

      // 3. เช็คพยากรณ์ 3 วัน (รวมวันนี้) จาก Open-Meteo
      const threshold = Number(link.alert_pm25_threshold ?? 37.5);
      const forecast = await getAirQualityForecastForLocation({
        lat: Number(locRow.lat),
        lng: Number(locRow.lng),
        alertThreshold: threshold,
        cacheRepo,
      });

      const todayPm25 = forecast.days[0]?.pm25_avg ?? null;
      if (!forecast.advance_alert_recommended) {
        await supabase.from('notification_logs').insert({
          line_link_id: link.id,
          location_id: locRow.id,
          notification_date: todayStr,
          pm25_value: todayPm25,
          status: 'skipped',
        });
        skippedCount++;
        continue;
      }

      // 4. ถอดรหัส line_user_id เฉพาะตอนส่งจริง (ห้าม log) และส่งเป็น Flex Message
      try {
        const lineUserId = await decryptLineUserId(
          String(link.line_user_id_encrypted),
          encryptionKey,
        );
        const areaName =
          [locRow.district_name, locRow.province_name]
            .filter(Boolean)
            .join(', ') || 'พื้นที่ของคุณ';

        const flexMessage = buildDailyPm25FlexMessage({
          areaName,
          todayPm25,
          forecast,
        });

        const pushRes = await pushLineMessage(
          lineUserId,
          flexMessage,
          channelAccessToken,
        );

        await supabase.from('notification_logs').insert({
          line_link_id: link.id,
          location_id: locRow.id,
          notification_date: todayStr,
          pm25_value: forecast.peak_pm25_avg ?? todayPm25,
          status: pushRes.ok ? 'sent' : 'failed',
          error_code: pushRes.ok ? null : `LINE_HTTP_${pushRes.status}`,
        });

        if (pushRes.ok) {
          sentCount++;
        } else {
          failedCount++;
        }
      } catch (err) {
        failedCount++;
        await supabase.from('notification_logs').insert({
          line_link_id: link.id,
          location_id: locRow.id,
          notification_date: todayStr,
          pm25_value: todayPm25,
          status: 'failed',
          error_code: 'PUSH_FAILED',
          error_summary:
            err instanceof Error ? err.message.slice(0, 120) : 'unknown_error',
        });
      }
    }

    logEvent('info', 'daily_line_notify_completed', {
      request_id: requestId,
      date: todayStr,
      sent: sentCount,
      skipped: skippedCount,
      failed: failedCount,
    });

    return jsonSuccess(
      {
        date: todayStr,
        sent: sentCount,
        skipped: skippedCount,
        failed: failedCount,
      },
      200,
      requestId,
    );
  } catch (err) {
    return jsonError(err, requestId, endpoint);
  }
});
