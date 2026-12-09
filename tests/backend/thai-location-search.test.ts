import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildThaiLocationIndex,
  findNearestDistrict,
  formatEntryDisplayName,
  searchThaiLocations,
} from '../../src/lib/thai-location-search.ts';

const raw = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'public/data/thai-locations.json'), 'utf8'),
);
const index = buildThaiLocationIndex(raw);

describe('Thai location dataset & search', () => {
  it('covers all 77 provinces and 928 districts with coordinates inside Thailand', () => {
    assert.equal(index.provinceCount, 77);
    assert.equal(index.districts.length, 928);
    assert.ok(index.entries.length > 8000);
    for (const e of index.entries) {
      assert.ok(e.lat >= 5.5 && e.lat <= 20.5, `lat out of TH: ${e.id}`);
      assert.ok(e.lng >= 97.3 && e.lng <= 105.7, `lng out of TH: ${e.id}`);
      assert.ok(e.zipcodes.every((z) => /^\d{5}$/.test(z)), `bad zipcode: ${e.id}`);
    }
  });

  it('finds a district by name with or without prefix', () => {
    for (const q of ['ประเวศ', 'เขตประเวศ']) {
      const top = searchThaiLocations(index, q)[0];
      assert.equal(top.districtLabel, 'เขตประเวศ');
      assert.equal(top.kind, 'district');
    }
    const cm = searchThaiLocations(index, 'อ.เมืองเชียงใหม่')[0];
    assert.equal(cm.districtLabel, 'อำเภอเมืองเชียงใหม่');
  });

  it('finds by postal code', () => {
    const res = searchThaiLocations(index, '50200');
    assert.ok(res.length > 0);
    assert.ok(res.every((e) => e.zipcodes.includes('50200')));
    assert.equal(res[0].province, 'เชียงใหม่');
  });

  it('finds by subdistrict and narrows with multiple tokens', () => {
    const res = searchThaiLocations(index, 'สุเทพ เชียงใหม่');
    assert.ok(res.some((e) => e.subdistrictLabel === 'ตำบลสุเทพ'));
    assert.equal(searchThaiLocations(index, 'กทม ปทุมวัน')[0].districtLabel, 'เขตปทุมวัน');
  });

  it('returns empty list for blank or unknown queries', () => {
    assert.deepEqual(searchThaiLocations(index, '   '), []);
    assert.deepEqual(searchThaiLocations(index, 'zzzzzz'), []);
  });

  it('maps GPS coordinates to the nearest subdistrict', () => {
    const nearest = findNearestDistrict(index, 13.7563, 100.5018);
    assert.ok(nearest);
    assert.equal(nearest.province, 'กรุงเทพมหานคร');
    const hatyai = findNearestDistrict(index, 7.008, 100.475);
    assert.equal(hatyai?.province, 'สงขลา');
    assert.match(formatEntryDisplayName(hatyai!), /สงขลา$/);
  });

  it('ranks the province / Mueang district before a same-named subdistrict elsewhere', () => {
    const r = searchThaiLocations(index, 'เชียงใหม่');
    assert.equal(r[0].province, 'เชียงใหม่');
    assert.equal(r[0].kind, 'district');
    assert.match(r[0].districtLabel, /เมืองเชียงใหม่/);
    const firstSub = r.findIndex((e) => e.kind === 'subdistrict');
    const lastCmDistrict = r.map((e) => e.kind === 'district' && e.province === 'เชียงใหม่').lastIndexOf(true);
    assert.ok(firstSub === -1 || firstSub > lastCmDistrict);
  });
});
