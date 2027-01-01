import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const manifest = JSON.parse(readFileSync(join(REPO_ROOT, 'hooks', 'hooks.json'), 'utf8'));
const commands = Object.values(manifest.hooks).flat().flatMap(entry => entry.hooks.map(h => h.command));

const commandFor = script => {
  const found = commands.find(c => c.includes(script));
  assert.ok(found, `hooks.json does not register ${script}`);
  return found;
};

// The library tests import the hook code directly, so nothing there notices
// when the command line in hooks.json can't start it. A hook that fails to
// start exits 1, which Claude Code treats as non-blocking: the edit goes
// through and the guard is off.
describe('hooks.json commands from a plugin path containing a space', () => {
  let tmp;
  let pluginRoot;
  let project;

  before(() => {
    tmp = mkdtempSync(join(tmpdir(), 'asa-hooks-'));
    pluginRoot = join(tmp, 'plug in');
    project = join(tmp, 'project');
    for (const dir of ['hooks', 'lib']) {
      cpSync(join(REPO_ROOT, 'tools', dir), join(pluginRoot, 'tools', dir), { recursive: true });
    }
    cpSync(join(REPO_ROOT, 'tools', 'package.json'), join(pluginRoot, 'tools', 'package.json'));
    const adrs = join(project, '.architecture', 'decisions', 'adrs');
    mkdirSync(adrs, { recursive: true });
    writeFileSync(
      join(adrs, 'ADR-001-money.md'),
      '---\nstatus: accepted\naffects: src/**\n---\n\n# ADR-001: Money\n\n## Context\nx\n\n## Decision\nx\n\n## Consequences\nx\n'
    );
    writeFileSync(join(adrs, 'ADR-002-broken.md'), '# ADR-002: Broken\n');
  });

  after(() => rmSync(tmp, { recursive: true, force: true }));

  // Shell-form hooks run through a shell (`sh -c`, or Git Bash on Windows)
  // with the plugin root in the environment.
  const run = (script, relPath) => spawnSync('sh', ['-c', commandFor(script)], {
    cwd: project,
    env: { ...process.env, CLAUDE_PLUGIN_ROOT: pluginRoot, CLAUDE_ALLOW_PROTECTED: '' },
    input: JSON.stringify({ cwd: project, tool_input: { file_path: join(project, relPath) } }),
    encoding: 'utf8',
  });

  it('protect-files blocks an edit to members.yml', () => {
    const result = run('protect-files-hook.js', '.architecture/members.yml');
    assert.strictEqual(result.status, 2, result.stderr);
    assert.match(result.stderr, /Refusing to edit protected file/);
  });

  it('adr-context names the governing ADR', () => {
    const result = run('adr-context-hook.js', 'src/price.js');
    assert.strictEqual(result.status, 0, result.stderr);
    assert.match(result.stdout, /ADR-001/);
  });

  it('validate-adr rejects a malformed ADR', () => {
    const result = run('validate-adr-hook.js', '.architecture/decisions/adrs/ADR-002-broken.md');
    assert.strictEqual(result.status, 2, result.stderr);
    assert.match(result.stderr, /ADR validation failed/);
  });

  it('every command uses the plain placeholder, inside double quotes', () => {
    // Claude Code substitutes ${CLAUDE_PLUGIN_ROOT} itself. A shell default
    // such as ${CLAUDE_PLUGIN_ROOT:-.} is left for the shell to expand, and
    // PowerShell (Windows without Git Bash) has no such syntax.
    for (const command of commands) {
      assert.match(command, /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/tools\/hooks\/[a-z-]+\.js"$/);
    }
  });
});
