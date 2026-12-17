import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderAdrFromTemplate, setFrontmatterField } from '../index.js';

const TEMPLATE = `# ADR-XXX: [Title]

## Status

[Status]

## Context

[Context]

## Decision

[Decision]

## Consequences

[Consequences]
`;

test('preserves replacement tokens in ADR titles', () => {
  const title = "Use $' literal";
  const rendered = renderAdrFromTemplate(TEMPLATE, {
    number: 1,
    title,
    context: 'Context',
    decision: 'Decision',
    consequences: 'Consequences',
    date: '2026-10-15',
  });

  assert.ok(rendered.includes(`# ADR-001: ${title}`));
  assert.equal(rendered.match(/# ADR-001:/g)?.length, 1);
});

// #140: the shipped template opens with MADR frontmatter; create_adr must fill
// its status and date, not leave the YYYY-MM-DD placeholder.
const SHIPPED = readFileSync(new URL('../../.architecture/templates/adr-template.md', import.meta.url), 'utf8');
const FIELDS = { number: 7, title: 'T', context: 'C', decision: 'D', consequences: 'Q', date: '2026-12-17' };

test('fills frontmatter status and date from the shipped template', () => {
  const out = renderAdrFromTemplate(SHIPPED, FIELDS);
  assert.ok(out.startsWith('---\nstatus: proposed\ndate: 2026-12-17\n'), JSON.stringify(out.slice(0, 60)));
  assert.doesNotMatch(out, /YYYY-MM-DD/);
  assert.match(out, /^decision-makers: \[list everyone/m, 'decision-makers stays a prompt for the author');
});

test('overrides a customized frontmatter status so it agrees with the Proposed section', () => {
  const custom = `---\nstatus: draft\ndate: YYYY-MM-DD\n---\n\n${TEMPLATE}`;
  const out = renderAdrFromTemplate(custom, FIELDS);
  assert.ok(out.startsWith('---\nstatus: proposed\ndate: 2026-12-17\n---\n\n# ADR-007: T\n'), JSON.stringify(out.slice(0, 80)));
});

test('keeps frontmatter on line 1 when the H1 has to be prepended', () => {
  const noH1 = `---\r\nstatus: proposed\r\ndate: YYYY-MM-DD\r\n---\r\n\r\n## Status\r\n\r\n[x]\r\n`;
  const out = renderAdrFromTemplate(noH1, FIELDS);
  assert.ok(out.startsWith('---\r\nstatus: proposed\r\ndate: 2026-12-17\r\n---\r\n\r\n# ADR-007: T\r\n'), JSON.stringify(out.slice(0, 80)));
});

test('leaves a template without frontmatter without frontmatter', () => {
  const out = renderAdrFromTemplate(TEMPLATE, FIELDS);
  assert.ok(out.startsWith('# ADR-007: T\n'));
});

// #159: create_adr writes `affects` through setFrontmatterField as a block list.
test('setFrontmatterField writes an array as a block list, replacing old items', () => {
  const doc = '---\r\nstatus: proposed\r\naffects:\r\n  - old/**\r\n# affects: [x]\r\n---\r\n\r\n# ADR-001: T\r\n';
  const out = setFrontmatterField(doc, 'affects', ['src/{a,b}/**', '*.md', 'docs/a: b']);
  assert.equal(out, "---\r\nstatus: proposed\r\naffects:\r\n  - src/{a,b}/**\r\n  - '*.md'\r\n  - 'docs/a: b'\r\n# affects: [x]\r\n---\r\n\r\n# ADR-001: T\r\n");
});

test('setFrontmatterField appends a block list after the template comments', () => {
  const out = setFrontmatterField(renderAdrFromTemplate(SHIPPED, FIELDS), 'affects', ['src/payments/**']);
  assert.match(out, /^# affects: .*\naffects:\n  - src\/payments\/\*\*\n---\n/m);
});
