import type { Metadata, Viewport } from 'next';
import { Prompt } from 'next/font/google';
import './globals.css';

const prompt = Prompt({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-prompt',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ปอดภัย (Lung Simulator) — จำลองผลกระทบฝุ่น PM2.5 ต่อปอดของคุณ',
  description:
    'เว็บแอปสร้างความตระหนักรู้เรื่องฝุ่น PM2.5 ในประเทศไทย วิเคราะห์ค่าฝุ่นย้อนหลัง 3 ปีและพยากรณ์ล่วงหน้า 3 วัน พร้อมภาพจำลองสุขภาพปอด',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0057E7',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={prompt.variable}
    >
      <body className="min-h-dvh bg-[#FAFAF9] text-slate-900">
        {children}
      </body>
    </html>
  );
}
