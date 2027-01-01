import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { mkdtemp, rm, writeFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ArchitectureServer } from '../index.js';

// #116: get_architecture_status counted every .md in decisions/adrs/ and in
// reviews/, so an example ADR, a legacy 0001-slug.md or the analysis that
// setup writes itself inflated the two headline numbers. ADRs now count from
// the same ADR-NNN-slug.md set validate-adr and find_relevant_adrs use.

const textOf = (result) => result.content.map((c) => c.text).join('\n');
const line = (text, label) => text.split('\n').find((l) => l.includes(label)) ?? '';

describe('get_architecture_status counts only real ADRs and reviews (#116)', () => {
  let dir;
  let server;
  let adrs;
  let reviews;

  before(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'asa-status-'));
    server = new ArchitectureServer();
    await server.setupArchitecture({ projectPath: dir });
    adrs = path.join(dir, '.architecture', 'decisions', 'adrs');
    reviews = path.join(dir, '.architecture', 'reviews');
  });

  after(async () => { if (dir) await rm(dir, { recursive: true, force: true }); });

  it('reports zero of each on a fresh setup, ignoring the setup analysis', async () => {
    const setupReviews = (await readdir(reviews)).filter((f) => f.endsWith('.md'));
    const text = textOf(await server.getArchitectureStatus({ projectPath: dir }));
    assert.match(line(text, 'ADRs Created'), /\*\*ADRs Created\*\*: 0$/);
    assert.match(line(text, 'Reviews Conducted'), /\*\*Reviews Conducted\*\*: 0$/,
      `setup-written files must not count as reviews (found: ${setupReviews.join(', ')})`);
  });

  it('counts ADR-NNN-slug.md only and names the rest separately', async () => {
    await server.createADR({ projectPath: dir, title: 'Use Postgres', context: 'c', decision: 'd', consequences: 'q' });
    await writeFile(path.join(adrs, 'example-pragmatic-caching-layer.md'), '# Example\n');
    await writeFile(path.join(adrs, '0001-legacy-name.md'), '# Legacy\n');
    await writeFile(path.join(adrs, 'notes.txt'), 'not markdown\n');

    const text = textOf(await server.getArchitectureStatus({ projectPath: dir }));
    const adrLine = line(text, 'ADRs Created');
    assert.match(adrLine, /\*\*ADRs Created\*\*: 1 /);
    assert.match(adrLine, /plus 2 other \.md files in decisions\/adrs\//);
    assert.match(adrLine, /Rename an ADR to ADR-NNN-slug\.md to count it/);
  });

  it('numbers past a legacy file even though status does not count it', async () => {
    // 0001-legacy-name.md holds number 1 alongside ADR-001; the next ADR must be 002,
    // and a legacy 0007 must push it to 008. Numbering stays the wider set on purpose.
    await writeFile(path.join(adrs, '0007-old-decision.md'), '# Old\n');
    await server.createADR({ projectPath: dir, title: 'Next one', context: 'c', decision: 'd', consequences: 'q' });
    assert.ok((await readdir(adrs)).includes('ADR-008-next-one.md'));
  });

  it('counts a review someone wrote', async () => {
    await writeFile(path.join(reviews, '1-0-0.md'), '# Architectural Review: Version 1.0.0\n');
    const text = textOf(await server.getArchitectureStatus({ projectPath: dir }));
    assert.match(line(text, 'Reviews Conducted'), /\*\*Reviews Conducted\*\*: 1$/);
  });
});
