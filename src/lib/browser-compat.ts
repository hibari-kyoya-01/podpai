/**
 * ตรวจสอบว่าเป็น In-App Browser (เช่น Instagram, Facebook, LINE) หรือไม่
 * เนื่องจากเบราว์เซอร์เหล่านี้มักจำกัดการดาวน์โหลดไฟล์ <a download="...">.png
 */
export function isRestrictedInAppBrowser(userAgent: string): boolean {
  if (!userAgent) return false;
  return /Instagram|FBAN|FBAV|FB_IAB|Line\//i.test(userAgent);
}
