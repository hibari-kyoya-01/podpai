// PostToolUse(Edit|Write|MultiEdit): ถ้าแก้ไฟล์ใน src/lib/ หรือ supabase/functions/_shared/
// ให้รัน tsc --noEmit และ contract/unit tests ที่เกี่ยวข้อง แล้วส่งผลกลับให้ Claude
// exit 2 + stderr = แจ้ง Claude ว่าล้ม (ไม่ block การแก้ แต่ให้แก้ต่อ)
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  let file = '';
  try {
    const j = JSON.parse(raw);
    file = String(j?.tool_input?.file_path ?? j?.tool_response?.filePath ?? '');
  } catch {
    process.exit(0);
  }
  const p = file.replace(/\\/g, '/');
  if (!/\/(src\/lib|supabase\/functions\/_shared)\/[^/]+\.(ts|tsx)$/.test(p)) process.exit(0);

  const run = (cmd, args) =>
    spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32', timeout: 110000 });

  const failures = [];
  const tsc = run('npx', ['tsc', '--noEmit']);
  if (tsc.status !== 0) failures.push('tsc --noEmit:\n' + (tsc.stdout + tsc.stderr).split('\n').slice(0, 25).join('\n'));

  // test ที่ผูกกับ engine/validation/line (เร็ว) — ใช้ชุดเดียวกับ npm run test:backend เฉพาะที่เกี่ยวข้อง
  const tests = [
    'tests/backend/risk-contract.test.ts',
    'tests/backend/risk-engine.test.ts',
    'tests/backend/edge-cases.test.ts',
  ].filter(existsSync);
  if (tests.length) {
    const t = run('node', ['--test', ...tests]);
    if (t.status !== 0) failures.push('node --test:\n' + (t.stdout + t.stderr).split('\n').slice(-40).join('\n'));
  }

  if (failures.length) {
    process.stderr.write(`[post-edit-check] ล้มหลังแก้ ${p}\n${failures.join('\n---\n')}\n`);
    process.exit(2);
  }
  process.exit(0);
});
