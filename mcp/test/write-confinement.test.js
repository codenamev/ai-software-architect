// Where the MCP tools may read and write (#97, #98, #99) and what setup
// installs (#9).
//
// #97: projectPath is chosen by the model, so every tool confines it to the
//      server's allowed roots (its cwd, client-declared roots, or the
//      AI_SOFTWARE_ARCHITECT_ROOTS list), compared by real path.
// #98: setup copies an allowlist straight from the framework source; nothing
//      else in the source tree (a developer's .env, settings.local.json) can
//      reach the project, and no scratch dir is left in it.
// #99: writes never go through a symlink below the project.
// #9:  a fresh install carries templates, not the framework's own ADRs,
//      reviews or deferrals log.
//
// Everything runs in fresh temp directories; HOME is pointed at one too, so
// the machine's real ~/.claude is never read or written.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir, symlink, cp, realpath } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CallToolResultSchema, ListRootsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { ArchitectureServer, resolveProjectPath, guardWriteTarget, ROOTS_ENV } from '../index.js';

const MCP_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const REPO_ROOT = path.dirname(MCP_DIR);
const SERVER = path.join(MCP_DIR, 'index.js');

const tmp = (prefix) => mkdtemp(path.join(os.tmpdir(), prefix));

// Spawn the server in `cwd` with a HOME the test owns. `roots`, when given,
// makes the client declare those directories through the MCP roots capability.
async function connect({ cwd, home, env = {}, roots }) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER],
    cwd,
    env: { PATH: process.env.PATH, HOME: home, USERPROFILE: home, CLAUDE_PLUGIN_ROOT: REPO_ROOT, ...env },
  });
  const client = new Client({ name: 'write-confinement', version: '1.0.0' }, { capabilities: roots ? { roots: {} } : {} });
  if (roots) {
    client.setRequestHandler(ListRootsRequestSchema, async () => ({
      roots: roots.map((dir) => ({ uri: pathToFileURL(dir).href })),
    }));
  }
  await client.connect(transport);
  return client;
}

function call(client, name, args) {
  return client.request({ method: 'tools/call', params: { name, arguments: args } }, CallToolResultSchema);
}

async function walk(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries.map((entry) => path.relative(dir, path.join(entry.parentPath ?? entry.path, entry.name)));
}

describe('projectPath confinement (#97)', () => {
  let home, root, outside;

  before(async () => {
    home = await tmp('asa-home-');
    root = await tmp('asa-root-');
    outside = await tmp('asa-outside-');
  });

  after(async () => {
    for (const dir of [home, root, outside]) await rm(dir, { recursive: true, force: true });
  });

  it('refuses a projectPath outside the server cwd, writing nothing', async () => {
    const client = await connect({ cwd: root, home });
    try {
      for (const name of ['setup_architecture', 'get_architecture_status', 'list_architecture_members', 'configure_pragmatic_mode']) {
        const result = await call(client, name, { projectPath: outside });
        assert.strictEqual(result.isError, true, `${name} accepted a path outside the root`);
        assert.match(result.content[0].text, /outside the directories this server may use/);
        assert.match(result.content[0].text, new RegExp(ROOTS_ENV), `${name} error does not name the override`);
      }
      assert.deepStrictEqual(await readdir(outside), [], 'something was written outside the root');
    } finally {
      await client.close();
    }
  });

  it('refuses empty, relative and missing paths with a clear message', async () => {
    const client = await connect({ cwd: root, home });
    try {
      const cases = [
        ['', /projectPath/],
        ['relative/project', /does not exist/],
        ['..', /outside the directories/],
        [path.join(root, 'does-not-exist'), /does not exist/],
      ];
      for (const [projectPath, message] of cases) {
        const result = await call(client, 'get_architecture_status', { projectPath });
        assert.strictEqual(result.isError, true, `accepted ${JSON.stringify(projectPath)}`);
        assert.match(result.content[0].text, message);
      }
    } finally {
      await client.close();
    }
  });

  it('resolves a relative projectPath against the start directory', async () => {
    const client = await connect({ cwd: root, home });
    try {
      const result = await call(client, 'get_architecture_status', { projectPath: '.' });
      assert.notStrictEqual(result.isError, true, result.content[0].text);
    } finally {
      await client.close();
    }
  });

  it('refuses a symlink inside the root that points outside it', async () => {
    const link = path.join(root, 'escape');
    await symlink(outside, link, 'dir');
    const client = await connect({ cwd: root, home });
    try {
      const result = await call(client, 'setup_architecture', { projectPath: link });
      assert.strictEqual(result.isError, true, 'symlink escape was accepted');
      assert.match(result.content[0].text, /outside the directories/);
      assert.deepStrictEqual(await readdir(outside), [], 'setup wrote through the symlink');
    } finally {
      await client.close();
      await rm(link);
    }
  });

  it('allows a project listed in AI_SOFTWARE_ARCHITECT_ROOTS', async () => {
    const client = await connect({ cwd: root, home, env: { [ROOTS_ENV]: outside } });
    try {
      const result = await call(client, 'get_architecture_status', { projectPath: outside });
      assert.notStrictEqual(result.isError, true, result.content[0].text);
      // The list is complete when set: the cwd is no longer allowed.
      const cwdResult = await call(client, 'get_architecture_status', { projectPath: root });
      assert.strictEqual(cwdResult.isError, true, 'cwd still allowed although the env list replaces it');
    } finally {
      await client.close();
    }
  });

  it('allows a project inside a root the client declares', async () => {
    const client = await connect({ cwd: root, home, roots: [outside] });
    try {
      const result = await call(client, 'get_architecture_status', { projectPath: outside });
      assert.notStrictEqual(result.isError, true, result.content[0].text);
    } finally {
      await client.close();
    }
  });

  it('never accepts the home directory or the filesystem root', async () => {
    await assert.rejects(resolveProjectPath(os.homedir(), [path.parse(os.homedir()).root]), /home directory/);
    await assert.rejects(resolveProjectPath(path.parse(root).root, [path.parse(root).root]), /filesystem root/);
  });
});

