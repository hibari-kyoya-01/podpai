import {
  createSupabaseAirQualityCacheRepo,
  getAirQualityForecastForLocation,
} from '../_shared/air-quality.ts';
import { corsHeaders, handleCorsPreflight } from '../_shared/cors.ts';
import { AppError, jsonError, jsonSuccess } from '../_shared/errors.ts';
import {
  encryptLineUserId,
  hashLineUserId,
  verifyLineSignature,
} from '../_shared/line-crypto.ts';
import {
  buildDailyPm25FlexMessage,
  buildStaticQaReply,
  DEFAULT_LINE_QUICK_REPLY,
  detectQaIntent,
  type LineMessagePayload,
} from '../_shared/line-messages.ts';
import { logEvent } from '../_shared/logger.ts';
import { getSupabaseAdmin } from '../_shared/supabase.ts';

interface LineWebhookEvent {
  type: string;
  replyToken?: string;
  source?: {
    type?: string;
    userId?: string;
  };
  message?: {
    type?: string;
    text?: string;
  };
}

function extractLinkCodeFromText(text: string): string | null {
  const trimmed = text.trim().toUpperCase();
  const prefixed = trimmed.match(/^LINK[:\s-]+([A-Z0-9]{6,12})$/);
  if (prefixed) return prefixed[1];

  const standalone = trimmed.match(/^([A-Z0-9]{8})$/);
  if (standalone) return standalone[1];

  return null;
}

