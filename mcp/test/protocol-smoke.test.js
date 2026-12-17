// Protocol-level smoke test for the MCP server.
//
// The rest of the suite reaches ArchitectureServer's setup methods by importing
// the class directly (tools/test/setup-fidelity.test.js), which never resolves
// @modelcontextprotocol/sdk - index.js loads it through dynamic import() inside
// _initServer()/run(). That leaves the SDK, the request handlers, the advertised
// schemas and the stdio transport with no coverage at all, so a dependency bump
// or an entrypoint change can break the server while CI stays green.
//
// These tests talk to a spawned server over a real stdio transport, so they fail
// on exactly the breakage the import-based tests cannot see.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, mkdir, rm, symlink, readFile, readdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ListToolsResultSchema, CallToolResultSchema } from '@modelcontextprotocol/sdk/types.js';

const MCP_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SERVER = path.join(MCP_DIR, 'index.js');

// Every tool index.js advertises, matching mcp/README.md "Available Tools
// (7 Tier-1 Tools)". A tool disappearing is a break for anyone whose prompts
// reference it, so the set is asserted exactly rather than as a subset.
const EXPECTED_TOOLS = [
  'setup_architecture',
  'create_adr',
  'list_architecture_members',
  'get_architecture_status',
  'configure_pragmatic_mode',
  'get_implementation_guidance',
  'find_relevant_adrs',
].sort();

// Spawn the server at `entry` and return a connected client. Callers close it.
// The server starts in the temp directory, so the projects these tests create
// under it are inside its default allowed root (#97).
async function connect(entry) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entry],
    cwd: os.tmpdir(),
  });
  const client = new Client({ name: 'protocol-smoke', version: '1.0.0' }, { capabilities: {} });
  await client.connect(transport);
  return client;
}

