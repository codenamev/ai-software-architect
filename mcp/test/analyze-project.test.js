import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ArchitectureServer } from '../index.js';

// #114: analyzeProject's Rails and test detection.
describe('analyzeProject detection (#114)', () => {
  let dir;
  before(async () => { dir = await mkdtemp(path.join(os.tmpdir(), 'asa-analyze-')); });
  after(async () => { if (dir) await rm(dir, { recursive: true, force: true }); });

  async function fixture(name, entries) {
    const root = path.join(dir, name);
    await mkdir(root, { recursive: true });
    for (const [rel, content] of Object.entries(entries)) {
      await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
      if (content === null) await mkdir(path.join(root, rel), { recursive: true });
      else await writeFile(path.join(root, rel), content);
    }
    return new ArchitectureServer().analyzeProject(root);
  }

  it('detects Rails from config/application.rb when the Gemfile does not name rails', async () => {
    const analysis = await fixture('rails-config', {
      Gemfile: "source 'https://rubygems.org'\ngem 'railties'\n",
      'config/application.rb': 'module App; end\n',
    });
    assert.ok(analysis.frameworks.includes('Rails'));
  });

  it('does not call a plain Ruby project Rails', async () => {
    const analysis = await fixture('plain-ruby', { Gemfile: "gem 'rack'\n" });
    assert.ok(!analysis.frameworks.includes('Rails'));
  });

  it('does not count files that merely contain "test" or "spec" in their names', async () => {
    const analysis = await fixture('no-tests', {
      'latest-notes.md': '', 'specification.md': '', 'contest.txt': '', 'inspector.js': '',
      'testing.md': '', 'spec-notes.md': '', 'attest.py': '',
    });
    assert.strictEqual(analysis.hasTests, false);
  });

  for (const [label, entries] of [
    ['a test/ directory', { test: null }],
    ['a tests/ directory', { tests: null }],
    ['a spec/ directory', { spec: null }],
    ['a __tests__/ directory', { __tests__: null }],
    ['jest.config.js', { 'jest.config.js': '' }],
    ['vitest.config.mts', { 'vitest.config.mts': '' }],
    ['pytest.ini', { 'pytest.ini': '' }],
    ['conftest.py', { 'conftest.py': '' }],
    ['.rspec', { '.rspec': '' }],
    ['phpunit.xml.dist', { 'phpunit.xml.dist': '' }],
    ['karma.conf.js', { 'karma.conf.js': '' }],
    ['a Tests/ directory', { Tests: null }],
    ['src/test/ (Maven/Gradle)', { 'src/test': null }],
    ['a root foo_test.go', { 'foo_test.go': '' }],
    ['a root test_app.py', { 'test_app.py': '' }],
    ['a root app.test.js', { 'app.test.js': '' }],
    ['a root widget.spec.tsx', { 'widget.spec.tsx': '' }],
    ['a root user_spec.rb', { 'user_spec.rb': '' }],
  ]) {
    it(`counts ${label} as tests`, async () => {
      const analysis = await fixture(`tests-${label.replace(/\W+/g, '-')}`, entries);
      assert.strictEqual(analysis.hasTests, true);
    });
  }
});
