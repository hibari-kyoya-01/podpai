// จำลองการแตะบนจอมือถือ 375px (touch) ของช่องค้นหาพื้นที่: แตะรายการ / กด Enter / แตะนอกช่อง
// ใช้: BASE_URL=http://localhost:3000 node tests/e2e/mobile-search-tap.mjs   (ต้องมี playwright ติดตั้งแยก ไม่อยู่ใน dependencies; CHROME_PATH ระบุได้)
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const errors = [];

async function openSearch() {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /เช็กอากาศแถวบ้านคุณเลย/ }).tap();
  const input = page.getByRole('combobox');
  await input.waitFor();
  return { ctx, page, input };
}

async function expectArrived(page, label) {
  await page.getByText('PM2.5 วันนี้ที่').waitFor({ timeout: 8000 }); // เข้าสู่ส่วนเล่าเรื่อง = ดึงข้อมูลและเปลี่ยนหน้าแล้ว
  assert.equal(await page.getByRole('listbox').count(), 0, `${label}: dropdown ต้องปิดหลังเลือก`);
  assert.match((await page.getByText(/^พื้นที่ที่เลือก/).textContent()) ?? '', /สามวา/, `${label}: ต้องแสดงพื้นที่ที่เลือก`);
}

// 1) แตะเขต
{
  const { ctx, page, input } = await openSearch();
  await input.tap();
  await input.fill('คลองสามวา');
  await page.getByRole('option').first().waitFor();
  // ไม่มีเลเยอร์อื่นบังรายการ: จุดกึ่งกลางของทุกรายการที่มองเห็นต้องเป็นรายการนั้นเอง
  const covered = await page.evaluate(() =>
    [...document.querySelectorAll('[role=option]')].slice(0, 3).filter((li) => {
      const r = li.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !hit || !li.contains(hit);
    }).length,
  );
  assert.equal(covered, 0, 'มีเลเยอร์บังรายการ');
  await page.getByRole('option').first().locator('button').tap();
  await expectArrived(page, 'แตะเขต');
  await ctx.close();
}

// 2) แตะแขวง (แถวที่ 2)
{
  const { ctx, page, input } = await openSearch();
  await input.fill('คลองสามวา');
  await page.getByRole('option').nth(1).locator('button').tap();
  await expectArrived(page, 'แตะแขวง');
  await ctx.close();
}

// 3) ปุ่ม Enter/ค้นหาบนคีย์บอร์ด เลือกผลแรกทันที (รวมกรณีกดเร็วกว่ารายการจะอัปเดต)
{
  const { ctx, page, input } = await openSearch();
  await input.tap();
  await input.pressSequentially('คลองสามวา', { delay: 0 });
  await input.press('Enter');
  await expectArrived(page, 'Enter');
  await ctx.close();
}

// 4) แตะนอกช่องปิดรายการ โดยไม่เลือกพื้นที่
{
  const { ctx, page, input } = await openSearch();
  await input.fill('คลองสามวา');
  await page.getByRole('option').first().waitFor();
  await page.getByRole('heading', { level: 1 }).tap();
  await page.getByRole('listbox').waitFor({ state: 'detached', timeout: 3000 });
  await ctx.close();
}

await browser.close();
assert.deepEqual(errors, [], `page errors: ${errors.join(' | ')}`);
console.log('mobile-search-tap: ผ่านทั้ง 4 กรณี (375px, touch)');