describe('setup end to end inside the root (#9, #97, #98)', () => {
  let home, root, project, source, files;

  before(async () => {
    home = await tmp('asa-home-');
    root = await tmp('asa-root-');
    project = path.join(root, 'app');
    await mkdir(project);
    await writeFile(path.join(project, 'package.json'), JSON.stringify({ name: 'app' }));

    // A framework source as a developer's checkout looks: the real tree plus
    // the gitignored files it may carry, at the root and inside the subtrees
    // setup does copy.
    source = await tmp('asa-src-');
    for (const sub of ['.architecture', '.coding-assistants', path.join('tools', 'lib')]) {
      await cp(path.join(REPO_ROOT, sub), path.join(source, sub), { recursive: true, verbatimSymlinks: true });
    }
    await writeFile(path.join(source, '.env'), 'SECRET=root\n');
    await mkdir(path.join(source, '.claude'));
    await writeFile(path.join(source, '.claude', 'settings.local.json'), '{"secret":true}');
    await writeFile(path.join(source, '.architecture', 'templates', '.env'), 'SECRET=templates\n');
    await writeFile(path.join(source, '.coding-assistants', '.env.local'), 'SECRET=assistants\n');
    await writeFile(path.join(source, '.coding-assistants', 'settings.local.json'), '{"secret":true}');

    const client = await connect({ cwd: root, home, env: { CLAUDE_PLUGIN_ROOT: source } });
    try {
      const result = await call(client, 'setup_architecture', { projectPath: project });
      assert.notStrictEqual(result.isError, true, `setup failed: ${result.content[0].text}`);
      const adr = await call(client, 'create_adr', {
        title: 'Use Postgres', context: 'c', decision: 'd', consequences: 'q', projectPath: project,
      });
      assert.notStrictEqual(adr.isError, true, `create_adr failed: ${adr.content[0].text}`);
      const pragmatic = await call(client, 'configure_pragmatic_mode', { projectPath: project, intensity: 'strict' });
      assert.notStrictEqual(pragmatic.isError, true, `configure_pragmatic_mode failed: ${pragmatic.content[0].text}`);
    } finally {
      await client.close();
    }
    files = await walk(project);
  });

  after(async () => {
    for (const dir of [home, root, source]) await rm(dir, { recursive: true, force: true });
  });

  it('installs a working framework', async () => {
    for (const rel of ['.architecture/members.yml', '.architecture/templates/adr-template.md', '.architecture/config.yml',
      '.architecture/principles.md', 'CLAUDE.md', '.coding-assistants/claude/CLAUDE.md', '.coding-assistants/claude-code/claude-code.md']) {
      assert.ok(files.includes(rel), `${rel} missing`);
    }
    assert.ok((await readdir(path.join(project, 'agents'))).length >= 8, 'subagents not generated');
    assert.ok(files.includes('.architecture/decisions/adrs/ADR-001-use-postgres.md'), 'create_adr did not write');
    assert.match(await readFile(path.join(project, '.architecture', 'config.yml'), 'utf8'), /intensity: strict/);
  });

  it('copies no gitignored or secret files from the source', () => {
    const leaked = files.filter((rel) => /(^|\/)(\.env(\..+)?|settings\.local\.json|node_modules|\.git)$/.test(rel));
    assert.deepStrictEqual(leaked, []);
    assert.ok(!files.some((rel) => rel.startsWith('.claude')), '.claude/ copied into the project');
  });

  it('leaves no .architecture-temp in the project', () => {
    assert.ok(!existsSync(path.join(project, '.architecture-temp')));
  });

  it("installs none of the framework's own ADRs, reviews or deferrals log (#9)", async () => {
    const adrs = await readdir(path.join(project, '.architecture', 'decisions', 'adrs'));
    assert.deepStrictEqual(adrs.sort(), ['.gitkeep', 'ADR-001-use-postgres.md'], 'framework ADRs copied');
    const reviews = await readdir(path.join(project, '.architecture', 'reviews'));
    assert.deepStrictEqual(reviews.sort(), ['.gitkeep', 'initial-system-analysis.md'], 'framework reviews copied');
    for (const dir of ['recalibration', 'comparisons']) {
      assert.deepStrictEqual(await readdir(path.join(project, '.architecture', dir)), ['.gitkeep'], `${dir}/ not empty`);
    }
    for (const dir of ['research', 'implementation']) {
      assert.ok(!existsSync(path.join(project, '.architecture', dir)), `${dir}/ copied`);
    }
    assert.ok(!existsSync(path.join(project, '.architecture', 'documentation-guidelines.md')), 'methodology docs copied');
    assert.strictEqual(
      await readFile(path.join(project, '.architecture', 'deferrals.md'), 'utf8'),
      await readFile(path.join(REPO_ROOT, '.architecture', 'templates', 'deferrals.md'), 'utf8'),
      "deferrals.md is not the template's",
    );
  });

  it('seeds members.yml without framework provenance (#147)', async () => {
    const members = await readFile(path.join(project, '.architecture', 'members.yml'), 'utf8');
    assert.doesNotMatch(members, /motivated_by/);
  });
});

