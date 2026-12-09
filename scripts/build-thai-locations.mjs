/**
 * สร้างไฟล์ Static JSON พื้นที่ทั่วประเทศไทย (77 จังหวัด / 928 อำเภอ-เขต / ~7,400 ตำบล-แขวง)
 * สำหรับ Searchable Location Combobox
 *
 * แหล่งข้อมูล: spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude (MIT License)
 *   https://github.com/spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude
 *
 * วิธีใช้:
 *   curl -L -o thai-geo.csv https://raw.githubusercontent.com/spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude/master/output.csv
 *   node scripts/build-thai-locations.mjs thai-geo.csv
 *
 * ผลลัพธ์: public/data/thai-locations.json (รูปแบบ compact เพื่อให้โหลดเร็วบนเน็ตมือถือ)
 *   {
 *     version, source, regions: string[],
 *     provinces: [name, regionIndex][],
 *     districts: [provinceIndex, districtName, lat, lng, subdistricts: [name, zipcode, lat, lng][]][]
 *   }
 * หมายเหตุ: ตำบลที่ไม่มีพิกัดในต้นฉบับจะใช้ค่าเฉลี่ยพิกัดของอำเภอแทน (ค่าประมาณ)
 */
import fs from 'node:fs';
import path from 'node:path';

const REGIONS = [
  'กรุงเทพฯ และปริมณฑล',
  'ภาคเหนือ',
  'ภาคตะวันออกเฉียงเหนือ',
  'ภาคกลาง',
  'ภาคตะวันออก',
  'ภาคตะวันตก',
  'ภาคใต้',
];

const PROVINCE_REGION = {
  กรุงเทพมหานคร: 0, สมุทรปราการ: 0, นนทบุรี: 0, ปทุมธานี: 0, นครปฐม: 0, สมุทรสาคร: 0,
  เชียงใหม่: 1, เชียงราย: 1, ลำพูน: 1, ลำปาง: 1, แม่ฮ่องสอน: 1, น่าน: 1, พะเยา: 1, แพร่: 1, อุตรดิตถ์: 1,
  นครราชสีมา: 2, บุรีรัมย์: 2, สุรินทร์: 2, ศรีสะเกษ: 2, อุบลราชธานี: 2, ยโสธร: 2, ชัยภูมิ: 2, อำนาจเจริญ: 2,
  บึงกาฬ: 2, หนองบัวลำภู: 2, ขอนแก่น: 2, อุดรธานี: 2, เลย: 2, หนองคาย: 2, มหาสารคาม: 2, ร้อยเอ็ด: 2,
  กาฬสินธุ์: 2, สกลนคร: 2, นครพนม: 2, มุกดาหาร: 2,
  พระนครศรีอยุธยา: 3, อ่างทอง: 3, ลพบุรี: 3, สิงห์บุรี: 3, ชัยนาท: 3, สระบุรี: 3, นครนายก: 3,
  นครสวรรค์: 3, อุทัยธานี: 3, กำแพงเพชร: 3, สุโขทัย: 3, พิษณุโลก: 3, พิจิตร: 3, เพชรบูรณ์: 3,
  สุพรรณบุรี: 3, สมุทรสงคราม: 3,
  ชลบุรี: 4, ระยอง: 4, จันทบุรี: 4, ตราด: 4, ฉะเชิงเทรา: 4, ปราจีนบุรี: 4, สระแก้ว: 4,
  ตาก: 5, ราชบุรี: 5, กาญจนบุรี: 5, เพชรบุรี: 5, ประจวบคีรีขันธ์: 5,
  นครศรีธรรมราช: 6, กระบี่: 6, พังงา: 6, ภูเก็ต: 6, สุราษฎร์ธานี: 6, ระนอง: 6, ชุมพร: 6, สงขลา: 6,
  สตูล: 6, ตรัง: 6, พัทลุง: 6, ปัตตานี: 6, ยะลา: 6, นราธิวาส: 6,
};

const csvPath = process.argv[2];
if (!csvPath) {
  console.error('Usage: node scripts/build-thai-locations.mjs <output.csv>');
  process.exit(1);
}

const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/);
const header = lines.shift();
if (header !== 'province,district,subdistrict,zipcode,latitude,longitude') {
  throw new Error(`Unexpected CSV header: ${header}`);
}

const round3 = (n) => Math.round(n * 1000) / 1000;
const provinces = [];
const provinceIndex = new Map();
const districtMap = new Map();

for (const line of lines) {
  const [province, district, subdistrict, zipcode, latStr, lngStr] = line.split(',');
  if (!(province in PROVINCE_REGION)) throw new Error(`Unknown province: ${province}`);
  if (!provinceIndex.has(province)) {
    provinceIndex.set(province, provinces.length);
    provinces.push([province, PROVINCE_REGION[province]]);
  }
  const key = `${province}|${district}`;
  if (!districtMap.has(key)) {
    districtMap.set(key, { p: provinceIndex.get(province), district, subs: [] });
  }
  const lat = latStr ? Number(latStr) : NaN;
  const lng = lngStr ? Number(lngStr) : NaN;
  districtMap.get(key).subs.push({ subdistrict, zipcode, lat, lng });
}

const provinceCentroid = new Map();
for (const d of districtMap.values()) {
  const pts = d.subs.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
  if (pts.length > 0) {
    d.lat = pts.reduce((a, s) => a + s.lat, 0) / pts.length;
    d.lng = pts.reduce((a, s) => a + s.lng, 0) / pts.length;
    const acc = provinceCentroid.get(d.p) ?? { lat: 0, lng: 0, n: 0 };
    acc.lat += d.lat; acc.lng += d.lng; acc.n += 1;
    provinceCentroid.set(d.p, acc);
  }
}

const districts = [];
let filledSub = 0;
let filledDistrict = 0;
for (const d of districtMap.values()) {
  if (!Number.isFinite(d.lat)) {
    const c = provinceCentroid.get(d.p);
    d.lat = c.lat / c.n;
    d.lng = c.lng / c.n;
    filledDistrict++;
  }
  const subs = d.subs.map((s) => {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) filledSub++;
    const lat = Number.isFinite(s.lat) ? s.lat : d.lat;
    const lng = Number.isFinite(s.lng) ? s.lng : d.lng;
    return [s.subdistrict, s.zipcode, round3(lat), round3(lng)];
  });
  districts.push([d.p, d.district, round3(d.lat), round3(d.lng), subs]);
}

const out = {
  version: 1,
  source:
    'spicydog/thailand-province-district-subdistrict-zipcode-latitude-longitude (MIT)',
  regions: REGIONS,
  provinces,
  districts,
};

const outPath = path.join(process.cwd(), 'public', 'data', 'thai-locations.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(out));
console.log(
  `provinces=${provinces.length} districts=${districts.length} subdistricts=${lines.length} ` +
    `filled_sub_coords=${filledSub} filled_district_coords=${filledDistrict} bytes=${fs.statSync(outPath).size}`,
);
