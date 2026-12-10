/**
 * ค้นหาพื้นที่ทั่วประเทศไทย (77 จังหวัด / 928 อำเภอ-เขต / ~7,400 ตำบล-แขวง)
 * จาก Static JSON `public/data/thai-locations.json` (สร้างด้วย scripts/build-thai-locations.mjs)
 *
 * - โหลดแบบ lazy ครั้งเดียว (~100KB gzip) เมื่อผู้ใช้เปิดช่องค้นหา/กด GPS เพื่อไม่ถ่วงหน้าแรกบนเน็ตมือถือช้า
 * - ค้นหาได้ทั้งชื่อตำบล อำเภอ/เขต จังหวัด และรหัสไปรษณีย์ แบบเรียลไทม์ (ทำงานบนเครื่องทั้งหมด)
 */

export const THAI_LOCATIONS_DATA_URL = '/data/thai-locations.json';

interface RawThaiLocationsFile {
  version: number;
  source: string;
  regions: string[];
  provinces: [name: string, regionIndex: number][];
  districts: [
    provinceIndex: number,
    district: string,
    lat: number,
    lng: number,
    subdistricts: [name: string, zipcode: string, lat: number, lng: number][],
  ][];
}

export interface ThaiLocationEntry {
  id: string;
  kind: 'district' | 'subdistrict';
  province: string;
  /** ชื่ออำเภอ/เขตพร้อมคำนำหน้า เช่น "อำเภอเมืองเชียงใหม่", "เขตประเวศ" */
  districtLabel: string;
  /** ชื่อตำบล/แขวงพร้อมคำนำหน้า (เฉพาะ kind = subdistrict) */
  subdistrictLabel: string | null;
  zipcodes: string[];
  region: string;
  lat: number;
  lng: number;
  /** ข้อความสำหรับค้นหา (normalized) */
  searchText: string;
}

export interface ThaiLocationIndex {
  entries: ThaiLocationEntry[];
  districts: ThaiLocationEntry[];
  provinceCount: number;
}

const BANGKOK = 'กรุงเทพมหานคร';

/** คำนำหน้าที่ผู้ใช้มักพิมพ์ ตัดออกก่อนค้นหา */
const PREFIX_PATTERN =
  /^(จังหวัด|จ\.|อำเภอ|อ\.|เขต|ตำบล|ต\.|แขวง|กิ่งอำเภอ)/;

export function normalizeThaiQuery(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/กรุงเทพฯ|กทม\.?/g, 'กรุงเทพมหานคร')
    .replace(/[,()]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(PREFIX_PATTERN, '').trim())
    .filter((t) => t.length > 0);
}

export function buildThaiLocationIndex(raw: RawThaiLocationsFile): ThaiLocationIndex {
  const entries: ThaiLocationEntry[] = [];
  const districts: ThaiLocationEntry[] = [];

  raw.districts.forEach(([pIdx, district, lat, lng, subs], dIdx) => {
    const [province, regionIdx] = raw.provinces[pIdx];
    const region = raw.regions[regionIdx] ?? '';
    const isBkk = province === BANGKOK;
    const districtLabel = `${isBkk ? 'เขต' : 'อำเภอ'}${district}`;
    const zipcodes = Array.from(new Set(subs.map((s) => s[1]))).sort();

    const districtEntry: ThaiLocationEntry = {
      id: `d${dIdx}`,
      kind: 'district',
      province,
      districtLabel,
      subdistrictLabel: null,
      zipcodes,
      region,
      lat,
      lng,
      searchText: [district, province, ...zipcodes].join(' ').toLowerCase(),
    };
    entries.push(districtEntry);
    districts.push(districtEntry);

    subs.forEach(([sub, zip, sLat, sLng], sIdx) => {
      entries.push({
        id: `d${dIdx}s${sIdx}`,
        kind: 'subdistrict',
        province,
        districtLabel,
        subdistrictLabel: `${isBkk ? 'แขวง' : 'ตำบล'}${sub}`,
        zipcodes: [zip],
        region,
        lat: sLat,
        lng: sLng,
        searchText: [sub, district, province, zip].join(' ').toLowerCase(),
      });
    });
  });

  return { entries, districts, provinceCount: raw.provinces.length };
}

let indexPromise: Promise<ThaiLocationIndex> | null = null;

export function loadThaiLocationIndex(): Promise<ThaiLocationIndex> {
  if (!indexPromise) {
    indexPromise = fetch(THAI_LOCATIONS_DATA_URL, { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<RawThaiLocationsFile>;
      })
      .then(buildThaiLocationIndex)
      .catch((err) => {
        indexPromise = null; // ให้ลองโหลดใหม่ได้ครั้งถัดไป
        throw err;
      });
  }
  return indexPromise;
}

