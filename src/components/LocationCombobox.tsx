'use client';

import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  formatEntryTitle,
  loadThaiLocationIndex,
  resolveEnterSelection,
  searchThaiLocations,
  type ThaiLocationEntry,
  type ThaiLocationIndex,
} from '@/lib/thai-location-search';

const QUICK_PICKS = ['กรุงเทพมหานคร', 'เชียงใหม่', 'ขอนแก่น', 'ชลบุรี', 'สงขลา', 'นครราชสีมา'];

/** ปุ่มลัดแบบคลิกเดียว: จังหวัด → เขต/อำเภอกลางเมืองที่ใช้เป็นจุดอ้างอิง (ผู้ใช้เห็นชื่อพื้นที่จริงหลังกด) */
const POPULAR_PROVINCES = [
  { label: 'กรุงเทพฯ', province: 'กรุงเทพมหานคร', district: 'เขตปทุมวัน' },
  { label: 'เชียงใหม่', province: 'เชียงใหม่', district: 'อำเภอเมืองเชียงใหม่' },
  { label: 'ขอนแก่น', province: 'ขอนแก่น', district: 'อำเภอเมืองขอนแก่น' },
  { label: 'ภูเก็ต', province: 'ภูเก็ต', district: 'อำเภอเมืองภูเก็ต' },
];

/**
 * Searchable Location Combobox
 * พิมพ์ค้นหาชื่อตำบล/แขวง อำเภอ/เขต จังหวัด หรือรหัสไปรษณีย์ได้แบบเรียลไทม์ ครบ 77 จังหวัด
 * พร้อมปุ่มดึงพิกัด GPS ปัจจุบัน ใช้งานได้ทั้งมือถือ (สัมผัส) และคอมพิวเตอร์ (คีย์บอร์ด ↑ ↓ Enter Esc)
 */
