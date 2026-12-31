import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ArchitectureServer } from '../index.js';
import { MAX_FILES, detectProject, globToRegExp, validateEcosystem } from '../detect.js';
import { ecosystems } from '../ecosystems/index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRAMEWORK_ROOT = path.resolve(HERE, '..', '..');

let tmp;
before(async () => { tmp = await mkdtemp(path.join(os.tmpdir(), 'asa-ecosystems-')); });
after(async () => { await rm(tmp, { recursive: true, force: true }); });

async function project(files) {
  const root = await mkdtemp(path.join(tmp, 'p-'));
  for (const [rel, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
    await writeFile(path.join(root, rel), content);
  }
  return root;
}

// Every ecosystem file runs against its own sample projects.
describe('built-in ecosystems (ADR-017)', async () => {
  const names = (await readdir(path.join(HERE, '..', 'ecosystems')))
    .filter((file) => file.endsWith('.js') && file !== 'index.js')
    .map((file) => path.basename(file, '.js'));

  it('lists every ecosystem file in index.js', async () => {
    const modules = await Promise.all(names.map((name) => import(`../ecosystems/${name}.js`)));
    assert.deepEqual(new Set(ecosystems), new Set(modules.map((m) => m.default)));
  });

  for (const name of names) {
    it(`${name}: is valid and has samples both with and without tests`, async () => {
      validateEcosystem((await import(`../ecosystems/${name}.js`)).default);
      const samples = JSON.parse(await readFile(path.join(HERE, 'samples', `${name}.json`), 'utf8'));
      const answers = new Set(samples.map((s) => s.expect.hasTests));
      assert.ok(answers.has(true) && answers.has(false), 'needs one sample with tests and one without');
      for (const { name: label, files, expect } of samples) {
        const { notes, ...found } = await detectProject(await project(files));
        assert.deepEqual(found, expect, `${name}: ${label}`);
      }
    });
  }
});

describe('detectProject', () => {
  it('reports every ecosystem in a mixed repo', async () => {
    const found = await detectProject(await project({
      Gemfile: "gem 'rails'\n", 'package.json': '{"dependencies":{"react":"1"}}', 'spec/a_spec.rb': '',
    }));
    assert.deepEqual(found.languages, ['JavaScript', 'Ruby']);
    assert.deepEqual(found.packageManagers, ['npm', 'bundler']);
    assert.deepEqual(found.frameworks, ['React', 'Rails']);
    assert.equal(found.hasTests, true);
  });

  it('says unknown, not no, for an ecosystem it does not know', async () => {
    const found = await detectProject(await project({ 'mix.exs': '', 'test/a_test.exs': '' }));
    assert.deepEqual(found.languages, []);
    assert.equal(found.hasTests, null);
  });

  it('says unknown when the file cap cuts the search short', async () => {
    const root = await project({ 'go.mod': 'module a\n' });
    const names = Array.from({ length: MAX_FILES + 1 }, (_, i) => path.join(root, `f${i}.txt`));
    for (let i = 0; i < names.length; i += 200) {
      await Promise.all(names.slice(i, i + 200).map((file) => writeFile(file, '')));
    }
    assert.equal((await detectProject(root)).hasTests, null);
  });

  it('matches globs by path segment', () => {
    assert.ok(globToRegExp('**/*_test.go').test('a_test.go'));
    assert.ok(globToRegExp('**/*_test.go').test('x/y/a_test.go'));
    assert.ok(!globToRegExp('*.go').test('x/a.go'));
    assert.ok(globToRegExp('**/*.{test,spec}.js').test('x/a.spec.js'));
    assert.ok(!globToRegExp('a.js').test('abjs'));
  });
});

describe("a project's own ecosystems", () => {
  const ELIXIR = `export default {
    language: 'Elixir', packageManager: 'mix',
    detect: { some: [{ path: 'mix.exs' }] },
    tests: { some: [{ glob: 'test/**/*_test.exs' }] },
  };\n`;

  it('loads .architecture/ecosystems/*.mjs', async () => {
    const found = await detectProject(await project({
      '.architecture/ecosystems/elixir.mjs': ELIXIR, 'mix.exs': '', 'test/a_test.exs': '',
    }));
    assert.deepEqual(found.languages, ['Elixir']);
    assert.equal(found.hasTests, true);
    assert.match(found.notes[0], /^Loaded .*elixir\.mjs$/);
  });

  it('replaces the built-in ecosystem for the same language', async () => {
    const found = await detectProject(await project({
      '.architecture/ecosystems/go.mjs': "export default { language: 'Go', packageManager: 'bazel', detect: { some: [{ path: 'go.mod' }] } };\n",
      'go.mod': 'module a\n',
    }));
    assert.deepEqual(found.languages, ['Go']);
    assert.deepEqual(found.packageManagers, ['bazel']);
    assert.equal(found.hasTests, null);
  });

  it('picks up an edited file without a restart', async () => {
    const root = await project({ '.architecture/ecosystems/x.mjs': ELIXIR, 'mix.exs': '' });
    await detectProject(root);
    const file = path.join(root, '.architecture/ecosystems/x.mjs');
    await writeFile(file, ELIXIR.replace("'Elixir'", "'Gleam'"));
    await utimes(file, new Date(), new Date(Date.now() + 5000));
    assert.deepEqual((await detectProject(root)).languages, ['Gleam']);
  });

  for (const [label, source, reason] of [
    ['a syntax error', 'export default {', /Skipped .*bad\.mjs: ./],
    ['no default export', 'export const a = 1;', /default export/],
    ['a rule with no items', "export default { language: 'X', detect: { some: [] } };", /non-empty list/],
    ['a string where a pattern belongs', "export default { language: 'X', detect: { some: [{ path: 'a', contains: 'b' }] } };", /regular expression/],
    ['a name that spans lines', "export default { language: 'X\\n# Heading', detect: { some: [{ path: 'a' }] } };", /one-line string/],
  ]) {
    it(`reports and skips a file with ${label}`, async () => {
      const found = await detectProject(await project({
        '.architecture/ecosystems/bad.mjs': source, 'go.mod': 'module a\n',
      }));
      assert.deepEqual(found.languages, ['Go']);
      assert.equal(found.notes.length, 1);
      assert.match(found.notes[0], reason);
      assert.doesNotMatch(found.notes[0], /\n/);
    });
  }

  async function setup(files) {
    const root = await project(files);
    const previous = process.env.CLAUDE_PLUGIN_ROOT;
    process.env.CLAUDE_PLUGIN_ROOT = FRAMEWORK_ROOT;
    try {
      const result = await new ArchitectureServer().setupArchitecture({ projectPath: root });
      return { root, text: result.content[0].text };
    } finally {
      if (previous === undefined) delete process.env.CLAUDE_PLUGIN_ROOT;
      else process.env.CLAUDE_PLUGIN_ROOT = previous;
    }
  }

  it('setup runs when .architecture/ holds only ecosystems/, and keeps the file', async () => {
    const { root, text } = await setup({ '.architecture/ecosystems/elixir.mjs': ELIXIR, 'mix.exs': '', 'test/a_test.exs': '' });
    assert.match(text, /Detected languages: Elixir/);
    assert.equal(await readFile(path.join(root, '.architecture/ecosystems/elixir.mjs'), 'utf8'), ELIXIR);
    assert.match(await readFile(path.join(root, '.architecture/reviews/initial-system-analysis.md'), 'utf8'), /\*\*Has Tests\*\*: Yes/);
  });

  it('setup still refuses when anything else is in .architecture/', async () => {
    const { text } = await setup({ '.architecture/ecosystems/elixir.mjs': ELIXIR, '.architecture/notes.md': 'mine' });
    assert.match(text, /no members\.yml/);
  });

  it('an unknown ecosystem gets no testing advice', async () => {
    const { root } = await setup({ 'mix.exs': '' });
    const report = await readFile(path.join(root, '.architecture/reviews/initial-system-analysis.md'), 'utf8');
    assert.match(report, /\*\*Has Tests\*\*: Unknown/);
    assert.doesNotMatch(report, /testing strategy$/im);
  });
});