describe('MCP protocol smoke test', () => {
  let client;
  let projectDir;

  before(async () => {
    projectDir = await mkdtemp(path.join(os.tmpdir(), 'asa-smoke-'));
    client = await connect(SERVER);
  });

  after(async () => {
    if (client) await client.close();
    if (projectDir) await rm(projectDir, { recursive: true, force: true });
  });

  it('completes the initialize handshake over stdio', async () => {
    // Reaching this point already means the handshake succeeded, since connect()
    // awaits it. The assertion pins the identity the server reports back.
    const info = client.getServerVersion();
    assert.strictEqual(info.name, 'ai-software-architect');

    // Read rather than hardcode: tools/ already enforces single-version
    // consistency across files (ADR-011), so hardcoding here would only add a
    // second place to update. What this checks is that the version actually
    // reaches the wire.
    const pkg = JSON.parse(await readFile(path.join(MCP_DIR, 'package.json'), 'utf8'));
    assert.strictEqual(info.version, pkg.version);
  });

  it('advertises exactly the documented tool set', async () => {
    const { tools } = await client.request({ method: 'tools/list', params: {} }, ListToolsResultSchema);
    assert.deepStrictEqual(tools.map(t => t.name).sort(), EXPECTED_TOOLS);
  });

  it('advertises a usable inputSchema for every tool', async () => {
    const { tools } = await client.request({ method: 'tools/list', params: {} }, ListToolsResultSchema);
    for (const tool of tools) {
      const schema = tool.inputSchema;
      assert.ok(schema, `${tool.name} has no inputSchema`);
      assert.strictEqual(schema.type, 'object', `${tool.name} inputSchema is not an object schema`);
      assert.ok(tool.description, `${tool.name} has no description`);

      // A required key with no matching property is a schema a client cannot
      // satisfy - it would prompt for a field the server never documented.
      const properties = Object.keys(schema.properties ?? {});
      for (const key of schema.required ?? []) {
        assert.ok(properties.includes(key), `${tool.name} requires "${key}" but does not define it`);
      }
    }
  });

  it('advertises the tools capability it implements', async () => {
    assert.ok(client.getServerCapabilities()?.tools, 'server does not advertise tools capability');
  });

  it('round-trips a tools/call successfully', async () => {
    // list_architecture_members against an unconfigured directory is the
    // cheapest call that exercises the CallTool handler end to end: no writes,
    // no framework tree needed, deterministic output.
    const result = await client.request({
      method: 'tools/call',
      params: { name: 'list_architecture_members', arguments: { projectPath: projectDir } },
    }, CallToolResultSchema);

    // Assert this FIRST. _setupToolHandlers catches every throw and returns a
    // well-formed {content:[{type:'text',...}], isError:true} - so shape
    // assertions alone pass even when the tool failed outright, which is
    // exactly the regression this file exists to catch. Surface the server's
    // own message when it fires.
    assert.notStrictEqual(result.isError, true, `tools/call failed: ${result.content?.[0]?.text}`);

    assert.ok(Array.isArray(result.content) && result.content.length > 0, 'no content returned');
    assert.strictEqual(result.content[0].type, 'text');
    assert.ok(result.content[0].text.length > 0, 'empty text content');
  });

  it('reports guidance as not configured when config.yml is comment-only', async () => {
    // A comment-only config.yml parses to null; reading .implementation off it
    // used to throw a TypeError instead of the not-configured message.
    const configDir = await mkdtemp(path.join(os.tmpdir(), 'asa-nullcfg-'));
    try {
      await mkdir(path.join(configDir, '.architecture'));
      await writeFile(path.join(configDir, '.architecture', 'config.yml'), '# nothing yet\n');
      const result = await client.request({
        method: 'tools/call',
        params: { name: 'get_implementation_guidance', arguments: { projectPath: configDir } },
      }, CallToolResultSchema);

      assert.notStrictEqual(result.isError, true, `tools/call failed: ${result.content?.[0]?.text}`);
      assert.match(result.content[0].text, /not configured/);
    } finally {
      await rm(configDir, { recursive: true, force: true });
    }
  });

  // A members.yml with nothing in it (comment-only or empty) parses to null,
  // and the generator treats every member field but id as optional. Both
  // members.yml readers must tolerate both instead of throwing a TypeError.
  const NONE = /No team members configured/;
  for (const [label, membersYml, expected, count] of [
    ['empty', '', NONE, 0],
    ['comment-only', '# team not chosen yet\n', NONE, 0],
    ['a bare members: key', 'members:\n', NONE, 0],
    ['a non-list members: value', 'members:\n  lead: someone\n', NONE, 0],
    ['a member with only id and name', 'members:\n  - id: solo\n    name: Solo Reviewer\n', /^\*\*Solo Reviewer\*\*\n$/m, 1],
    ['a member with only id, beside a bare entry', 'members:\n  -\n  - id: solo\n', /^\*\*solo\*\*\n$/m, 1],
  ]) {
    it(`lists members and reports status when members.yml is ${label}`, async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'asa-members-'));
      try {
        await mkdir(path.join(dir, '.architecture'));
        await writeFile(path.join(dir, '.architecture', 'members.yml'), membersYml);
        for (const name of ['list_architecture_members', 'get_architecture_status']) {
          const result = await client.request({
            method: 'tools/call',
            params: { name, arguments: { projectPath: dir } },
          }, CallToolResultSchema);
          assert.notStrictEqual(result.isError, true, `${name} failed: ${result.content?.[0]?.text}`);
          const text = result.content[0].text;
          if (name === 'list_architecture_members') {
            assert.match(text, expected);
            assert.doesNotMatch(text, /undefined|Specialties|Domains|Perspective/);
          } else {
            assert.match(text, new RegExp(`Team Members\\*\\*: ${count}\\b`));
          }
        }
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  }

  it('finds ADRs by query and by affects glob, labelling superseded ones', async () => {
    const adrDir = path.join(projectDir, '.architecture', 'decisions', 'adrs');
    await mkdir(adrDir, { recursive: true });
    await writeFile(path.join(adrDir, 'ADR-001-cache-with-redis.md'),
      '---\nstatus: Superseded\nsuperseded-by: ADR-002\n---\n# ADR-001: Cache sessions with Redis\n\nRedis holds session state.\n');
    await writeFile(path.join(adrDir, 'ADR-002-cache-in-postgres.md'),
      '---\nstatus: Accepted\nsupersedes: ADR-001\naffects: app/cache/**\n---\n# ADR-002: Cache sessions in Postgres\n\nDrop Redis; Postgres unlogged tables hold session state.\n');

    const call = async (args) => {
      const result = await client.request({
        method: 'tools/call',
        params: { name: 'find_relevant_adrs', arguments: { projectPath: projectDir, ...args } },
      }, CallToolResultSchema);
      assert.notStrictEqual(result.isError, true, `tools/call failed: ${result.content?.[0]?.text}`);
      return JSON.parse(result.content[0].text);
    };

    const byQuery = await call({ query: 'where does session cache state live?' });
    assert.strictEqual(byQuery.searched, 2);
    const old = byQuery.adrs.find(a => a.id === 'ADR-001');
    assert.ok(old, 'superseded ADR missing from results');
    assert.strictEqual(old.current, false);
    assert.deepStrictEqual(old.supersededBy, ['ADR-002']);
    assert.strictEqual(byQuery.adrs.find(a => a.id === 'ADR-002').current, true);

    const byPath = await call({ filePath: 'app/cache/session_store.rb' });
    assert.deepStrictEqual(byPath.adrs.map(a => a.id), ['ADR-002']);
    assert.ok(byPath.adrs[0].matched.includes('affects app/cache/**'));

    const none = await call({ query: 'kubernetes helm charts' });
    assert.deepStrictEqual(none.adrs, []);
    assert.match(none.note, /No ADR matched/);
  });

  it('refuses find_relevant_adrs with neither query nor filePath', async () => {
    const result = await client.request({
      method: 'tools/call',
      params: { name: 'find_relevant_adrs', arguments: { projectPath: projectDir } },
    }, CallToolResultSchema);
    assert.strictEqual(result.isError, true, 'empty lookup was accepted');
    assert.match(result.content[0].text, /query, a filePath/);
  });

  it('reports an unknown tool as an error rather than a success', async () => {
    // Proves the isError assertion above has teeth in both directions: if the
    // handler stopped signalling failure, this test goes red instead of the
    // suite quietly accepting anything.
    const result = await client.request({
      method: 'tools/call',
      params: { name: 'no_such_tool', arguments: {} },
    }, CallToolResultSchema);

    assert.strictEqual(result.isError, true, 'unknown tool was not reported as an error');
  });

  describe('create_adr supersedes', () => {
    // Own project dir: the find_relevant_adrs test above writes ADR-001/002
    // into the shared projectDir, and these tests number from an empty dir.
    let supersedeDir;
    let adrDir;
    const call = (args) => client.request({
      method: 'tools/call',
      params: { name: 'create_adr', arguments: { context: 'c', decision: 'd', consequences: 'q', projectPath: supersedeDir, ...args } },
    }, CallToolResultSchema);
    const listAdrs = async () => (await readdir(adrDir)).sort();

    before(async () => {
      supersedeDir = await mkdtemp(path.join(os.tmpdir(), 'asa-supersede-'));
      adrDir = path.join(supersedeDir, '.architecture', 'decisions', 'adrs');
      await mkdir(adrDir, { recursive: true });
    });

    after(async () => {
      if (supersedeDir) await rm(supersedeDir, { recursive: true, force: true });
    });

    it('flips the old ADR to superseded and links both ways in one call', async () => {
      const first = await call({ title: 'Use Postgres' });
      assert.notStrictEqual(first.isError, true, first.content?.[0]?.text);
      const second = await call({ title: 'Use SQLite', supersedes: 'ADR-001' });
      assert.notStrictEqual(second.isError, true, second.content?.[0]?.text);
      assert.match(second.content[0].text, /Supersedes: ADR-001/);

      const oldAdr = await readFile(path.join(adrDir, 'ADR-001-use-postgres.md'), 'utf8');
      const newAdr = await readFile(path.join(adrDir, 'ADR-002-use-sqlite.md'), 'utf8');
      const fm = (text) => text.match(/^---\n([\s\S]*?)\n---/)[1];
      assert.match(fm(oldAdr), /^status: superseded$/m);
      assert.match(fm(oldAdr), /^superseded-by: ADR-002$/m);
      assert.match(oldAdr, /## Status\n\nSuperseded by ADR-002\n/);
      assert.match(fm(newAdr), /^supersedes: ADR-001$/m);
      assert.match(fm(newAdr), /^status: proposed$/m);
    });

    it('refuses to supersede an ADR twice and writes nothing', async () => {
      const before = await listAdrs();
      const result = await call({ title: 'Use MySQL', supersedes: 'ADR-001' });
      assert.strictEqual(result.isError, true, 'second supersede of ADR-001 was accepted');
      assert.match(result.content[0].text, /already superseded by ADR-002/);
      assert.deepStrictEqual(await listAdrs(), before);
    });

    it('errors on a missing target before writing anything', async () => {
      const before = await listAdrs();
      const result = await call({ title: 'Orphan', supersedes: 'ADR-099' });
      assert.strictEqual(result.isError, true, 'unknown supersedes target was accepted');
      assert.match(result.content[0].text, /ADR-099 does not match any ADR/);
      assert.deepStrictEqual(await listAdrs(), before);
    });

    it('rejects a malformed supersedes id at the schema', async () => {
      const result = await call({ title: 'Bad ref', supersedes: '001' });
      assert.strictEqual(result.isError, true, 'malformed supersedes was accepted');
      assert.match(result.content[0].text, /supersedes/);
    });
  });

  describe('create_adr affects (#159)', () => {
    let affectsDir;
    let adrDir;
    const call = (name, args) => client.request({
      method: 'tools/call',
      params: { name, arguments: { projectPath: affectsDir, ...args } },
    }, CallToolResultSchema);
    const create = (args) => call('create_adr', { context: 'c', decision: 'd', consequences: 'q', ...args });

    before(async () => {
      affectsDir = await mkdtemp(path.join(os.tmpdir(), 'asa-affects-'));
      adrDir = path.join(affectsDir, '.architecture', 'decisions', 'adrs');
      await mkdir(adrDir, { recursive: true });
    });

    after(async () => {
      if (affectsDir) await rm(affectsDir, { recursive: true, force: true });
    });

    it('writes the globs as a block list that find_relevant_adrs matches by path', async () => {
      const created = await create({ title: 'Billing owns invoices', affects: ['src/{api,web}/billing/**', '**/*.sql'] });
      assert.notStrictEqual(created.isError, true, created.content?.[0]?.text);
      assert.match(created.content[0].text, /Affects: src\/\{api,web\}\/billing\/\*\*, \*\*\/\*\.sql/);

      const adr = await readFile(path.join(adrDir, 'ADR-001-billing-owns-invoices.md'), 'utf8');
      const fm = adr.match(/^---\n([\s\S]*?)\n---/)[1];
      assert.match(fm, /^affects:\n  - src\/\{api,web\}\/billing\/\*\*\n  - '\*\*\/\*\.sql'$/m);

      for (const filePath of ['src/web/billing/invoice.js', 'db/migrate/001_invoices.sql']) {
        const found = await call('find_relevant_adrs', { filePath });
        assert.notStrictEqual(found.isError, true, found.content?.[0]?.text);
        assert.deepStrictEqual(JSON.parse(found.content[0].text).adrs.map(a => a.id), ['ADR-001'], filePath);
      }
    });

    it('writes no affects key when the list is empty or absent', async () => {
      for (const [title, extra] of [['Empty list', { affects: [] }], ['No list', {}]]) {
        const result = await create({ title, ...extra });
        assert.notStrictEqual(result.isError, true, result.content?.[0]?.text);
        assert.doesNotMatch(result.content[0].text, /Affects:/);
      }
      for (const file of ['ADR-002-empty-list.md', 'ADR-003-no-list.md']) {
        const adr = await readFile(path.join(adrDir, file), 'utf8');
        assert.doesNotMatch(adr, /^affects:/m, file);
      }
    });

    it('rejects blank entries and entries that would break the YAML', async () => {
      const before = (await readdir(adrDir)).sort();
      for (const affects of [[''], ['   '], ['src/**\nstatus: accepted'], ["it's/**"]]) {
        const result = await create({ title: 'Bad globs', affects });
        assert.strictEqual(result.isError, true, `accepted affects ${JSON.stringify(affects)}`);
        assert.match(result.content[0].text, /affects/);
      }
      assert.deepStrictEqual((await readdir(adrDir)).sort(), before);
    });
  });

  it('rejects a call missing a required argument and names the field', async () => {
    // #30: the advertised `required` used to be decoration - a missing
    // projectPath reached path.join(undefined, ...) and came back as a Node
    // ERR_INVALID_ARG_TYPE. The SDK now validates against the same schema it
    // advertises, so the caller is told which field they left out.
    const result = await client.request({
      method: 'tools/call',
      params: { name: 'get_architecture_status', arguments: {} },
    }, CallToolResultSchema);

    assert.strictEqual(result.isError, true, 'missing required argument was accepted');
    assert.match(result.content[0].text, /projectPath/, 'rejection does not name the missing field');
    assert.doesNotMatch(result.content[0].text, /ERR_INVALID_ARG_TYPE|must be of type string/, 'Node internals leaked into the error');
  });

  it('rejects an argument outside its advertised enum', async () => {
    const result = await client.request({
      method: 'tools/call',
      params: { name: 'configure_pragmatic_mode', arguments: { projectPath: projectDir, intensity: 'max' } },
    }, CallToolResultSchema);

    assert.strictEqual(result.isError, true, 'out-of-enum intensity was accepted');
    assert.match(result.content[0].text, /intensity/, 'rejection does not name the offending field');
  });

  it('ignores an unknown extra argument rather than rejecting the call', async () => {
    // Clients that pass a stray key (older prompt templates, a superset
    // schema) keep working; the SDK strips unknown keys instead of failing.
    const result = await client.request({
      method: 'tools/call',
      params: { name: 'list_architecture_members', arguments: { projectPath: projectDir, verbose: true } },
    }, CallToolResultSchema);

    assert.notStrictEqual(result.isError, true, `extra argument rejected: ${result.content?.[0]?.text}`);
  });
});

describe('MCP server entrypoint', () => {
  let linkDir;

  before(async () => {
    linkDir = await mkdtemp(path.join(os.tmpdir(), 'asa-bin-'));
  });

  after(async () => {
    if (linkDir) await rm(linkDir, { recursive: true, force: true });
  });

  it('starts when launched through a symlink, as the packaged bin is', async () => {
    // npm installs the "mcp" bin as node_modules/.bin/mcp -> ../<pkg>/index.js,
    // and .mcp.json launches it with `npx -y ai-software-architect`. Node
    // resolves import.meta.url through that symlink but leaves process.argv[1]
    // pointing at the link, so an entrypoint guard that compares the two
    // literally never fires and the server exits 0 in silence - a dead server
    // from the client's point of view, with nothing on stderr to explain it.
    const link = path.join(linkDir, 'mcp');
    await symlink(SERVER, link);

    const client = await connect(link);
    try {
      const { tools } = await client.request({ method: 'tools/list', params: {} }, ListToolsResultSchema);
      assert.deepStrictEqual(tools.map(t => t.name).sort(), EXPECTED_TOOLS);
    } finally {
      await client.close();
    }
  });
});
