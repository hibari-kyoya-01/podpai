import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { AppError } from './errors.ts';

let cachedClient: SupabaseClient | null = null;

/**
 * สร้าง Supabase client ด้วย service_role key สำหรับใช้งานภายใน Edge Functions
 * (RLS เปิดไว้ใน DB เพื่อกัน direct anon access จึงต้องจัดการสิทธิ์ session ในชั้นนี้)
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (cachedClient) {
    return cachedClient;
  }

  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !serviceRoleKey) {
    throw new AppError(
      'INTERNAL_ERROR',
      'ยังไม่ได้ตั้งค่าการเชื่อมต่อฐานข้อมูล',
      500,
    );
  }

  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return cachedClient;
}
