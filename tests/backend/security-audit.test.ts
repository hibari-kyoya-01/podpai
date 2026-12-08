import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function listFilesRecursive(dirRel: string): string[] {
  const fullDir = path.join(ROOT, dirRel);
  const results: string[] = [];
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const rel = path.join(dirRel, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(rel));
    } else {
      results.push(rel);
    }
  }
  return results;
}

describe('Step 5 Security, Privacy & Compliance Audit', () => {
  it('enables RLS and revokes anon/authenticated direct access on all user tables in schema.sql', () => {
    const schema = readText('docs/outputs/schema.sql');
    const userTables = [
      'user_sessions',
      'health_profiles',
      'locations',
      'risk_results',
      'line_links',
      'notification_logs',
    ];

    for (const table of userTables) {
      assert.match(
        schema,
        new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
        `Missing RLS on ${table}`,
      );
      assert.match(
        schema,
        new RegExp(`REVOKE ALL ON public\\.${table} FROM anon, authenticated;`),
        `Missing REVOKE ALL on ${table}`,
      );
    }
    assert.match(schema, /ALTER TABLE public\.air_quality_cache ENABLE ROW LEVEL SECURITY;/);
  });

  it('never leaks server-only secret names into frontend src/ bundle', () => {
    const frontendFiles = listFilesRecursive('src').filter(
      (f) => f.endsWith('.ts') || f.endsWith('.tsx'),
    );
    const forbiddenSecrets = [
      'SUPABASE_SERVICE_ROLE_KEY',
      'LINE_CHANNEL_SECRET',
      'LINE_CHANNEL_ACCESS_TOKEN',
      'LINE_ID_ENCRYPTION_KEY',
      'CRON_SECRET',
    ];

    for (const file of frontendFiles) {
      const content = readText(file);
      for (const secret of forbiddenSecrets) {
        assert.equal(
          content.includes(secret),
          false,
          `Found server secret ${secret} in client file ${file}`,
        );
      }
    }
  });

  it('stores only session_id in sessionStorage and never persists health profile in browser storage', () => {
    const storeContent = readText('src/store/useLungSimulatorStore.ts');
    assert.match(storeContent, /SESSION_ID_STORAGE_KEY = 'podpai_session_id'/);
    // ตรวจว่าไม่มีการเรียกใช้ localStorage จริงในโค้ด (ไม่นับ comment อธิบายข้อจำกัด)
    assert.equal(/\blocalStorage\s*\./.test(storeContent), false);
    assert.equal(
      storeContent.includes('sessionStorage.setItem(\'health'),
      false,
    );
  });

  it('uses unpredictable random token filenames in result-card storage instead of session_id', () => {
    const resultCardFn = readText('supabase/functions/result-card/index.ts');
    assert.match(resultCardFn, /crypto\.getRandomValues/);
    assert.match(resultCardFn, /cards\/\$\{randomToken\}-\$\{body\.ratio\}\.png|cards\/\$\{randomToken\}-\$\{ratio\}\.png/);
  });

  it('displays MedicalDisclaimer across all result views and avoids banned medical claims', () => {
    const resultViews = [
      'src/components/LungSimulationView.tsx',
      'src/components/ResultCardGenerator.tsx',
      'src/components/LineConnectCTA.tsx',
    ];

    for (const view of resultViews) {
      const content = readText(view);
      assert.match(
        content,
        /MedicalDisclaimer/,
        `Missing MedicalDisclaimer in ${view}`,
      );
    }

    const allSourceFiles = [
      ...listFilesRecursive('src'),
      ...listFilesRecursive('supabase/functions'),
    ].filter((f) => f.endsWith('.ts') || f.endsWith('.tsx'));

    for (const file of allSourceFiles) {
      const contentWithoutComments = readText(file)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      assert.equal(
        contentWithoutComments.includes('แม่นยำ 100%'),
        false,
        `Banned phrase 'แม่นยำ 100%' found in ${file}`,
      );
    }
  });
});
