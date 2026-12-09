// PreToolUse(Bash): บล็อกคำสั่งอันตราย — DROP TABLE, rm -rf, git push --force / -f
// อ่าน JSON จาก stdin; exit 2 = บล็อก (stderr ส่งกลับให้ Claude)
let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  let cmd = '';
  try {
    cmd = String(JSON.parse(raw)?.tool_input?.command ?? '');
  } catch {
    process.exit(0);
  }

  const rules = [
    [/\bdrop\s+table\b/i, 'DROP TABLE (กฎเหล็ก: migration ต้อง additive เท่านั้น)'],
    [/\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r|--recursive\b.*--force|--force\b.*--recursive)\b/i, 'rm -rf'],
    [/\bgit\s+push\b[^\n;&|]*(--force\b|--force-with-lease\b|\s-f\b)/i, 'git push --force'],
    [/\bgit\s+push\b[^\n;&|]*\s\+\S/i, 'git push +refspec (force)'],
    [/\bRemove-Item\b[^\n;&|]*-Recurse[^\n;&|]*-Force|\bRemove-Item\b[^\n;&|]*-Force[^\n;&|]*-Recurse/i, 'Remove-Item -Recurse -Force'],
  ];

  for (const [re, label] of rules) {
    if (re.test(cmd)) {
      process.stderr.write(
        `BLOCKED by .claude/hooks/block-dangerous.mjs: ${label}. ` +
          'ขอให้ผู้ใช้ทำเองหรือยืนยันก่อน ห้ามหาทางเลี่ยง hook นี้\n',
      );
      process.exit(2);
    }
  }
  process.exit(0);
});
