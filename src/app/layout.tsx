import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Thai, Noto_Sans_Thai } from 'next/font/google';
import './globals.css';

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex-thai',
  display: 'swap',
});

const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-thai',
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
  themeColor: '#0F766E',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${ibmPlexSansThai.variable} ${notoSansThai.variable}`}
    >
      <body className="min-h-dvh bg-[#F8FAFC] text-slate-900">
        {children}
      </body>
    </html>
  );
}