function scoreEntry(entry: ThaiLocationEntry, tokens: string[]): number {
  let score = 0;
  for (const t of tokens) {
    if (/^\d+$/.test(t)) {
      if (entry.zipcodes.some((z) => z === t)) score += 50;
      else if (entry.zipcodes.some((z) => z.startsWith(t))) score += 20;
      continue;
    }
    const sub = entry.subdistrictLabel?.toLowerCase() ?? '';
    const dist = entry.districtLabel.toLowerCase();
    const prov = entry.province.toLowerCase();
    const provMatch = prov === t ? 2 : prov.startsWith(t) ? 1 : 0;
    if (entry.kind === 'district') {
      // ลำดับ 1: จังหวัด/อำเภอเมืองที่ตรงคำค้น → ลำดับ 2: อำเภอ/เขตอื่น → ลำดับ 3: ตำบล/แขวง
      const distName = dist.replace(/^(เขต|อำเภอ)/, '');
      const isMueang = distName.startsWith('เมือง');
      if (provMatch) score += (isMueang ? 100 : 60) * (provMatch === 2 ? 1 : 0.8);
      if (distName === t || distName === `เมือง${t}`) score += 100;
      else if (distName.startsWith(t)) score += 50;
    } else {
      const subName = sub.replace(/^(แขวง|ตำบล)/, '');
      if (subName === t) score += 35;
      else if (subName.startsWith(t)) score += 18;
      if (provMatch) score += 10;
    }
  }
  // ให้อำเภอ/เขตขึ้นก่อนตำบลเมื่อคะแนนเท่ากัน
  if (entry.kind === 'district') score += 3;
  return score;
}

export function searchThaiLocations(
  index: ThaiLocationIndex,
  query: string,
  limit = 40,
): ThaiLocationEntry[] {
  const tokens = normalizeThaiQuery(query);
  if (tokens.length === 0) return [];

  const matched: { entry: ThaiLocationEntry; score: number }[] = [];
  for (const entry of index.entries) {
    let ok = true;
    for (const t of tokens) {
      if (!entry.searchText.includes(t)) {
        ok = false;
        break;
      }
    }
    if (ok) matched.push({ entry, score: scoreEntry(entry, tokens) });
  }

  matched.sort(
    (a, b) =>
      b.score - a.score ||
      a.entry.province.localeCompare(b.entry.province, 'th') ||
      a.entry.districtLabel.localeCompare(b.entry.districtLabel, 'th'),
  );
  return matched.slice(0, limit).map((m) => m.entry);
}

/** หาอำเภอ/เขตที่ใกล้พิกัด GPS ที่สุด (ระยะทางแบบ equirectangular เพียงพอสำหรับระดับประเทศ) */
export function findNearestDistrict(
  index: ThaiLocationIndex,
  lat: number,
  lng: number,
): ThaiLocationEntry | null {
  let best: ThaiLocationEntry | null = null;
  let bestDist = Infinity;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  for (const e of index.entries) {
    if (e.kind !== 'subdistrict') continue;
    const dLat = e.lat - lat;
    const dLng = (e.lng - lng) * cosLat;
    const d = dLat * dLat + dLng * dLng;
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

export function formatEntryTitle(entry: ThaiLocationEntry): string {
  return entry.kind === 'subdistrict' && entry.subdistrictLabel
    ? `${entry.subdistrictLabel} · ${entry.districtLabel}`
    : entry.districtLabel;
}

export function formatEntryDisplayName(entry: ThaiLocationEntry): string {
  const shortProvince = entry.province.replace(BANGKOK, 'กรุงเทพฯ');
  return entry.kind === 'subdistrict' && entry.subdistrictLabel
    ? `${entry.subdistrictLabel}, ${entry.districtLabel}, ${shortProvince}`
    : `${entry.districtLabel}, ${shortProvince}`;
}

/**
 * ผลที่ควรเลือกเมื่อผู้ใช้กด Enter/ปุ่มค้นหาบนคีย์บอร์ด
 * - รายการที่แสดงอยู่ตรงกับคำที่พิมพ์ → ใช้แถวที่ไฮไลต์ (activeIdx)
 * - รายการยังตามไม่ทัน (หน่วงค้นหา 80 ms บนมือถือ) → ค้นใหม่จากคำปัจจุบันแล้วเลือกอันดับแรก
 * - รายชื่อยังโหลดไม่เสร็จ → null (ผู้เรียกจำไว้แล้วเลือกให้เมื่อพร้อม)
 */
export function resolveEnterSelection(
  index: ThaiLocationIndex | null,
  query: string,
  shown: ThaiLocationEntry[],
  shownQuery: string,
  activeIdx: number,
): ThaiLocationEntry | null {
  if (!index || !query.trim()) return null;
  if (shownQuery === query && shown.length > 0) return shown[Math.min(Math.max(activeIdx, 0), shown.length - 1)];
  return searchThaiLocations(index, query, 40)[0] ?? null;
}
