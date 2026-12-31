import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ArchitectureServer } from '../index.js';

// analyzeProject reads package.json with a local readJson that replaced
// fs-extra's (#105). fs-extra stripped a leading UTF-8 BOM; a manifest saved
// by a Windows editor must still be detected, not dropped by the catch.
test('analyzeProject detects a package.json that starts with a UTF-8 BOM', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'asa-analyze-'));
  try {
    await writeFile(path.join(dir, 'package.json'),
      '\uFEFF' + JSON.stringify({ name: 'demo', dependencies: { react: '^18.0.0' } }));
    const analysis = await new ArchitectureServer().analyzeProject(dir);
    assert.ok(analysis.languages.includes('JavaScript'));
    assert.ok(analysis.frameworks.includes('React'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