async function replyLineMessages(
  replyToken: string,
  messages: LineMessagePayload[],
  accessToken: string,
): Promise<void> {
  if (!replyToken || !accessToken || messages.length === 0) return;

  const res = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ replyToken, messages }),
  });

  if (!res.ok) {
    logEvent('warn', 'line_reply_failed', { status: res.status });
  }
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (req.method === 'HEAD') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const endpoint = 'line-webhook';

  try {
    if (req.method !== 'POST') {
      throw new AppError(
        'METHOD_NOT_ALLOWED',
        `ไม่รองรับ HTTP method ${req.method}`,
        405,
      );
    }

    const channelSecret = Deno.env.get('LINE_CHANNEL_SECRET')?.trim();
    const channelAccessToken =
      Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN')?.trim() ?? '';
    const encryptionKey =
      Deno.env.get('LINE_ID_ENCRYPTION_KEY')?.trim() ?? channelSecret ?? '';
    const hashSalt =
      Deno.env.get('LINE_ID_HASH_SALT')?.trim() ?? channelSecret ?? 'podpai';

    if (!channelSecret) {
      throw new AppError(
        'INTERNAL_ERROR',
        'ยังไม่ได้ตั้งค่า LINE_CHANNEL_SECRET',
        500,
      );
    }

    const rawBody = await req.text();
    const signature = req.headers.get('x-line-signature');
    const isValid = await verifyLineSignature(
      rawBody,
      signature,
      channelSecret,
    );

    if (!isValid) {
      throw new AppError(
        'INVALID_INPUT',
        'ลายเซ็น LINE Webhook ไม่ถูกต้อง',
        401,
      );
    }

    const payload = JSON.parse(rawBody) as { events?: LineWebhookEvent[] };
    const events = Array.isArray(payload.events) ? payload.events : [];
    const supabase = getSupabaseAdmin();
    const cacheRepo = createSupabaseAirQualityCacheRepo(supabase);

    for (const event of events) {
      const lineUserId = event.source?.userId;
      if (!lineUserId) continue;

      const userHash = await hashLineUserId(lineUserId, hashSalt);

      if (event.type === 'unfollow') {
        await supabase
          .from('line_links')
          .update({
            status: 'unlinked',
            unlinked_at: new Date().toISOString(),
          })
          .eq('line_user_id_hash', userHash)
          .eq('status', 'linked');

        logEvent('info', 'line_user_unfollowed', { request_id: requestId });
        continue;
      }

      if (event.type === 'follow' && event.replyToken) {
        await replyLineMessages(
          event.replyToken,
          [
            {
              type: 'text',
              text:
                'ยินดีต้อนรับสู่ "ปอดภัย" 🌿\n' +
                'หากคุณกดเชื่อมต่อมาจากหน้าเว็บ กรุณาส่งรหัส LINK:XXXXXXXX เพื่อเริ่มรับแจ้งเตือนฝุ่น PM2.5 รายวัน หรือกดปุ่มด้านล่างได้เลยครับ',
              quickReply: DEFAULT_LINE_QUICK_REPLY,
            },
          ],
          channelAccessToken,
        );
        continue;
      }

      if (event.type !== 'message' || event.message?.type !== 'text') {
        continue;
      }

      const incomingText = event.message.text ?? '';
      const code = extractLinkCodeFromText(incomingText);

      // 1) กรณีส่ง Link Code เพื่อจับคู่ session_id <-> LINE user
      if (code) {
        try {
          const { data: linkRow, error: lookupErr } = await supabase
            .from('line_links')
            .select(
              'id, session_id, location_id, status, code_expires_at, alert_pm25_threshold',
            )
            .eq('link_code', code)
            .maybeSingle();

          if (lookupErr) {
            logEvent('error', 'line_link_lookup_failed', {
              request_id: requestId,
              code: lookupErr.code,
              message: lookupErr.message,
            });
            if (event.replyToken) {
              await replyLineMessages(
                event.replyToken,
                [
                  {
                    type: 'text',
                    text: 'ขออภัย ระบบไม่สามารถตรวจสอบรหัสเชื่อมต่อได้ในขณะนี้ กรุณาลองใหม่อีกครั้งครับ',
                    quickReply: DEFAULT_LINE_QUICK_REPLY,
                  },
                ],
                channelAccessToken,
              );
            }
            continue;
          }

          if (!linkRow) {
            if (event.replyToken) {
              await replyLineMessages(
                event.replyToken,
                [
                  {
                    type: 'text',
                    text: 'ไม่พบรหัสเชื่อมต่อนี้ในระบบครับ (อาจหมดอายุหรือยังไม่ถูกสร้างบนเซิร์ฟเวอร์) กรุณากดสร้างรหัสใหม่จากหน้าเว็บปอดภัย',
                    quickReply: DEFAULT_LINE_QUICK_REPLY,
                  },
                ],
                channelAccessToken,
              );
            }
            continue;
          }

          if (linkRow.status !== 'pending') {
            if (event.replyToken) {
              await replyLineMessages(
                event.replyToken,
                [
                  {
                    type: 'text',
                    text:
                      linkRow.status === 'linked'
                        ? 'รหัสนี้ถูกเชื่อมต่อเรียบร้อยแล้วครับ ระบบจะแจ้งเตือนค่าฝุ่นให้คุณทุกเช้า 07:00 น.'
                        : 'รหัสเชื่อมต่อนี้หมดอายุแล้ว กรุณากดสร้างรหัสใหม่จากหน้าเว็บปอดภัย',
                    quickReply: DEFAULT_LINE_QUICK_REPLY,
                  },
                ],
                channelAccessToken,
              );
            }
            continue;
          }

          if (new Date(linkRow.code_expires_at).getTime() <= Date.now()) {
            await supabase
              .from('line_links')
              .update({ status: 'expired' })
              .eq('id', linkRow.id);

            if (event.replyToken) {
              await replyLineMessages(
                event.replyToken,
                [
                  {
                    type: 'text',
                    text: 'รหัสเชื่อมต่อหมดอายุแล้ว (เกิน 15 นาที) กรุณากดสร้างรหัสใหม่จากหน้าเว็บครับ',
                    quickReply: DEFAULT_LINE_QUICK_REPLY,
                  },
                ],
                channelAccessToken,
              );
            }
            continue;
          }

          const encryptedUserId = await encryptLineUserId(
            lineUserId,
            encryptionKey,
          );

          const { error: updateErr } = await supabase
            .from('line_links')
            .update({
              status: 'linked',
              line_user_id_hash: userHash,
              line_user_id_encrypted: encryptedUserId,
              linked_at: new Date().toISOString(),
            })
            .eq('id', linkRow.id)
            .eq('status', 'pending');

          if (updateErr) {
            logEvent('error', 'line_link_update_failed', {
              request_id: requestId,
              line_link_id: linkRow.id,
              code: updateErr.code,
              message: updateErr.message,
            });
            if (event.replyToken) {
              await replyLineMessages(
                event.replyToken,
                [
                  {
                    type: 'text',
                    text: 'ขออภัย ไม่สามารถบันทึกการเชื่อมต่อบัญชีได้ในขณะนี้ กรุณากดสร้างรหัสใหม่จากหน้าเว็บแล้วลองอีกครั้งครับ',
                    quickReply: DEFAULT_LINE_QUICK_REPLY,
                  },
                ],
                channelAccessToken,
              );
            }
            continue;
          }

          logEvent('info', 'line_link_paired', {
            request_id: requestId,
            line_link_id: linkRow.id,
            session_id: linkRow.session_id,
          });

          if (event.replyToken) {
            await replyLineMessages(
              event.replyToken,
              [
                {
                  type: 'text',
                  text: `เชื่อมต่อสำเร็จแล้วครับ! ✅\n\nปอดภัยจะช่วยติดตามค่าฝุ่น PM2.5 ในพื้นที่ของคุณ (รวมพยากรณ์ล่วงหน้า 3 วัน) และส่งแจ้งเตือนทุกเช้า 07:00 น. เมื่อค่าฝุ่นเกิน ${linkRow.alert_pm25_threshold} µg/m³\n\n*ค่าประมาณเพื่อสร้างความตระหนักรู้ ไม่ใช่คำแนะนำทางการแพทย์`,
                  quickReply: DEFAULT_LINE_QUICK_REPLY,
                },
              ],
              channelAccessToken,
            );
          }
        } catch (linkErr) {
          logEvent('error', 'line_link_unexpected_error', {
            request_id: requestId,
            message: linkErr instanceof Error ? linkErr.message : String(linkErr),
          });
          if (event.replyToken) {
            await replyLineMessages(
              event.replyToken,
              [
                {
                  type: 'text',
                  text: 'ขออภัย เกิดข้อผิดพลาดระหว่างเชื่อมต่อรหัส กรุณากดสร้างรหัสใหม่จากหน้าเว็บแล้วลองอีกครั้งครับ',
                  quickReply: DEFAULT_LINE_QUICK_REPLY,
                },
              ],
              channelAccessToken,
            );
          }
        }
        continue;
      }

      // 2) Hybrid Q&A Flow (ตรวจ Red-flag อาการฉุกเฉินก่อนเสมอ + Quick Reply)
      if (!event.replyToken) continue;

      const intent = detectQaIntent(incomingText);

      if (intent === 'unlink') {
        await supabase
          .from('line_links')
          .update({
            status: 'unlinked',
            unlinked_at: new Date().toISOString(),
          })
          .eq('line_user_id_hash', userHash)
          .eq('status', 'linked');

        await replyLineMessages(
          event.replyToken,
          [
            {
              type: 'text',
              text: 'ยกเลิกการรับแจ้งเตือนรายวันเรียบร้อยแล้วครับ หากต้องการเปิดใช้งานอีกครั้ง สามารถเชื่อมต่อใหม่จากหน้าเว็บปอดภัยได้ตลอดเวลา',
              quickReply: DEFAULT_LINE_QUICK_REPLY,
            },
          ],
          channelAccessToken,
        );
        continue;
      }

      if (intent === 'check_pm25') {
        const { data: linked } = await supabase
          .from('line_links')
          .select('session_id, location_id, alert_pm25_threshold')
          .eq('line_user_id_hash', userHash)
          .eq('status', 'linked')
          .order('linked_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!linked) {
          await replyLineMessages(
            event.replyToken,
            [
              {
                type: 'text',
                text: 'คุณยังไม่ได้เชื่อมต่อพื้นที่กับ LINE ครับ กรุณาเลือกพื้นที่บนหน้าเว็บปอดภัยแล้วกดเชื่อมต่อ LINE OA เพื่อดูค่าฝุ่นประจำพื้นที่ของคุณ',
                quickReply: DEFAULT_LINE_QUICK_REPLY,
              },
            ],
            channelAccessToken,
          );
          continue;
        }

        const { data: locRow } = linked.location_id
          ? await supabase
              .from('locations')
              .select('lat, lng, district_name, province_name')
              .eq('id', linked.location_id)
              .maybeSingle()
          : await supabase
              .from('locations')
              .select('lat, lng, district_name, province_name')
              .eq('session_id', linked.session_id)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();

        if (!locRow) {
          await replyLineMessages(
            event.replyToken,
            [
              {
                type: 'text',
                text: 'ไม่พบพิกัดที่บันทึกไว้ กรุณาเลือกพื้นที่ใหม่บนหน้าเว็บครับ',
                quickReply: DEFAULT_LINE_QUICK_REPLY,
              },
            ],
            channelAccessToken,
          );
          continue;
        }

        const forecast = await getAirQualityForecastForLocation({
          lat: Number(locRow.lat),
          lng: Number(locRow.lng),
          alertThreshold: Number(linked.alert_pm25_threshold ?? 37.5),
          cacheRepo,
        });

        const areaName =
          [locRow.district_name, locRow.province_name]
            .filter(Boolean)
            .join(', ') || 'พื้นที่ของคุณ';
        const flexMsg = buildDailyPm25FlexMessage({
          areaName,
          todayPm25: forecast.days[0]?.pm25_avg ?? null,
          forecast,
        });

        await replyLineMessages(event.replyToken, [flexMsg], channelAccessToken);
        continue;
      }

      const staticReply = buildStaticQaReply(intent);
      await replyLineMessages(event.replyToken, [staticReply], channelAccessToken);
    }

    return jsonSuccess({ received: events.length }, 200, requestId);
  } catch (err) {
    return jsonError(err, requestId, endpoint);
  }
});