describe('writes never follow symlinks (#99)', () => {
  let outside, server;

  before(async () => {
    outside = await tmp('asa-outside-');
    server = new ArchitectureServer();
  });

  after(async () => { await rm(outside, { recursive: true, force: true }); });

  async function withProject(fn) {
    const project = await tmp('asa-proj-');
    try { await fn(project); } finally { await rm(project, { recursive: true, force: true }); }
  }

  it('guardWriteTarget refuses a symlinked target or parent and rebases onto the real path', async () => {
    await withProject(async (project) => {
      await symlink(path.join(outside, 'x.md'), path.join(project, 'file.md'));
      await symlink(outside, path.join(project, 'dir'), 'dir');
      await assert.rejects(guardWriteTarget(project, path.join(project, 'file.md')), /is a symlink/);
      await assert.rejects(guardWriteTarget(project, path.join(project, 'dir', 'new.md')), /dir is a symlink/);
      await assert.rejects(guardWriteTarget(project, path.join(project, '..', 'escape.md')), /not inside the project/);
      assert.strictEqual(await guardWriteTarget(project, path.join(project, 'a', 'b.md')), path.join(await realpath(project), 'a', 'b.md'));
    });
  });

  for (const [name, plant] of [
    ['CLAUDE.md', (project) => symlink(path.join(outside, 'CLAUDE.md'), path.join(project, 'CLAUDE.md'))],
    ['agents/', (project) => symlink(outside, path.join(project, 'agents'), 'dir')],
    ['.architecture', (project) => symlink(path.join(outside, 'arch'), path.join(project, '.architecture'), 'dir')],
  ]) {
    it(`setup refuses a symlinked ${name} before writing anything`, async () => {
      await withProject(async (project) => {
        await plant(project);
        const before = await readdir(project);
        await assert.rejects(server.setupArchitecture({ projectPath: project }), /is a symlink/);
        assert.deepStrictEqual(await readdir(project), before, 'setup wrote into the project before refusing');
        assert.deepStrictEqual(await readdir(outside), [], 'setup wrote through the symlink');
      });
    });
  }

  it("setup keeps the project's own agents/*.md and names the ones it did not overwrite (#101)", async () => {
    await withProject(async (project) => {
      const agents = path.join(project, 'agents');
      await mkdir(agents);
      await writeFile(path.join(agents, 'security-specialist.md'), 'my own agent\n');
      await writeFile(path.join(agents, 'unrelated.md'), 'not ours\n');
      const result = await server.setupArchitecture({ projectPath: project });
      const text = result.content[0].text;
      assert.notStrictEqual(result.isError, true, text);
      assert.strictEqual(await readFile(path.join(agents, 'security-specialist.md'), 'utf8'), 'my own agent\n', 'existing agent overwritten');
      assert.strictEqual(await readFile(path.join(agents, 'unrelated.md'), 'utf8'), 'not ours\n');
      assert.match(text, /Not overwritten, so these members have no generated subagent in agents\/: security-specialist\.md\. .*generate-subagents/);
      const generated = (await readdir(agents)).filter((f) => !['security-specialist.md', 'unrelated.md'].includes(f));
      const roster = (await readdir(path.join(REPO_ROOT, 'agents'))).filter((f) => f.endsWith('.md'));
      assert.deepStrictEqual(generated.sort(), roster.filter((f) => f !== 'security-specialist.md').sort(), 'other subagents not generated');
      assert.match(text, new RegExp(`${generated.length} written, 0 already present and identical, 1 kept because the project's own file differs \\(${roster.length} generated\\)`));

      // An identical file is counted as present, not as kept.
      const again = await tmp('asa-proj-');
      try {
        await mkdir(path.join(again, 'agents'));
        await cp(path.join(agents, generated[0]), path.join(again, 'agents', generated[0]));
        const second = (await server.setupArchitecture({ projectPath: again })).content[0].text;
        assert.match(second, new RegExp(`${roster.length - 1} written, 1 already present and identical, 0 kept`));
        assert.doesNotMatch(second, /Not overwritten/);
      } finally {
        await rm(again, { recursive: true, force: true });
      }
    });
  });

  it('setup reports a directory where a subagent file goes as not a file, not as a differing file (#101)', async () => {
    await withProject(async (project) => {
      await mkdir(path.join(project, 'agents', 'systems-architect.md'), { recursive: true });
      const text = (await server.setupArchitecture({ projectPath: project })).content[0].text;
      assert.match(text, /0 kept because the project's own file differs, 1 skipped because something other than a file is at the path \(systems-architect\.md\)/);
      assert.match(text, /no generated subagent in agents\/: systems-architect\.md/);
    });
  });

  it('create_adr refuses a symlinked decisions/adrs and a symlinked superseded ADR', async () => {
    await withProject(async (project) => {
      await server.setupArchitecture({ projectPath: project });
      const adrs = path.join(project, '.architecture', 'decisions', 'adrs');
      const adr = { title: 'T', context: 'c', decision: 'd', consequences: 'q', projectPath: project };

      // A committed ADR that is a link to a file outside the project.
      const target = path.join(outside, 'old.md');
      await writeFile(target, '---\nstatus: accepted\n---\n# ADR-001: Old\n\n## Status\n\nAccepted\n');
      const original = await readFile(target, 'utf8');
      await symlink(target, path.join(adrs, 'ADR-001-old.md'));
      await assert.rejects(server.createADR({ ...adr, supersedes: 'ADR-001' }), /is a symlink/);
      assert.strictEqual(await readFile(target, 'utf8'), original, 'superseded ADR rewritten through the link');
      assert.deepStrictEqual((await readdir(adrs)).filter((f) => f.startsWith('ADR-002')), [], 'new ADR written before the refusal');

      await rm(adrs, { recursive: true });
      await mkdir(path.join(outside, 'adrs'));
      await symlink(path.join(outside, 'adrs'), adrs, 'dir');
      await assert.rejects(server.createADR(adr), /is a symlink/);
      assert.deepStrictEqual(await readdir(path.join(outside, 'adrs')), [], 'ADR written through the link');
    });
    await rm(outside, { recursive: true, force: true });
    await mkdir(outside);
  });

  it('configure_pragmatic_mode refuses a symlinked config.yml', async () => {
    await withProject(async (project) => {
      await server.setupArchitecture({ projectPath: project });
      const config = path.join(project, '.architecture', 'config.yml');
      const target = path.join(outside, 'config.yml');
      await cp(config, target);
      const original = await readFile(target, 'utf8');
      await rm(config);
      await symlink(target, config);
      await assert.rejects(server.configurePragmaticMode({ projectPath: project, intensity: 'strict' }), /is a symlink/);
      assert.strictEqual(await readFile(target, 'utf8'), original, 'config.yml rewritten through the link');
    });
  });
});
