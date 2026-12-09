/**
 * จุดอ้างอิงพื้นที่หลัก + ค่าฝุ่นตัวอย่าง (baselinePm25Preview) สำหรับโหมด Preview/ออฟไลน์เท่านั้น
 * รายชื่อพื้นที่ครบ 77 จังหวัดสำหรับค้นหาอยู่ที่ public/data/thai-locations.json (src/lib/thai-location-search.ts)
 */
export interface ThaiLocationOption {
  id: string;
  province: string;
  district: string | null;
  region: 'กรุงเทพฯ และปริมณฑล' | 'ภาคเหนือ' | 'ภาคตะวันออกเฉียงเหนือ' | 'ภาคกลาง' | 'ภาคตะวันออก' | 'ภาคใต้';
  lat: number;
  lng: number;
  /** ค่าฝุ่นอ้างอิงเบื้องต้นใช้แสดง preview / fallback เมื่อออฟไลน์เท่านั้น */
  baselinePm25Preview: number;
}

export const THAI_LOCATIONS: ThaiLocationOption[] = [
  // กรุงเทพฯ และปริมณฑล
  { id: 'bkk-prawet', province: 'กรุงเทพมหานคร', district: 'เขตประเวศ', region: 'กรุงเทพฯ และปริมณฑล', lat: 13.717, lng: 100.694, baselinePm25Preview: 28 },
  { id: 'bkk-pathumwan', province: 'กรุงเทพมหานคร', district: 'เขตปทุมวัน', region: 'กรุงเทพฯ และปริมณฑล', lat: 13.745, lng: 100.533, baselinePm25Preview: 29 },
  { id: 'bkk-chatuchak', province: 'กรุงเทพมหานคร', district: 'เขตจตุจักร', region: 'กรุงเทพฯ และปริมณฑล', lat: 13.828, lng: 100.559, baselinePm25Preview: 27 },
  { id: 'bkk-bangna', province: 'กรุงเทพมหานคร', district: 'เขตบางนา', region: 'กรุงเทพฯ และปริมณฑล', lat: 13.668, lng: 100.605, baselinePm25Preview: 28 },
  { id: 'bkk-thonburi', province: 'กรุงเทพมหานคร', district: 'เขตธนบุรี', region: 'กรุงเทพฯ และปริมณฑล', lat: 13.725, lng: 100.486, baselinePm25Preview: 27 },
  { id: 'bkk-ladkrabang', province: 'กรุงเทพมหานคร', district: 'เขตลาดกระบัง', region: 'กรุงเทพฯ และปริมณฑล', lat: 13.722, lng: 100.783, baselinePm25Preview: 26 },
  { id: 'nonthaburi', province: 'นนทบุรี', district: 'อำเภอเมืองนนทบุรี', region: 'กรุงเทพฯ และปริมณฑล', lat: 13.859, lng: 100.522, baselinePm25Preview: 27 },
  { id: 'samutprakan', province: 'สมุทรปราการ', district: 'อำเภอเมืองสมุทรปราการ', region: 'กรุงเทพฯ และปริมณฑล', lat: 13.599, lng: 100.597, baselinePm25Preview: 29 },
  { id: 'pathumthani', province: 'ปทุมธานี', district: 'อำเภอคลองหลวง', region: 'กรุงเทพฯ และปริมณฑล', lat: 14.065, lng: 100.646, baselinePm25Preview: 27 },

  // ภาคเหนือ
  { id: 'chiangmai-mueang', province: 'เชียงใหม่', district: 'อำเภอเมืองเชียงใหม่', region: 'ภาคเหนือ', lat: 18.788, lng: 98.985, baselinePm25Preview: 36 },
  { id: 'chiangrai-mueang', province: 'เชียงราย', district: 'อำเภอเมืองเชียงราย', region: 'ภาคเหนือ', lat: 19.910, lng: 99.841, baselinePm25Preview: 38 },
  { id: 'lampang-mueang', province: 'ลำปาง', district: 'อำเภอเมืองลำปาง', region: 'ภาคเหนือ', lat: 18.289, lng: 99.491, baselinePm25Preview: 34 },
  { id: 'nan-mueang', province: 'น่าน', district: 'อำเภอเมืองน่าน', region: 'ภาคเหนือ', lat: 18.776, lng: 100.773, baselinePm25Preview: 33 },
  { id: 'phitsanulok', province: 'พิษณุโลก', district: 'อำเภอเมืองพิษณุโลก', region: 'ภาคเหนือ', lat: 16.821, lng: 100.266, baselinePm25Preview: 29 },

  // ภาคตะวันออกเฉียงเหนือ
  { id: 'khonkaen', province: 'ขอนแก่น', district: 'อำเภอเมืองขอนแก่น', region: 'ภาคตะวันออกเฉียงเหนือ', lat: 16.432, lng: 102.824, baselinePm25Preview: 28 },
  { id: 'korat', province: 'นครราชสีมา', district: 'อำเภอเมืองนครราชสีมา', region: 'ภาคตะวันออกเฉียงเหนือ', lat: 14.979, lng: 102.098, baselinePm25Preview: 27 },
  { id: 'udonthani', province: 'อุดรธานี', district: 'อำเภอเมืองอุดรธานี', region: 'ภาคตะวันออกเฉียงเหนือ', lat: 17.414, lng: 102.787, baselinePm25Preview: 29 },
  { id: 'ubon', province: 'อุบลราชธานี', district: 'อำเภอเมืองอุบลราชธานี', region: 'ภาคตะวันออกเฉียงเหนือ', lat: 15.229, lng: 104.859, baselinePm25Preview: 25 },

  // ภาคกลาง & ภาคตะวันออก
  { id: 'ayutthaya', province: 'พระนครศรีอยุธยา', district: 'อำเภอพระนครศรีอยุธยา', region: 'ภาคกลาง', lat: 14.353, lng: 100.568, baselinePm25Preview: 29 },
  { id: 'saraburi', province: 'สระบุรี', district: 'อำเภอเมืองสระบุรี', region: 'ภาคกลาง', lat: 14.529, lng: 100.910, baselinePm25Preview: 31 },
  { id: 'ratchaburi', province: 'ราชบุรี', district: 'อำเภอเมืองราชบุรี', region: 'ภาคกลาง', lat: 13.528, lng: 99.813, baselinePm25Preview: 27 },
  { id: 'chonburi', province: 'ชลบุรี', district: 'อำเภอเมืองชลบุรี', region: 'ภาคตะวันออก', lat: 13.361, lng: 100.985, baselinePm25Preview: 24 },
  { id: 'rayong', province: 'ระยอง', district: 'อำเภอเมืองระยอง', region: 'ภาคตะวันออก', lat: 12.681, lng: 101.281, baselinePm25Preview: 23 },

  // ภาคใต้
  { id: 'phuket', province: 'ภูเก็ต', district: 'อำเภอเมืองภูเก็ต', region: 'ภาคใต้', lat: 7.880, lng: 98.392, baselinePm25Preview: 14 },
  { id: 'songkhla-hatyai', province: 'สงขลา', district: 'อำเภอหาดใหญ่', region: 'ภาคใต้', lat: 7.008, lng: 100.475, baselinePm25Preview: 16 },
  { id: 'suratthani', province: 'สุราษฎร์ธานี', district: 'อำเภอเมืองสุราษฎร์ธานี', region: 'ภาคใต้', lat: 9.138, lng: 99.321, baselinePm25Preview: 15 },
];

export function formatLocationDisplayName(
  province: string,
  district?: string | null,
): string {
  const shortProvince = province.replace('กรุงเทพมหานคร', 'กรุงเทพฯ');
  if (district && district.trim().length > 0) {
    return `${district.trim()}, ${shortProvince}`;
  }
  return shortProvince;
}

export function findNearestThaiLocation(
  lat: number,
  lng: number,
): ThaiLocationOption {
  let best = THAI_LOCATIONS[0];
  let bestDist = Infinity;
  for (const loc of THAI_LOCATIONS) {
    const dLat = loc.lat - lat;
    const dLng = loc.lng - lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDist) {
      bestDist = distSq;
      best = loc;
    }
  }
  return best;
}