export function LocationCombobox({
  onSelect,
  onUseCurrentLocation,
  isLocating = false,
  autoFocus = false,
  variant = 'default',
}: {
  onSelect: (entry: ThaiLocationEntry) => void;
  onUseCurrentLocation?: () => void;
  isLocating?: boolean;
  autoFocus?: boolean;
  /** pill = แถบค้นหาลอยขนาดใหญ่ (หน้าแรก v1.2): ผลค้นหาเป็น dropdown + ปุ่มลัดจังหวัดยอดนิยม */
  variant?: 'default' | 'pill';
}) {
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState<ThaiLocationIndex | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [deferredQuery, setDeferredQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  // dropdown เปิดเฉพาะตอนกำลังพิมพ์/โฟกัส: เลือกแล้วต้องปิด ไม่งั้นรายการค้างบังข้อความ "พื้นที่ที่เลือก" และปุ่มถัดไป (อาการ "กดแล้วไม่เกิดอะไร" บนมือถือ)
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pendingEnter = useRef(false);

  // รายชื่อพื้นที่ (~100 KB บีบอัด) โหลดเมื่อผู้ใช้เริ่มใช้ช่องค้นหา ไม่โหลดตอนเปิดหน้า เพื่อไม่แย่งแบนด์วิดท์เน็ตมือถือ
  const [wantIndex, setWantIndex] = useState(autoFocus);
  useEffect(() => { if (query) setWantIndex(true); }, [query]);
  useEffect(() => {
    if (!wantIndex) return;
    let alive = true;
    loadThaiLocationIndex()
      .then((idx) => alive && setIndex(idx))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [wantIndex]);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // หน่วงสั้นๆ ให้พิมพ์ภาษาไทยลื่น (สระ/วรรณยุกต์) บนมือถือสเปกต่ำ
  useEffect(() => {
    const t = setTimeout(() => setDeferredQuery(query), 80);
    return () => clearTimeout(t);
  }, [query]);

  const results = useMemo(() => {
    if (!index) return [];
    return searchThaiLocations(index, deferredQuery, 40);
  }, [index, deferredQuery]);

  useEffect(() => {
    setActiveIdx(0);
  }, [deferredQuery]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-idx="${activeIdx}"]`,
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx]);

  /** เลือกพื้นที่: แจ้งผู้เรียก → ปิด dropdown → แสดงชื่อที่เลือกในช่อง → เก็บคีย์บอร์ด (iOS จะได้เห็นปุ่มถัดไป) */
  const choose = useCallback(
    (entry: ThaiLocationEntry) => {
      pendingEnter.current = false;
      onSelect(entry);
      if (variant === 'pill') {
        setOpen(false);
        setQuery(formatEntryTitle(entry));
        inputRef.current?.blur();
      }
    },
    [onSelect, variant],
  );

  // แตะนอกช่องค้นหาแล้วปิดรายการ (ใช้ pointerdown ที่ document แทน onBlur จึงไม่แย่งกับ onClick ของรายการบน iOS)
  useEffect(() => {
    if (!open) return;
    const onDown = (ev: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  // กด Enter/ค้นหาตอนรายชื่อยังโหลดไม่เสร็จ (เน็ตช้า/เบราว์เซอร์ในแอป): จำไว้แล้วเลือกผลแรกให้เมื่อพร้อม
  useEffect(() => {
    if (pendingEnter.current && index && results.length > 0 && deferredQuery.trim()) choose(results[0]);
  }, [index, results, deferredQuery, choose]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (e.nativeEvent.isComposing) return;
      e.preventDefault();
      if (!query.trim()) return;
      const picked = resolveEnterSelection(index, query, results, deferredQuery, activeIdx);
      if (picked) choose(picked);
      else pendingEnter.current = true;
      return;
    }
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Escape') {
      if (open) setOpen(false);
      else setQuery('');
    }
  };

  const hasQuery = deferredQuery.trim().length > 0;

  const renderItems = () => (
    <>
            {results.map((entry, i) => (
              <li
                key={entry.id}
                id={`${listboxId}-${entry.id}`}
                role="option"
                aria-selected={i === activeIdx}
                data-idx={i}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  // เมาส์เท่านั้นที่ไฮไลต์ตามการชี้: บน iOS การแตะจะจำลอง mouseenter แล้วเปลี่ยน DOM ซึ่งทำให้ iOS ทิ้ง click
                  onPointerMove={(e) => { if (e.pointerType === 'mouse' && activeIdx !== i) setActiveIdx(i); }}
                  // กันช่องค้นหาเสียโฟกัสก่อน click (คีย์บอร์ดหุบ → รายการขยับ → ปล่อยนิ้วโดนที่อื่น)
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(entry)}
                  className={`w-full touch-manipulation px-3 py-2.5 flex items-start gap-2.5 text-left rounded-xl transition-colors cursor-pointer ${
                    i === activeIdx ? 'bg-brand-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <MapPin
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      entry.kind === 'district' ? 'text-[#0057E7]' : 'text-slate-400'
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-800 truncate">
                      {formatEntryTitle(entry)}
                    </span>
                    <span className="block text-[11px] text-slate-500 truncate">
                      จ.{entry.province} · {entry.region}
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0 pt-0.5">
                    {entry.zipcodes.length === 1
                      ? entry.zipcodes[0]
                      : `${entry.zipcodes[0]}+`}
                  </span>
                </button>
              </li>
            ))}
    </>
  );

  const pickPopular = async (p: (typeof POPULAR_PROVINCES)[number]) => {
    const idx = index ?? (await loadThaiLocationIndex().catch(() => null));
    const hit = idx?.districts.find((d) => d.province === p.province && d.districtLabel === p.district);
    if (hit) choose(hit);
    else { setQuery(p.label); setOpen(true); } // ไม่พบจุดอ้างอิง → ให้ค้นหาแทน
  };

  if (variant === 'pill') {
    return (
      <div className="w-full">
        <div className="relative" ref={wrapRef}>
        <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-2 pl-5 shadow-[0_12px_40px_-12px_rgba(0,87,231,0.35)] focus-within:border-brand-700 focus-within:ring-4 focus-within:ring-brand-100">
          <Search className="h-5 w-5 shrink-0 text-slate-400" aria-hidden />
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            role="combobox"
            aria-expanded={open && hasQuery && results.length > 0}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={results[activeIdx] ? `${listboxId}-${results[activeIdx].id}` : undefined}
            aria-label="ค้นหาพื้นที่: ตำบล อำเภอ จังหวัด หรือรหัสไปรษณีย์"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => { setWantIndex(true); setOpen(true); }}
            onKeyDown={handleKeyDown}
            placeholder="ค้นหาเขต อำเภอ ตำบล หรือรหัสไปรษณีย์"
            className="h-12 min-w-0 flex-1 bg-transparent px-2 text-base text-slate-900 outline-none placeholder:text-slate-400 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" onClick={() => { setQuery(''); setOpen(true); inputRef.current?.focus(); }} aria-label="ล้างคำค้นหา" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
          )}
          {onUseCurrentLocation && (
            <button
              type="button"
              onClick={onUseCurrentLocation}
              disabled={isLocating}
              aria-label="ใช้ตำแหน่งปัจจุบัน (GPS)"
              className="flex h-12 shrink-0 items-center gap-2 rounded-full bg-brand-700 px-4 text-sm font-semibold text-white transition hover:bg-brand-800 disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            >
              {isLocating ? <Loader2 className="h-5 w-5 animate-spin" /> : <LocateFixed className="h-5 w-5" />}
              <span className="hidden sm:inline">{isLocating ? 'กำลังหา…' : 'ใช้ GPS'}</span>
            </button>
          )}
        </div>

        {open && hasQuery && (
          <div className="absolute inset-x-0 top-full z-30 mt-2 max-h-[min(55dvh,420px)] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-2 text-left shadow-xl">
            {loadError ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">โหลดรายชื่อพื้นที่ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่ หรือใช้ GPS</p>
            ) : !index ? (
              <p className="flex items-center justify-center gap-2 px-4 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />กำลังโหลดรายชื่อพื้นที่…</p>
            ) : results.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500">ไม่พบพื้นที่ที่ตรงกับ &quot;{deferredQuery}&quot;</p>
            ) : (
              <ul ref={listRef} id={listboxId} role="listbox" aria-label="ผลการค้นหาพื้นที่" className="divide-y divide-slate-100">
                {renderItems()}
              </ul>
            )}
          </div>
        )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className="text-sm text-slate-500">ยอดนิยม</span>
          {POPULAR_PROVINCES.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => void pickPopular(p)}
              className="min-h-11 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-800 transition hover:border-brand-500 hover:bg-brand-100 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    );
  }


  return (
    <div className="flex flex-col min-h-0 flex-1">
      <div className="px-5 py-3 border-b border-slate-100 space-y-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            role="combobox"
            aria-expanded={hasQuery && results.length > 0}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              results[activeIdx] ? `${listboxId}-${results[activeIdx].id}` : undefined
            }
            aria-label="ค้นหาพื้นที่: ตำบล อำเภอ จังหวัด หรือรหัสไปรษณีย์"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setWantIndex(true)}
            onKeyDown={handleKeyDown}
            placeholder="พิมพ์ตำบล อำเภอ จังหวัด หรือรหัสไปรษณีย์..."
            className="w-full h-11 pl-10 pr-10 rounded-[14px] border border-slate-200 bg-slate-50 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-[#0057E7] focus:bg-white [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200/80 text-slate-600 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {onUseCurrentLocation && (
          <button
            type="button"
            onClick={onUseCurrentLocation}
            disabled={isLocating}
            className="w-full h-10 rounded-[12px] border border-[#0057E7]/30 bg-brand-50 hover:bg-brand-100 text-[#0057E7] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-70 cursor-pointer"
          >
            {isLocating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LocateFixed className="w-4 h-4" />
            )}
            <span>{isLocating ? 'กำลังหาตำแหน่ง GPS...' : 'ใช้ตำแหน่งปัจจุบัน (GPS)'}</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-2 min-h-[220px]">
        {loadError ? (
          <p className="text-center text-sm text-slate-500 py-8 px-4">
            โหลดรายชื่อพื้นที่ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่ หรือใช้ตำแหน่ง GPS
          </p>
        ) : !index ? (
          <div className="flex items-center justify-center gap-2 text-sm text-slate-500 py-8">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>กำลังโหลดรายชื่อพื้นที่ทั่วประเทศ...</span>
          </div>
        ) : !hasQuery ? (
          <div className="px-2 py-3 space-y-3">
            <p className="text-xs text-slate-500">
              ครอบคลุม {index.provinceCount} จังหวัด {index.districts.length.toLocaleString('th-TH')} อำเภอ/เขต
              และตำบล/แขวงทั่วประเทศ ลองพิมพ์ เช่น &quot;ประเวศ&quot;, &quot;หาดใหญ่&quot; หรือ &quot;50200&quot;
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_PICKS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setQuery(p);
                    inputRef.current?.focus();
                  }}
                  className="px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-xs text-slate-700 cursor-pointer"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : results.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-8">
            ไม่พบพื้นที่ที่ตรงกับ &quot;{deferredQuery}&quot;
          </p>
        ) : (
          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-label="ผลการค้นหาพื้นที่"
            className="divide-y divide-slate-100"
          >
            {renderItems()}
          </ul>
        )}
      </div>
    </div>
  );
}
