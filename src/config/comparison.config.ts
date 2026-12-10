/** [ENG-EST] ค่าอ้างอิงสำหรับป้ายเปรียบเทียบบทที่ 1 (ตามสเปกการ์ด v1.2) — เป็นค่าเปรียบเทียบเชิงสื่อสาร ไม่ใช่ข้อเท็จจริงทางการแพทย์ */
export const NATIONAL_AVG_PM25 = 25;

export function compareToday(pm25: number, whoDaily: number) {
  return { clean: pm25 <= NATIONAL_AVG_PM25, overWho: pm25 / whoDaily };
}
