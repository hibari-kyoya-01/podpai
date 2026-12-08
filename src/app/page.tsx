import { LungSimulatorApp } from '@/components/LungSimulatorApp';

export const revalidate = 86400; // Next.js ISR cache สำหรับหน้า shell ที่เนื้อหาไม่เปลี่ยนบ่อย

export default function HomePage() {
  return <LungSimulatorApp />;
}
