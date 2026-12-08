import { z } from 'npm:zod@3.24.2';
import { handleCorsPreflight } from '../_shared/cors.ts';
import {
  AppError,
  jsonError,
  jsonSuccess,
  parseJsonBody,
} from '../_shared/errors.ts';
import { logEvent } from '../_shared/logger.ts';
import {
  extractSessionId,
  requireValidSession,
} from '../_shared/session.ts';
import { getSupabaseAdmin } from '../_shared/supabase.ts';
import { parseWithSchema, UUID_SCHEMA } from '../_shared/validation.ts';

const RESULT_CARDS_BUCKET = 'result-cards';
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 วัน (ลดภาระ storage และป้องกันลิงก์ค้างถาวร)
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

const UploadCardSchema = z.object({
  session_id: UUID_SCHEMA.optional(),
  risk_result_id: UUID_SCHEMA,
  ratio: z.enum(['1x1', '9x16']),
  image_base64: z.string().min(100),
});

function decodeBase64Png(input: string): Uint8Array {
  const clean = input.replace(/^data:image\/png;base64,/, '').trim();
  const binaryStr = atob(clean);
  if (binaryStr.length > MAX_IMAGE_BYTES) {
    throw new AppError(
      'INVALID_INPUT',
      'ขนาดไฟล์ภาพการ์ดเกินกำหนด (สูงสุด 2MB)',
      400,
    );
  }
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

/**
 * สร้างชื่อไฟล์แบบสุ่มที่คาดเดาไม่ได้ (ห้ามใช้ session_id ตรงๆ ในชื่อไฟล์หรือ URL สาธารณะ)
 * อ้างอิง: docs/prompts/04-integration.md ข้อ 2
 */
function generateUnpredictableCardPath(ratio: '1x1' | '9x16'): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const randomToken = Array.from(bytes, (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
  return `cards/${randomToken}-${ratio}.png`;
}

Deno.serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
  const endpoint = 'result-card';

  try {
    if (req.method !== 'POST') {
      throw new AppError(
        'METHOD_NOT_ALLOWED',
        `ไม่รองรับ HTTP method ${req.method}`,
        405,
      );
    }

    const rawBody = await parseJsonBody(req);
    const body = parseWithSchema(
      UploadCardSchema,
      rawBody,
      'ข้อมูลอัปโหลดการ์ดผลลัพธ์ไม่ถูกต้อง',
    );
    const sessionId = extractSessionId(req, body.session_id);

    const supabase = getSupabaseAdmin();
    await requireValidSession(supabase, sessionId);

    // 1. ตรวจสอบว่า risk_result_id เป็นของ session_id นี้จริง และเช็คว่ามีรูปแคชไว้แล้วหรือไม่
    const column = body.ratio === '1x1' ? 'card_1x1_path' : 'card_9x16_path';
    const { data: riskRow, error: riskErr } = await supabase
      .from('risk_results')
      .select('id, session_id, card_1x1_path, card_9x16_path')
      .eq('id', body.risk_result_id)
      .eq('session_id', sessionId)
      .maybeSingle();

    if (riskErr) {
      throw new AppError('DATABASE_ERROR', 'ไม่สามารถตรวจสอบผลลัพธ์ได้', 500);
    }
    if (!riskRow) {
      throw new AppError('INVALID_INPUT', 'ไม่พบข้อมูลผลลัพธ์สำหรับเซสชันนี้', 404);
    }

    const existingPath =
      body.ratio === '1x1' ? riskRow.card_1x1_path : riskRow.card_9x16_path;

    if (existingPath) {
      const { data: signedData, error: signErr } = await supabase.storage
        .from(RESULT_CARDS_BUCKET)
        .createSignedUrl(existingPath, SIGNED_URL_TTL_SECONDS);

      if (!signErr && signedData?.signedUrl) {
        return jsonSuccess(
          {
            storage_path: existingPath,
            signed_url: signedData.signedUrl,
            expires_at: new Date(
              Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
            ).toISOString(),
            cache_hit: true,
          },
          200,
          requestId,
        );
      }
    }

    // 2. อัปโหลดไฟล์ใหม่ด้วยชื่อไฟล์แบบสุ่ม
    const pngBytes = decodeBase64Png(body.image_base64);
    const storagePath = generateUnpredictableCardPath(body.ratio);

    const { error: uploadErr } = await supabase.storage
      .from(RESULT_CARDS_BUCKET)
      .upload(storagePath, pngBytes, {
        contentType: 'image/png',
        cacheControl: 'public, max-age=604800, immutable',
        upsert: false,
      });

    if (uploadErr) {
      throw new AppError(
        'INTERNAL_ERROR',
        'ไม่สามารถบันทึกรูปการ์ดลง Storage ได้',
        500,
      );
    }

    // 3. อัปเดต path ลง risk_results เพื่อใช้ซ้ำโดยไม่ต้องสร้างใหม่
    await supabase
      .from('risk_results')
      .update({ [column]: storagePath })
      .eq('id', body.risk_result_id)
      .eq('session_id', sessionId);

    const { data: signedData, error: signErr } = await supabase.storage
      .from(RESULT_CARDS_BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);

    if (signErr || !signedData?.signedUrl) {
      throw new AppError(
        'INTERNAL_ERROR',
        'ไม่สามารถสร้างลิงก์ดาวน์โหลดการ์ดได้',
        500,
      );
    }

    logEvent('info', 'result_card_stored', {
      request_id: requestId,
      session_id: sessionId,
      risk_result_id: body.risk_result_id,
      ratio: body.ratio,
    });

    return jsonSuccess(
      {
        storage_path: storagePath,
        signed_url: signedData.signedUrl,
        expires_at: new Date(
          Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
        ).toISOString(),
        cache_hit: false,
      },
      201,
      requestId,
    );
  } catch (err) {
    return jsonError(err, requestId, endpoint);
  }
});
