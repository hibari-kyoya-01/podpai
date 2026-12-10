import assert from 'node:assert/strict';
import test from 'node:test';
import { rrHeadline, rrPercent, rrPercentRange } from '../../src/lib/rr-format.ts';

test('rrHeadline: สูงกว่าเกณฑ์', () => {
  assert.equal(rrHeadline(1.1), 'สูงขึ้น +10% (1.10 เท่า)');
  assert.equal(rrPercent(1.104), 10);
});
test('rrHeadline: เท่ากับ/ต่ำกว่าเกณฑ์', () => {
  assert.equal(rrHeadline(1.0), 'เท่ากับเกณฑ์ WHO (1.00 เท่า)');
  assert.equal(rrHeadline(0.95), 'ต่ำกว่าเกณฑ์ 5% (0.95 เท่า)');
});
test('rrPercentRange', () => {
  assert.equal(rrPercentRange(1.08, 1.12), '+8% ถึง +12%');
});
