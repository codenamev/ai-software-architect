import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  ArchitectureServer, CLAUDE_MD_SNIPPET, CLAUDE_MD_SNIPPET_PATH, CLAUDE_MD_MARKER,
} from '../index.js';

// #111: the section setup appends to a project's CLAUDE.md has one canonical
// text. MCP setup reads it from the framework source, keeps a fallback copy for
// older sources, and the setup-architect skill mirrors it; all three must match.
const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const GUIDE = path.join(REPO_ROOT, 'skills/setup-architect/references/customization-guide.md');

function guideTemplateBlock(guide) {
  const section = guide.slice(guide.indexOf('## Update CLAUDE.md Integration'));
  const match = section.match(/### Template[\s\S]*?```markdown\n([\s\S]*?)```/);
  assert.ok(match, 'customization guide has no ```markdown template block under Update CLAUDE.md Integration');
  return match[1];
}

describe('CLAUDE.md snippet (#111)', () => {
  let canonical;
  before(async () => { canonical = await readFile(path.join(REPO_ROOT, CLAUDE_MD_SNIPPET_PATH), 'utf8'); });

  it('the canonical file and the built-in fallback are identical', () => {
    assert.strictEqual(CLAUDE_MD_SNIPPET, canonical);
    assert.ok(canonical.startsWith(CLAUDE_MD_MARKER));
  });

  it('the setup-architect skill template mirrors the canonical file', async () => {
    assert.strictEqual(guideTemplateBlock(await readFile(GUIDE, 'utf8')), canonical);
  });

  it('stays a pointer: one line of body under the heading (ADR-005 budget)', () => {
    const body = canonical.split('\n').slice(1).filter((line) => line.trim());
    assert.strictEqual(body.length, 1, `snippet body grew to ${body.length} lines`);
    assert.match(canonical, /\.architecture\/agent_docs\/README\.md/);
  });
});

describe('setupClaudeIntegration (#111)', () => {
  let dir;
  before(async () => { dir = await mkdtemp(path.join(os.tmpdir(), 'asa-claude-md-')); });
  after(async () => { if (dir) await rm(dir, { recursive: true, force: true }); });

  async function project(name, claudeMd) {
    const projectDir = path.join(dir, name);
    await mkdir(projectDir, { recursive: true });
    if (claudeMd !== undefined) await writeFile(path.join(projectDir, 'CLAUDE.md'), claudeMd);
    return path.join(projectDir, 'CLAUDE.md');
  }

  it('appends the canonical snippet once to an existing CLAUDE.md', async () => {
    const claudeMd = await project('existing', '# My project\n\nOur rules.\n');
    const server = new ArchitectureServer();
    await server.setupClaudeIntegration(claudeMd, REPO_ROOT);
    await server.setupClaudeIntegration(claudeMd, REPO_ROOT);
    const text = await readFile(claudeMd, 'utf8');
    assert.ok(text.startsWith('# My project\n\nOur rules.\n'), 'existing content must be kept');
    assert.ok(text.endsWith(`\n\n${CLAUDE_MD_SNIPPET}`), 'snippet must be appended verbatim');
    assert.strictEqual(text.split(CLAUDE_MD_MARKER).length - 1, 1, 'snippet appended twice');
  });

  it('creates CLAUDE.md with the snippet when there is none', async () => {
    const claudeMd = await project('fresh');
    await new ArchitectureServer().setupClaudeIntegration(claudeMd, REPO_ROOT);
    const text = await readFile(claudeMd, 'utf8');
    assert.ok(text.startsWith('# CLAUDE.md\n'));
    assert.ok(text.endsWith(CLAUDE_MD_SNIPPET));
  });

  it('falls back to the built-in snippet when the source still has the placeholder template', async () => {
    const staleSource = path.join(dir, 'stale-source');
    await mkdir(path.join(staleSource, '.coding-assistants', 'claude'), { recursive: true });
    await writeFile(path.join(staleSource, CLAUDE_MD_SNIPPET_PATH),
      '# CLAUDE.md\n\n## Key Commands\n\n# TODO: Add specific installation commands\n');
    const claudeMd = await project('stale', '# Mine\n');
    const note = await new ArchitectureServer().setupClaudeIntegration(claudeMd, staleSource);
    const text = await readFile(claudeMd, 'utf8');
    assert.doesNotMatch(text, /TODO/);
    assert.ok(text.endsWith(CLAUDE_MD_SNIPPET));
    assert.match(note, /does not start with/, 'the fallback must be reported, not silent');
  });

  it('returns no note when the source simply has no snippet file', async () => {
    const bareSource = path.join(dir, 'bare-source');
    await mkdir(bareSource, { recursive: true });
    const claudeMd = await project('bare', '# Mine\n');
    const note = await new ArchitectureServer().setupClaudeIntegration(claudeMd, bareSource);
    assert.strictEqual(note, null);
    assert.ok((await readFile(claudeMd, 'utf8')).endsWith(CLAUDE_MD_SNIPPET));
  });

  it('reports a read error other than ENOENT instead of swallowing it', async () => {
    const brokenSource = path.join(dir, 'broken-source');
    // A directory where the snippet file should be: readFile fails with EISDIR.
    await mkdir(path.join(brokenSource, CLAUDE_MD_SNIPPET_PATH), { recursive: true });
    const claudeMd = await project('broken', '# Mine\n');
    const note = await new ArchitectureServer().setupClaudeIntegration(claudeMd, brokenSource);
    assert.match(note, /Could not read .*EISDIR/);
    assert.ok((await readFile(claudeMd, 'utf8')).endsWith(CLAUDE_MD_SNIPPET));
  });
});
