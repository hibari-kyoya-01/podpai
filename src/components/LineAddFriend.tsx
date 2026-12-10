'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getLineAddFriendUrl, getLineBotId } from '@/lib/line-oa';

/**
 * QR Code ของ LINE OA (สร้างจาก https://line.me/R/ti/p/@xxxx บนหน้าเว็บโดยตรง ไม่เรียก API ภายนอก)
 */
export function LineOaQrCode({ size = 148 }: { size?: number }) {
  const url = getLineAddFriendUrl();
  if (!url) return null;
  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div className="rounded-2xl bg-white p-2.5 border border-slate-200 shadow-2xs">
        <QRCodeSVG
          value={url}
          size={size}
          level="M"
          marginSize={0}
          title="QR Code เพิ่มเพื่อน LINE OA ปอดภัย"
        />
      </div>
      <span className="text-[11px] text-slate-500 tabular-nums">{getLineBotId()}</span>
    </div>
  );
}

/**
 * ปุ่ม "แอดไลน์ปอดภัย (LINE OA)" สำหรับหน้าแรก
 * - มือถือ: แตะเพื่อเปิดแอป LINE หน้าเพิ่มเพื่อนทันที
 * - คอมพิวเตอร์: แสดง QR Code ให้ยกมือถือสแกน (ไม่เด้งไปหน้าล็อกอิน LINE บนเว็บ)
 */
export function LineAddFriendButton({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false); // portal ต้องรอ client เพื่อไม่ให้ hydration ไม่ตรงกัน
  useEffect(() => setMounted(true), []);
  const url = getLineAddFriendUrl();
  const isProd = process.env.NEXT_PUBLIC_APP_ENV === 'production';

  // ล็อกการเลื่อนหน้าจอด้านหลังระหว่างเปิดหน้าต่าง + ปิดด้วยปุ่ม Esc
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!url) {
    if (isProd) return null;
    return (
      <span
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-dashed border-slate-300 text-[10px] text-slate-500"
        title="ตั้งค่า NEXT_PUBLIC_LINE_BOT_ID=@xxxxxxx ใน .env.local"
      >
        LINE OA: ยังไม่ได้ตั้งค่า NEXT_PUBLIC_LINE_BOT_ID
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-full bg-[#06C755] hover:bg-[#05B34C] text-white font-semibold shadow-sm transition-colors cursor-pointer ${
          compact ? 'px-3 py-1.5 text-[11px]' : 'px-4 py-2 text-xs'
        }`}
      >
        <span className="w-4 h-4 rounded bg-white text-[#06C755] text-[7px] font-black flex items-center justify-center">
          LINE
        </span>
        <span>แอดไลน์ปอดภัย (LINE OA)</span>
      </button>

      {/* เรนเดอร์ที่ document.body เพื่อไม่ติด stacking context ของ Hero/การ์ด Scrollytelling */}
      {mounted && createPortal(
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9998] bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="แอดไลน์ปอดภัย"
              className="relative z-[9999] w-full max-w-[430px] bg-white rounded-t-[24px] sm:rounded-[20px] p-5 space-y-4 shadow-xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    แอดไลน์ปอดภัย (LINE OA)
                  </h3>
                  <p className="text-xs text-slate-500">
                    รับแจ้งเตือนค่าฝุ่น PM2.5 ทุกเช้า 07:00 น.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="ปิด"
                  className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-col items-center gap-2 text-center">
                <LineOaQrCode size={168} />
                <p className="text-xs text-slate-600 inline-flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5" />
                  ใช้คอมพิวเตอร์อยู่? ยกมือถือสแกน QR นี้เพื่อแอดเพื่อนได้ทันที
                </p>
              </div>

              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-12 rounded-[14px] bg-[#06C755] hover:bg-[#05B34C] text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <span>เปิดแอป LINE เพื่อเพิ่มเพื่อน</span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <p className="text-[11px] text-slate-500 text-center">
                หลังทำแบบประเมินเสร็จ กด &quot;รับแจ้งเตือนผ่าน LINE&quot; เพื่อรับรหัส LINK:XXXXXXXX
                แล้วส่งในแชทเพื่อผูกพื้นที่ของคุณ
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </>
  );
}
