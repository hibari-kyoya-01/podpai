'use client';

import { Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  formatEntryTitle,
  loadThaiLocationIndex,
  searchThaiLocations,
  type ThaiLocationEntry,
  type ThaiLocationIndex,
} from '@/lib/thai-location-search';

const QUICK_PICKS = ['กรุงเทพมหานคร', 'เชียงใหม่', 'ขอนแก่น', 'ชลบุรี', 'สงขลา', 'นครราชสีมา'];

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
}: {
  onSelect: (entry: ThaiLocationEntry) => void;
  onUseCurrentLocation?: () => void;
  isLocating?: boolean;
  autoFocus?: boolean;
}) {
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState<ThaiLocationIndex | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [deferredQuery, setDeferredQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    let alive = true;
    loadThaiLocationIndex()
      .then((idx) => alive && setIndex(idx))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, []);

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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = results[activeIdx];
      if (picked) onSelect(picked);
    } else if (e.key === 'Escape') {
      setQuery('');
    }
  };

  const hasQuery = deferredQuery.trim().length > 0;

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
            onKeyDown={handleKeyDown}
            placeholder="พิมพ์ตำบล อำเภอ จังหวัด หรือรหัสไปรษณีย์..."
            className="w-full h-11 pl-10 pr-10 rounded-[14px] border border-slate-200 bg-slate-50 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-[#0F766E] focus:bg-white [&::-webkit-search-cancel-button]:hidden"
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
            className="w-full h-10 rounded-[12px] border border-[#0F766E]/30 bg-emerald-50/60 hover:bg-emerald-50 text-[#0F766E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-70 cursor-pointer"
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
                  onMouseEnter={() => setActiveIdx(i)}
                  onClick={() => onSelect(entry)}
                  className={`w-full px-3 py-2.5 flex items-start gap-2.5 text-left rounded-xl transition-colors cursor-pointer ${
                    i === activeIdx ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                  }`}
                >
                  <MapPin
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      entry.kind === 'district' ? 'text-[#0F766E]' : 'text-slate-400'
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
          </ul>
        )}
      </div>
    </div>
  );
}
