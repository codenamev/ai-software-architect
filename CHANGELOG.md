# Changelog

All notable changes to the AI Software Architect framework will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

#### Project detection reads one file per ecosystem, and projects can add their own (#114, ADR-017)
`setup_architecture` now detects languages, frameworks and tests from data files in `mcp/ecosystems/`, one per ecosystem, instead of a chain of checks in `index.js`. A project can add or replace one with `.architecture/ecosystems/<name>.mjs`; setup accepts an `.architecture/` that holds only that directory. These files are JavaScript and setup runs them, so read them before running setup on a repo you don't trust. What changes in the report:
- **Tests** are Yes, No or Unknown, judged by each ecosystem's own rules. Rust unit tests inside source files count, nested test files count, and names like `latest-notes.md` or `specification.md` no longer do. An ecosystem we don't cover says Unknown and gets no testing advice.
- **Rails** is found from `config/application.rb` when the Gemfile doesn't name `rails`.
- **Spring Boot** needs its group ID in `pom.xml`, and **Flask** needs `app.py` to import it. Before, any `pom.xml` or `app.py` was enough.
- **Angular** is found from `@angular/core`, not only the old `angular` package.
- **Package managers** are all listed in a mixed repo, not just the last one found.
- An unreadable `package.json` no longer stops the rest of the analysis.

### Changed

#### `setup_architecture` is tested from the real npm tarball (#103)
`mcp/test/setup-source.test.js` built its "published package" fixture by copying `index.js` and `package.json` by hand, so a helper added to that copy list but missing from `files` would pass every suite and break the published package. The fixture is now the actual `npm pack` output, unpacked the way npx lays it out, and the CLAUDE_PLUGIN_ROOT case also runs `create_adr` against the installed project. It runs in the existing `validate-plugin` job's MCP test step. Test-only, no runtime change.

#### One CLAUDE.md snippet, and it is a pointer (#111)
The section setup appends to a project's `CLAUDE.md` had three sources with three wordings: a hardcoded block in `mcp/index.js`, a different template in the setup-architect skill's customization guide, and `.coding-assistants/claude/CLAUDE.md`, whose body was TODO placeholders. That last file is now the canonical snippet. `setup_architecture` reads it from the framework source, and the skill guide carries a verbatim copy; `mcp/test/claude-md-snippet.test.js` fails if this repo's file, the guide, or the server's built-in fallback drift apart. `.coding-assistants/templates/claude-project-setup.md`, a fourth template with its own command list, now points at the canonical file, and `.coding-assistants/claude/README.md` describes the file as what it is. The snippet also shrinks from about a dozen directive lines to a heading and one sentence pointing at `.architecture/agent_docs/README.md` and `principles.md`, because `CLAUDE.md` loads on every turn and ADR-005 budgets it. The command list stays in `agent_docs/`. A framework source old enough to still carry the placeholder file gets the built-in copy, so a stale plugin tree never appends TODOs; the setup report says when that happened, and a read error other than a missing file is reported rather than swallowed. The setup-architect skill now copies `agent_docs/` (it used to create the directory empty), so the pointer resolves on the skill path too. Projects whose `CLAUDE.md` already mentions "AI Software Architect Framework" are left alone, as before; to pick up the shorter text, delete the old section and append `.coding-assistants/claude/CLAUDE.md` by hand.

#### `get_implementation_guidance` prints the methodology name only (#112)
The tool carried its own one-line description of each methodology (TDD, BDD, DDD, Test-Last, Exploratory), duplicating the comments above `methodology:` in `config.yml`, and the two had already drifted ("red-green-refactor cycle" against "red-green-refactor", two different DDD summaries). The dictionary is gone: the report still prints `**Primary Approach**: <methodology>`, and the descriptions live only in `config.yml`, where the user picks one. Adding a methodology now means editing one file. A custom methodology already got no description, so nothing about it changes.

### Fixed

#### `configure_pragmatic_mode` success text names only real settings and flows (#113)
The message said the Pragmatic Enforcer would take part in "ADR creation (create_adr)" and in specialist reviews, but neither the `create_adr` MCP tool nor the `specialist-review` skill reads `pragmatic_mode`. It also told users to hand-edit "Thresholds" and "Review phases", two keys #157 removed because nothing read them. Next Steps now lists the flows that do read the setting (the `architecture-review`, `create-adr` and `pragmatic-guard` skills) and says the `create_adr` tool doesn't. The "How Pragmatic Mode Works" intro now says the tool only writes the setting, that the enforcer runs in the plugin's skills, and that the 1.5 ratio is the skills' fixed target rather than a config key. The edit list names the three keys that exist (`exemptions`, `triggers`, `behavior.track_deferrals`). New cases in `configure-pragmatic-mode.test.js` check every named key against the seeded config and every named skill against its `SKILL.md`.

#### `setup_architecture` no longer overwrites the project's own `agents/*.md` (#101)
Setup copied `.coding-assistants/` additively but wrote the generated subagents into `agents/<id>.md` with a plain write, so a project that already had, say, its own `agents/security-specialist.md` lost it without a word. `agents/` now follows the same rule: an existing file is never overwritten. The report counts subagents as written, already present and identical, or kept because the project's own file differs (a directory at the path is reported separately, not as a difference), names every member left without a generated subagent, and points at `node tools/cli.js generate-subagents`, which writes them to `.claude/agents/` instead. The MCP README's **Creates** section now names all four places setup writes (`.architecture/`, `.coding-assistants/`, `agents/`, `CLAUDE.md`) and lists `agents/`.

#### Plugin hooks did not start when the install path contains a space
`hooks/hooks.json` left the plugin root outside quotes, so with a home directory like `/Users/Jane Doe` the shell split the path and `node` exited 1. Claude Code treats that as a non-blocking error, so edits went through with the protected-file guard, the ADR context and the ADR validation all off. The three commands now quote the path and use the plain `${CLAUDE_PLUGIN_ROOT}` placeholder instead of the `${CLAUDE_PLUGIN_ROOT:-.}` shell default. If your path has a space, update the plugin to get the hooks back. `tools/test/hooks-manifest.test.js` runs each command from such a path.

### Removed

#### `fs-extra` dependency from the MCP server (#105)
`mcp/index.js` used three functions only fs-extra provides (`pathExists`, `ensureDir`, `readJson`) and otherwise called its `fs` passthroughs. Each has a direct `node:fs` equivalent on the pinned Node >=22 engine: `fs/promises` and `node:fs` for the passthroughs, `mkdir({ recursive: true })` for `ensureDir`, and two small local helpers for `pathExists` and `readJson` that keep fs-extra's contracts (any access error reads as "missing"; a leading UTF-8 BOM is stripped before parsing). The package now has three runtime dependencies instead of four, and four transitive packages (`fs-extra`, `graceful-fs`, `jsonfile`, `universalify`) are gone from the lockfile. Tool behavior is unchanged.

#### `mcp/.npmignore` (#104)
Since `package.json` gained a `files` allowlist (#89), the denylist had no effect on what ships, but it still read like the place to add an exclusion. It is deleted, and `pack-contents.test.js` now fails if it comes back. `npm pack --dry-run` lists the same three files before and after, so tests, coverage and editor files stay out exactly as before. To keep a file out of the package, leave it out of `files`.

### Security

#### MCP output labels repo-controlled YAML and keeps it to one line per value (#110)
`list_architecture_members` and `get_implementation_guidance` copied values from `.architecture/members.yml` and `config.yml` straight into their results. Anyone who can commit to the repository writes those files, so a `perspective:` or `influences:` entry could start its own line as a heading, a `---` fence, or text dressed up as a message to the model. Each value now goes through `projectField`, which turns control characters and line breaks into spaces and cuts anything over 500 characters. The longest shipped field is 280 characters, so canonical content is unchanged. Under its heading, each result now carries a quoted line that names the source file and says to apply the entries as project guidance that doesn't override the user. The trust assumption is written up in `mcp/README.md` ("Project-file trust"), and both tools' Returns sections say what changed. Regression tests are in `mcp/test/project-data-framing.test.js`.

## [1.7.0] - 2026-12-17

### Added

#### `create-adr` checks for an existing decision before drafting (#163, F1)
Step 1 asked "Does this replace an existing ADR?" and relied on the user's memory for the answer, while `find-adrs` sat one skill over and never ran. New step 1.5 in `skills/create-adr/SKILL.md` runs `find-adrs --query` on the decision, using the same CLI lookup and the same read-by-hand fallback when there's no CLI. If a current ADR covers the topic, the skill shows it and asks whether the new ADR supersedes it, refines it, or isn't needed. Superseded results are judged by their successor, a keyword hit only counts once the ADR has been read and settles the same question, and an ADR the user already named is read directly instead of asked about twice. A directory with no ADRs skips the step, and a missing CLI, a missing `node`, or a failed command falls back to reading by hand rather than to "nothing overlaps". `allowed-tools` gains `Bash(node:*)` and `Bash(find:*)`, the two that `find-adrs` already uses. Markdown only, no runtime change.

#### `find_relevant_adrs` MCP tool (#151, #152)
`create_adr` could write ADRs but nothing could read them back. `find_relevant_adrs(projectPath, query?, filePath?, limit?)` returns ranked ADRs as JSON from the new `tools/lib/adr-index.js`: keyword hits weighted by rarity (title 3x, body 1x), plus a boost when one of an ADR's optional `affects:` globs matches `filePath`. A superseded ADR comes back with `current: false` and `supersededBy`, never as the decision in force. The npm tarball ships `index.js` alone, so the index is mirrored into it between `BEGIN/END adr-index` markers; `tools/test/adr-index-mirror.test.js` fails if the copy drifts from the lib.

#### Advisory pre-edit hook names the ADRs governing a file (#154)
A `PreToolUse` hook on `Write|Edit` tells the agent which ADRs cover the file it is about to change, using `affects:` glob matches only (a path is not a question, so keyword hits are left out). It is advisory: it always exits 0, and bad input means silence, never a blocked edit. Superseded ADRs are listed with a pointer to their successor.

#### Two-way ADR supersession (#148, #149, #150)
`Superseded` was a valid status that nothing wrote and nothing checked. `validate-adr` now cross-checks MADR frontmatter: `supersedes: ADR-NNN` requires the target to carry `superseded-by:` back and `status: superseded`, and the reverse. MCP `create_adr` takes an optional `supersedes: "ADR-NNN"` and writes both halves in one call; the target is resolved and rewritten in memory first, so a missing or already-superseded target fails the call with nothing written. The `create-adr` skill, ADR template and workflows doc write the same two-way link.

#### `create_adr` takes an `affects` list (#159)
The pre-edit hook, `find_relevant_adrs` and `find-adrs --file` match a file path against an ADR's `affects:` globs, but `create_adr` had no way to set them, so every ADR it wrote stayed invisible to path matching until someone edited the file by hand. The tool now takes an optional `affects` array of project-relative globs and writes them into the new ADR's frontmatter as a block list (`affects:` then one `  - glob` line each), the form the ADR index reads without splitting brace globs like `src/{api,web}/**` on their commas. A glob YAML would misread, such as `**/*.sql`, is single-quoted. Entries must be non-blank and free of line breaks and quote characters, at most 50; anything else is rejected before a file is written. An empty or absent list writes no `affects:` key. The success message echoes the globs. `setFrontmatterField`, which also writes `supersedes`, now keeps a CRLF frontmatter's line endings instead of converting it to LF. The MCP README, `create-adr` step 6 and the ADR workflow doc describe the parameter.

#### Unresolved assumptions in `architecture-review` (#122, N3)
A review had places for what members disagreed on (Trade-offs) and what one member suspected on thin evidence (Low-confidence findings), but none for what every member took for granted and nobody could check: the expected load, the caller nobody named, the constraint that may no longer hold. Those assumptions stayed inside individual concerns, so when one turned out false there was no list of the findings to revisit. The reviewer dispatch prompt in `skills/architecture-review/SKILL.md` now asks each member for a required "Unresolved assumptions" section (the assumption, the concern it supports, the evidence that would settle it), and new step 6.6 merges them into an **Unresolved assumptions** appendix in `assets/review-template.md`, with a matching appendix F in the installed `.architecture/templates/review-template.md`. Assumptions carry no severity, skip the challenge round, and never enter the prioritized lists; the orchestrator records them and does not settle them. The installed template's appendix F tells each reviewer to list their own assumptions, so reviews written by hand or through Codex or Cursor get the section without the skill. Existing projects: the plugin skill picks up the new section on its next update; a project's own `.architecture/templates/review-template.md` gains appendix F only when templates are refreshed (see "Update Core Files" in `UPGRADE.md`), and until then the old template keeps working without it. Reviews written before the section existed stay valid. Markdown only, no runtime change.

#### `find-adrs` skill and CLI command (Tier-1 parity for `find_relevant_adrs`)
The MCP server gained a read tool for ADRs; plugin users had no matching skill, which breaks ADR-015's rule that every Tier-1 operation reaches every channel. `node tools/cli.js find-adrs --query <q> --file <path> [--json]` runs the same `tools/lib/adr-index.js` ranking as the MCP tool, with the same input rule, missing-directory error, and empty-result note. The new `find-adrs` skill locates the CLI the way `setup-architect` does, reports superseded ADRs with their successors rather than as current, and reads the top matches before answering. `create-adr` and `architecture-status` now point at it for "is there already a decision on this?".

#### Per-finding dispositions (#37)
A review emitted findings with severities and confidences, and whether the maintainer then accepted, rejected, or deferred each one was recorded nowhere, so no review could learn from the last. Every consolidated finding (Areas for Improvement in `assets/review-template.md`, Prioritized Improvements in the installed `.architecture/templates/review-template.md`) and every low-confidence row now carries a `Disposition:` that the review writes as `pending`; the installed template's improvements also name the reviewer who raised each one, so the tally has a source. The maintainer, or the recalibration step that consumes the finding, replaces it with `accepted`, `rejected: <reason>`, or `deferred: <trigger>`, optionally with a `motivated_by: ADR-XXX` reference; the reason on a rejection is mandatory, and a deferral whose trigger can no longer fire is rejected with that reason instead of carried forward. `recalibration_process.md` step 1 does the stamping and tallies dispositions per reviewer in a new Finding Dispositions table of the recalibration plan template, which is the signal for rewriting or retiring a `silent_checklist` or `blocking_criteria` entry in `members.yml`. The orchestrator never fills a disposition in. Reviews written before the line existed stay valid and are not backfilled. Markdown only, no runtime change.

#### Challenge round in `architecture-review` (#36)
`members.yml` promised a `collaborative_phase` in which members "confer to discuss findings", but the orchestrator never ran one: members reviewed in isolation and the skill aggregated solo. The phase now exists as a structured challenge round (new step 5 in `skills/architecture-review/SKILL.md`). After the parallel individual reviews, every critical/high finding is dispatched to the one member best positioned to refute it, never its author, with a forced-choice response: no objection, downgrade with cited evidence, or refute. Survivors keep their severity with a "challenged by X, survived" note; downgrades take the challenger's level; refuted findings leave the prioritized lists and appear only under a new **Challenges** section of `assets/review-template.md`, rebuttal verbatim. The `collaborative_phase` wording in `members.yml` now describes this. Cost is one subagent call per critical/high finding, typically 3-6 per review. Markdown only, no runtime change.

#### Principles as a review gate (#38, C4)
`.architecture/principles.md` was copied into place by `setup-architect` and then read by nothing: no skill and no persona loaded it, so the project's constitution was a file the review never consulted. `architecture-review` now reads it in step 2 and hands the Core Principles section to every member inside the dispatch prompt (step 4). Each member returns a required "Principle conflicts" section naming any finding that violates a recorded principle and labeling any recommendation that would change one as PRINCIPLE CHANGE. Aggregation (new step 6.5) collects these into a **Principle Conflicts** section of `assets/review-template.md` under two rules: a finding tied to a principle is never bucketed below Important, and a proposed principle change never enters the prioritized recommendations, it is routed to `create-adr`. `create-adr` reads the same file and requires the ADR to name the principles it upholds and the ones it conflicts with; an ADR whose point is to change a principle edits `principles.md` in the same change. A missing principles file skips the gate with a note rather than blocking. Markdown only, no runtime change.

- Optional `## Confirmation` section in `.architecture/templates/adr-template.md` (MADR 4.0 parity): how compliance with the decision is verified, by whom, and what drift would look like. Additive; no validator or existing-ADR changes. Refs #38 (C1).

#### `architecture-status` reports framework drift (#59)
The plugin auto-updates skills, agents, hooks and the MCP server; the project's installed `.architecture/` copy is written once at setup and never touched again. Nothing measured the gap. The status skill and the `get_architecture_status` MCP tool now report a `Framework:` line comparing the installed `framework_version` (from `.architecture/config.yml`) with the current plugin/server version, e.g. `installed 1.4.0, current 1.6.0 - 2 releases behind; see CHANGELOG 1.4.0…1.6.0 and UPGRADE.md`. Missing stamp reports `unknown (pre-1.2 install)`. Report only: the upgrade stays an explicit user action, and `UPGRADE.md` now opens with that deterministic check.

#### Behavioral fields for reviewer personas (#35)
`members.yml` members accept three optional fields — `silent_checklist`, `blocking_criteria`, and `signature_tradeoff` — that `tools/lib/subagent-generator.js` renders as `## Silent checklist`, `## Blocking criteria`, and `## Signature trade-off` sections in the generated agent. Checklist and criteria items may be plain strings or `{ text, motivated_by }` objects; the provenance renders inline so a question can be audited (and later retired) rather than accumulating on vibes. Members that set none of the fields generate byte-identical output, so existing `.architecture/members.yml` files keep working. All eight bundled personas now carry the fields: the Security Specialist's worked example landed first, and the other seven were authored in a separate PR so the content could be judged on its own. Each `motivated_by` names the ADR, issue, or log entry that earned the question its place (ADR-002, 003, 005, 006, 008, 009, 013, 014, 015, 016; #30; #41; the deferrals log), so a question with no such source is deliberately marked as one.

#### Per-finding confidence, location dedup, and a low-confidence appendix in `architecture-review` (#66)
Every concern a reviewer subagent returns now carries a `confidence` (0.0-1.0) next to its severity, with the prompt spelling out what the number means (0.9+ is verified in the code, 0.5 or below is inferred). Before the cross-cut analysis, the orchestrator merges concerns from different members that point at the same location and describe the same problem into one finding (highest severity, highest confidence, every raiser listed), and moves anything below 0.7 that only one member raised into a "Low-confidence findings" appendix. Nothing is deleted: each member's verbatim section keeps every concern, and the appendix keeps the rest for the maintainer to promote or dismiss. The executive summary, cross-cutting themes, and prioritized list are built from the filtered set, so a finding eight personas raised counts once, with the count as the signal. Both review templates gain the appendix; the skill's template also gains the confidence field on concerns and a "Raised by" line on consolidated areas.

#### Per-member `model`, `effort` and `color` in `members.yml` (#67)
`tools/lib/subagent-generator.js` renders three optional member fields into the generated agent frontmatter: `model`, `effort` and `color`, Claude Code's own subagent keys. Before this, every generated reviewer inherited the session model and effort with no supported way to give one persona a deeper (or cheaper) pass, since the generator overwrites hand edits. The fields are validated at generation time (`effort` must be one of `low`, `medium`, `high`, `xhigh`, `max`) and render only when set: every shipped persona leaves them unset, so `agents/*.md` are byte-identical and cost stays the user's choice. Documented in the setup-architect customization guide.

#### Protocol-level smoke test for the MCP server (`mcp/test/protocol-smoke.test.js`)
The existing suite reaches `ArchitectureServer` by importing the class, which never resolves `@modelcontextprotocol/sdk` — `mcp/index.js` loads it through dynamic `import()` inside `_initServer()`/`run()`. The SDK, the request handlers, the advertised tool schemas, the stdio transport and the entrypoint therefore had no coverage. The new tests spawn the server over a real stdio transport and assert the handshake, the exact tool set, schema well-formedness, a `tools/call` round-trip, and startup through a symlinked bin. Wired into the `validate-plugin` CI job.

### Changed

#### Plugin eval ceiling raised to $7
With five cases (`adr-context` joined in #155) and a no-plugin baseline arm for each, a full `claude plugin eval` run costs about $5-6. The 1.7.0 release run hit the old `--max-cost-usd 3` ceiling at $3.57 after three cases, so `specialist-dispatch` and `status-drift` never ran. The `plugin-eval` job and the command in `evals/README.md` now use `--max-cost-usd 7`.

#### `architecture-review` keeps reviewers independent (#162, #142 E1)
Agreement between members counts as evidence (step 6), but the orchestrator carried the user's own suspicions into every reviewer through the shared brief and `<target>`, so some of that agreement was priming. Step 4 of `skills/architecture-review/SKILL.md` now passes facts only: a suspected problem the user named is held back, and the review records whether any member raised it unprompted (a new **User-suspected issue** line in the executive summary and `assets/review-template.md`). Every member is dispatched by its named `subagent_type`, never as a fork or a general-purpose agent, and a missing member subagent stops the review with a pointer to `generate-subagents` instead of an improvised stand-in. Markdown only, no runtime change.

#### ADRs use MADR 4.0 frontmatter as their base (#131)
`adr-template.md` opens with `status` / `date` / `decision-makers` frontmatter, and the validator accepts it instead of rejecting it. An ADR needs a status from frontmatter, from `## Status`, or both; when both are present they must agree. `## Status` keeps its case-sensitive check, so existing ADRs validate exactly as before.

#### `.mcp.json` pins the MCP server version (#83, #130)
The plugin's `.mcp.json` now runs `npx -y ai-software-architect@<version>` instead of whatever npm serves as latest, so a plugin release and the server it starts move together. `version-check` fails if the pin drifts from `mcp/package.json` or is dropped.

#### `setup-architect` seeds a project-clean `members.yml` (#147)
Setup used to copy the framework's own roster, whose checklist items cite ADRs and issues (`motivated_by: "ADR-016; ..."`) that do not exist in the user's repo. `node tools/cli.js seed-members <src> <dest>` now strips that provenance line by line, keeping comments and layout, and the skill calls it instead of `cp`.

#### npm tarball contents are an explicit allowlist (#89)
`mcp/package.json` gains `files: ["index.js", "README.md"]`, and `mcp/test/pack-contents.test.js` asserts the exact shipped set, so a stray fixture or tarball cannot reach npm silently. The published contents are unchanged.

#### CI workflows run with a read-only `GITHUB_TOKEN` (#160)
Both workflows declare top-level `permissions: contents: read`. No job writes to the repo, and the `plugin-eval` job runs Claude Code with Bash/Write/Edit in a checkout that persists the token.

#### `config.yml` no longer ships settings nothing reads (#94)
Removed from `.architecture/config.yml` and its template: the `review_process`, `adr`, `members`, `templates` and `output` blocks, plus `pragmatic_mode`'s `apply_to`, `thresholds`, `custom_questions`, and every `behavior` key except `track_deferrals`. No runtime code or skill read these keys by name. `agent_docs/reference.md` and the setup comments no longer describe them. `pragmatic-integration.md` also drops its check on `applies_to`, a key the config never had. `templates/config.yml` is now a verbatim copy of `config.yml`, enforced by a test. **Fallback default change:** a config seeded from the template because `config.yml` is missing now starts with `pragmatic_mode.enabled: true`, as normal setup already did. Existing projects are unchanged and can keep the old keys.

#### CI covers Node 26, the Active LTS line (#138)
Per the [Node.js release schedule](https://github.com/nodejs/Release/blob/main/schedule.json), Node 24 entered maintenance on 2026-10-20 and Node 26 became Active LTS on 2026-10-28, so the `[22, 24]` matrix no longer tested any Active LTS release. `validate-plugin` now runs `[22, 24, 26]`. The `plugin-eval` job moves from Node 24 to 26, superseding the Node 24 pin from #96 below: its comment pins it to the newest line in the `validate-plugin` matrix, so it moves whenever that matrix gains a newer line. `engines.node` stays at `>=22.0.0`: the same schedule supports 22 until 2027-04-30, and raising the floor is a separate call. `codex-tests` keeps its single Node 24 pin because it doesn't test the npm install path. No runtime change for users.

#### CI validates the plugin with the Claude Code CLI (#61)
The `validate-plugin` job checked the plugin with hand-rolled steps (`JSON.parse` on four manifests, a `test -f` loop over skills and agents) that know nothing about what the current Claude Code release accepts. The job now also installs the CLI and runs `claude plugin validate` on `plugin.json`, `marketplace.json` (strict), `skills` (strict) and `agents` (strict), offline and with no credentials, so a spec change in Claude Code goes red on the next push instead of in a user's session. `plugin.json` is validated non-strict on purpose: the root `CLAUDE.md` is repo context for the clone-based install path, and strict mode flags it as plugin context that is never loaded. The CLI is installed unpinned on purpose: the check exists to track the release users are on, so a red run after a CLI release is the signal, not noise, and the step prints `claude --version` so the cause is on the first line of the log. A further step runs `claude --plugin-dir . plugin details ai-software-architect` (the plugin's projected always-on and on-invoke token cost) and appends it to the job summary, one block per Node version in the matrix, so a PR that fattens a skill description is visible at review time; the call runs on its own line so a failure fails the step rather than hiding behind a pipe. No runtime change for users.

#### mcp: zod 3 → 4 (#91)
`mcp/package.json` moves `zod` from `^3.25.67` to `^4.6.7`. No source lines change: the six call sites in `index.js` use only `z.string()`, `z.boolean()`, `.optional()` and `.describe()`, which are identical across majors, and the MCP SDK already routes v4 schemas through `zod/v4-mini`'s `toJSONSchema`. The JSON Schema advertised on `tools/list` is now produced by that emitter instead of the vendored `zod-to-json-schema`: the six input schemas lose `additionalProperties: false` and reorder `type`/`description` keys; properties, `required` and descriptions are unchanged. Unknown arguments are still stripped at validation time, as they were on v3.

#### `claude-smoke` replaced by a plugin eval suite with a no-plugin baseline (#60)

The plugin path had one behavioral test: a single "list every skill" prompt that proved the
plugin loads and nothing else. It is replaced by four `claude plugin eval` cases under `evals/`
(`setup-fixture`, `create-adr`, `specialist-dispatch`, `status-drift`) that exercise the setup
skill, ADR creation, single-specialist dispatch and the status report on scaffolded fixtures.
The runner also executes every case without the plugin and reports the delta, so the suite
measures what the plugin contributes rather than whether it is present. The `plugin-eval` job
keeps the old gating: `workflow_dispatch` only, secret-gated, under a `--max-cost-usd 3`
ceiling with both models pinned. It is a release-checklist step (`AGENTS.md`), not a merge
gate, until it has been stable across two releases. `evals/results/` is gitignored.

#### CI runs on supported Node versions, and `engines` publishes a supported floor (#29)
Every runtime CI pinned was past end-of-life: `validate-plugin` ran Node 20 (EOL 2026-04-30), `codex-tests` ran Node 18 (EOL 2025-04-30) and installed Python 3.9 (EOL 2025-10-31) for a matrix leg that never invokes `python`. `validate-plugin` now runs a `[22, 24]` matrix so the supported range is verified rather than asserted; `codex-tests` runs Node 24; the unused `setup-python` step is gone. `mcp/package.json` `engines.node` is now `>=22.0.0` (README updated to match). Users on Node 18 or 20 will see an `EBADENGINE` warning from npm; the 1.5.3 `tools/` test fix already relied on Node 22+ test-file discovery, so this makes the floor honest rather than narrower.

#### MCP server enforces the `inputSchema` it advertises (#30)
The six tool registrations in `mcp/index.js` moved from the low-level `Server` + `setRequestHandler` API to `McpServer.registerTool` with zod schemas. The advertised JSON Schema is now derived from the same zod shape the SDK validates every `tools/call` against, so the contract a client reads is the one the server enforces and the two can no longer drift. Before this, `required` was decoration: calling `get_architecture_status` without `projectPath` reached `path.join(undefined, ...)` and came back as a Node `ERR_INVALID_ARG_TYPE`. It now comes back as `Invalid arguments for tool get_architecture_status: Required at projectPath`; an `intensity` outside `strict|balanced|lenient` is rejected the same way. Unknown extra arguments are stripped rather than rejected, so callers passing a stray key keep working.

Observable wire changes, for anyone driving the server by hand: schema violations and unknown tool names are still returned as `isError: true` text (the SDK wraps its own `McpError` that way), but the message is now the SDK's `MCP error -32602: ...` rather than `Error: Unknown tool: ...`, and the advertised schemas gain `additionalProperties: false` and a `$schema` key. Tool bodies are unchanged. `zod` becomes a direct dependency (it was already installed transitively by the SDK). Three enforcement tests added to `mcp/test/protocol-smoke.test.js`.

### Security

#### MCP tools are confined to the project they were started in (#97)
Every tool took `projectPath` from the model and used it as given, so one `setup_architecture` call could write `CLAUDE.md` and `agents/*.md` into any directory on disk, including a high one like your home directory, where Claude Code reads that `CLAUDE.md` for every project below it. `projectPath` must now name an existing directory inside an allowed root: the directory the server was started in, plus any roots the MCP client declares. Paths are compared after resolving symlinks, so a link inside the project cannot point out of it, and the home directory and filesystem root are always refused. One check runs before every tool, read-only ones included, and a refusal comes back as an `isError` result that names the allowed roots and writes nothing. **Behaviour change:** a `projectPath` outside the server's start directory used to work and is now refused. A relative path such as `.` still works: it resolves against the start directory and is then checked like any other. The plugin and `claude mcp add` start the server in your project, so the usual setup is unaffected. If your client starts servers elsewhere, set `AI_SOFTWARE_ARCHITECT_ROOTS` in the server's `env` to the directories your projects live in (`:`-separated, `;` on Windows); when set it is the complete list. See "Which directories the tools may use" in `mcp/README.md`.

#### `setup_architecture` no longer copies the whole framework tree into the project (#98, #9)
Setup copied the entire framework tree into `<project>/.architecture-temp`, then moved the whole `.architecture/` into place. From a source checkout that scratch copy took anything gitignored in it (`.env`, `.claude/settings.local.json`, eval output) into the user's project, and a crash or Ctrl-C before cleanup left it there, often in a repo about to be committed. Every install also got the framework's own 17 ADRs, its reviews, research and comparisons, and its 50 KB `deferrals.md`. Setup now copies straight from the framework source with no scratch directory, using the same allowlist as `setup-architect` step 3: `templates/`, `agent_docs/`, `principles.md`, `config.yml`, a `members.yml` seeded with the framework's provenance refs stripped (#147), a fresh `deferrals.md` from the template, and empty `decisions/adrs/`, `reviews/`, `recalibration/` and `comparisons/` directories with a `.gitkeep`. `.coding-assistants/` is copied file by file. Neither copy overwrites a file the project already has, and `.git`, `node_modules`, `.env*`, `.DS_Store` and `settings.local.json` are skipped wherever they sit. `skills/setup-architect/references/installation-procedures.md` step 1 still said `cp -r .architecture/.architecture/.architecture/* .architecture/`; it now matches SKILL.md step 3.

#### MCP tools no longer write through symlinks (#99)
A cloned repo can commit symlinks. If `CLAUDE.md`, `agents/`, `.architecture/decisions/adrs`, `.architecture/config.yml` or another file a tool writes was a link to somewhere outside the project, `setup_architecture`, `create_adr` (the new ADR and the superseded one it rewrites) and `configure_pragmatic_mode` wrote through it. Before each write the server now checks every path component below the project root and refuses if any is a symlink, so the write stays under the project's real path. Setup checks `.architecture/`, `.coding-assistants/`, `agents/` and `CLAUDE.md` before its first write, and `create_adr` checks both of its files before writing either, so a refusal leaves the project as it was. **Behaviour change:** a symlink inside the project at a path these tools write is refused even when it points inside the project. The error names the link; replace it with a regular file or directory.

### Fixed

#### `create_adr` corrupted titles containing `$'`, `$&` or `` $` `` (#100, #120)
The title was passed to `String.prototype.replace` as a replacement string, so JavaScript's `$` patterns in it spliced parts of the template into the heading. The heading is now inserted through a replacer function and kept literal. Thanks @rudra337-lgtm.

#### `get_implementation_guidance` crashed on an empty `config.yml` (#134)
An empty or comment-only `config.yml` parses to `null`, and the tool threw `TypeError` instead of returning its "not configured" message. The parse now defaults to `{}`.

#### `setup-architect` failed on a fresh project and left gaps (#143)
Step 3 copied files into `.architecture/` before creating it, so the first `cp` failed in any project without the directory. Directories now come first. Setup also seeds `.architecture/deferrals.md` (which `config.yml` points at but nothing created) and drops a `.gitkeep` into empty directories so they survive the first commit. The skill's scope note now admits it also writes `CLAUDE.md` and `.coding-assistants/`.

#### Dependency advisories in `mcp/` (#137, #160)
Lockfile-only refreshes, all transitive through `@modelcontextprotocol/sdk` and inside its declared ranges: body-parser (high, DoS), hono / @hono/node-server, fast-uri, ip-address and qs (#137), and cross-spawn 7.0.6 → 7.1.2 (critical, Windows-only, in SDK client code the server never imports; #160). `npm audit` in `mcp/` and `tools/` reports 0 vulnerabilities. The npm package does not ship a lockfile, so a fresh `npx` install already resolves these from the ranges.

#### `affects:` written as a YAML block list was silently dropped
The ADR index read frontmatter lists only in flow form (`affects: [db/**]`). The block form most YAML writers produce (`affects:` followed by `  - db/**` lines) parsed as an empty value, so the pre-edit hook and `find_relevant_adrs` / `find-adrs` never matched those ADRs by path, with no error. `tools/lib/adr-index.js` (and its mirror in `mcp/index.js`) now reads block lists for `affects`, `supersedes` and `superseded-by`, keeps each block item whole, matches `{a,b}` alternation in globs (so `src/{api,web}/**` works), and drops trailing ` # comments` from values, so `affects:  # note` still opens a block list and an uncommented template line keeps its globs clean. A comma inside a flow-form item still splits it; use the block form for brace globs. The field was also documented nowhere a writer would see it: the ADR template now carries a commented `affects:` line, `create-adr` step 6 and the ADR workflow doc say when and how to fill it in, and the MCP README documents it under `create_adr`, which now takes the globs as a parameter (#159). Existing ADRs need no change.

#### `protect-files` hook blocked `setup-architect` in the target repo
Setup steps 4 and 5 customize `.architecture/members.yml` and `principles.md`, and the PreToolUse hook rejects writes to exactly those files unless `CLAUDE_ALLOW_PROTECTED` is set. A Claude Code session can't set that variable for itself, so a native plugin install refused its own setup. Setup now opens a window by touching `.architecture/.setup-in-progress` before step 4 and removes it in step 7. The hook lets a protected write through only while that sentinel sits in the same `.architecture/` directory as the target and is under an hour old, so a setup that dies midway can't leave protection off. `CLAUDE_ALLOW_PROTECTED=1` still works for one-off edits after setup.

#### `generate-subagents` only worked from the framework's own `tools/` directory
The command read `../.architecture/members.yml` and wrote `../agents` relative to the cwd, so it ran correctly only as `npm run generate-subagents` inside this repo. The documented `node tools/cli.js generate-subagents` from a repo root looked one directory too high, and in a project that installed the plugin the customized roster never became subagents. It now walks up from the cwd to the nearest directory holding `.architecture/members.yml` (or takes `--root <dir>`, which must hold one), and prints the paths it reads and writes. A repo with `.claude-plugin/plugin.json` keeps writing `agents/`; any other project gets `.claude/agents/`, where Claude Code loads project subagents. With no roster found, it says so and names the three ways out.

#### `create_adr` left `date: YYYY-MM-DD` in the ADR's frontmatter (#140)
Since the ADR template adopted MADR 4.0 frontmatter, where `status` is canonical, `create_adr` filled the Status section with `Proposed` and the real date but never touched the frontmatter. Every ADR it wrote carried the literal `date: YYYY-MM-DD` in its metadata. `create_adr` always records a new decision as Proposed. So when a customized template's frontmatter defaults to a different status (say `draft`), that value contradicted the `Proposed` section and failed `validate-adr`. The tool now writes `status: proposed` and today's date into the frontmatter when those keys exist. Frontmatter takes MADR's lowercase form, the Status section keeps `Proposed`, and the validator treats the two as matching. `decision-makers` and any other keys stay as prompts for the author. CRLF templates are handled and keep their line endings. A template without frontmatter renders exactly as before. A customized template with frontmatter but no `# ADR-XXX: [Title]` line now gets the H1 below the frontmatter, not above it, so the frontmatter stays on the first line. Step 6 of the `create-adr` skill, the hand-written path, now gives the same frontmatter instruction: for a new ADR, `status: proposed` and today's date; `decision-makers` is the author's to fill, since the tool leaves it as a prompt; and the `## Status` section is optional when frontmatter carries the status, but must agree with it when kept. Fix by Minerva Sky.

#### `list_architecture_members` and `get_architecture_status` threw on a sparse `members.yml`
An empty or comment-only `members.yml` parses to null, and both tools read `.members` off it. `list_architecture_members` also called `.join` on `specialties` and `domains` without checking for them, though `tools/lib/subagent-generator.js` treats every member field but `id` as optional. Each of these returned `Error: Cannot read properties of …` in place of the roster, as did a non-list `members:` value or a bare `-` entry. Both tools now read the roster the way the generator does: anything but a list counts as no members, and entries that aren't maps are skipped. A member's title, Specialties, Domains or Perspective is left out when that field is absent, and its name falls back to its `id`. A fully specified roster renders the same as before. Malformed YAML still reports a parse error.

#### "Implement X as the architects" was never configured on a fresh install (#95)
`get_implementation_guidance` reads the `implementation:` block of `.architecture/config.yml`, but only `.architecture/templates/config.yml` ever carried one, and every install path seeds the canonical `config.yml`. So the tool always answered "Implementation guidance not configured". The canonical file now carries the template's block verbatim (TDD, three influences, optional sections commented out). **Existing installs are untouched: to opt in, paste the `implementation:` block from `.architecture/templates/config.yml` into your `.architecture/config.yml`.** The clone-based procedure in `setup-architect/references/installation-procedures.md` no longer overwrites the copied `config.yml` with the template (Step 4 now only seeds from the template when the file is missing). `setup-fidelity` tests run setup and then the tool, and assert the two copies of the block stay identical.

#### `setup_architecture` copied the npx cache into the project and locked itself out (#85)
The tool took the framework tree to be the server's parent directory. In a repo checkout that is the framework root; when the server runs from the published package, which is how the plugin's `.mcp.json` starts it (`npx -y ai-software-architect`), the parent is the npx cache's `node_modules/`, so setup copied every sibling package (97 packages, 28 MB on 1.6.0) into `<project>/.architecture-temp`, created an empty `.architecture/` skeleton, failed on a module import, and then refused every retry with "already set up". ADR-016 Decision 1 ordered the parent-directory shortcut replaced with source discovery and a fail-loud policy; the other items of that ADR landed, this one had not. The server now resolves the framework source before it writes a byte: `CLAUDE_PLUGIN_ROOT`, then the checkout it runs from, then the installed plugin under `~/.claude/plugins` (the same sentinel as `tools/lib/setup-source-discovery.js`; both plugin walks now descend into `cache/<marketplace>/<plugin>/<version>/`, where the first directory carrying the plugin's name is the marketplace level, and skip versions Claude Code has marked `.orphaned_at` after an update). A candidate with the sentinel must also load `tools/lib/subagent-generator.js` and `tools/lib/roster-seeding.js` at that point, so a pre-1.6.0 tree without the roster module, or an older plugin whose generator still imports `yaml` at module load, is skipped in favour of the next candidate instead of failing after `.architecture/` has been moved into place; `generateAll` takes the caller's YAML parser so the current generator loads from a plugin install that has no `tools/node_modules`. No source, or only incomplete ones, returns an error naming the trees and the two install options and leaves the project directory untouched. The setup report carries a `Framework source:` line, an `.architecture/` with no `members.yml` (the skeleton a 1.6.0 failure left behind) is reported as such with the recovery step instead of as "already set up", and `mcp/README.md` and the root README say where the tree comes from in Quick Start, the npm-global config examples and Troubleshooting. Six protocol-level tests spawn the server from a tarball-shaped directory and cover the refusal, the `CLAUDE_PLUGIN_ROOT` path, the plugin path without `node_modules`, two incomplete trees, an orphaned sibling version, and the skeleton message.

#### subagent-generator wrote `tools:` unquoted, so a members.yml entry could inject frontmatter keys (#84)
`tools` was the one frontmatter field written raw. `description`, `model` and `color` already go through the quoting helper, but a `members.yml` tools entry written as a YAML double-quoted scalar can carry `\n`, and `"Read\npermissionMode: bypassPermissions"` rendered as two frontmatter lines, the second of which Claude Code honors (`permissionMode`, `model`, `hooks`, any subagent key). Whoever edits `members.yml` can also hand-write an agent file, so this is defense in depth rather than an escalation; the point is that the injected line lands in a generated `agents/*.md` reviewers are told not to touch, and ships to every plugin user. The generator now rejects a tools entry that is not a string or contains a line break (failing at generation, like the `effort` and `id` checks), and the joined value is quoted when it contains `:`, `#`, `"` or `\`. The eight shipped agents are byte-identical: their tool names are plain and stay unquoted. Four regression tests in `tools/test/subagent-generator.test.js`.

#### `.architecture/templates/config.yml` was stamped 1.2.0
The template copied by `installation-procedures.md` has carried `framework_version: "1.2.0"` since 1.3.0 because it was not in `FRAMEWORK_VERSION_SOURCES`. It is now stamped with the current version and checked by `version-check`.

#### `setup_architecture` stranded `.architecture-temp` in the user's project on a mid-setup failure
The framework is copied into `<project>/.architecture-temp` as a scratch clone (step 2) and removed at step 9. Any failure in between (a throw from `customizeMembers`, the `pragmatic_mode` fail-closed check, an unwritable `agents/` dir, ...) skipped the removal and left the full scratch copy in the target project. Setup no longer makes a scratch copy at all (see the #98 entry under Security), so there is nothing to strand; the failure-path test in `mcp/test/setup-fidelity.test.js` still checks that none is left.

#### `setup_architecture` no longer ships two ADR templates, and `create_adr` renders the real one (#25)
Setup used to write a hardcoded `templates/adr.md` / `templates/review.md` pair alongside the canonical `adr-template.md` / `review-template.md` copied from the framework — two ADR templates with different status vocabularies and sections, and no signal which was real. Those hardcoded bodies are gone; the canonical files are the only templates installed (ADR-016 single source of truth). `create_adr` used to emit a third hand-rolled shape (`Status/Context/Decision/Consequences/Date`) that neither template matched and that `validate-adr` rejected; it now renders the installed `adr-template.md`, filling Status (`Proposed` + date), Context, Decision and Consequences and leaving the remaining sections as prompts. Its filename now follows the contract this README, the `create-adr` skill and the validator already documented (`ADR-XXX-slug.md` instead of `0001-slug.md`); numbering counts both styles, so existing projects continue their sequence. Setup also installs the canonical `.coding-assistants/` tree (Cursor rules, Codex instructions, Claude guidance) instead of three empty directories, and the copy filter now excludes only the framework's own top-level `README.md`/`USAGE-*`/`INSTALL.md` — nested READMEs that the installed docs link to are no longer dropped. Existing installs are untouched: setup never runs on an existing `.architecture/`, and files named `templates/adr.md` stay where they are.

#### MCP server exited silently when launched through its packaged `bin`
The entrypoint guard added in 1.6.0 compared `process.argv[1]` against `__filename` as literal strings. Node resolves `import.meta.url` through symlinks but leaves `process.argv[1]` as the path it was handed, and npm installs the `mcp` bin as a symlink (`node_modules/.bin/mcp` → `../ai-software-architect/index.js`). The two never matched, so the guard did not fire: the process exited 0 with nothing on stderr and the transport was never started — a server that looks dead to its client, with no diagnostic anywhere. The comparison is now made between real paths.

Scope, precisely: this affected every POSIX launch through the bin in 1.6.0, which is how `.mcp.json` starts the server (`npx -y ai-software-architect`) and how the `npm install -g` + `"command": "mcp"` configurations in `README.md` start it. Windows was unaffected — npm writes `cmd`/`ps1` shims there that hand Node the real path. Launching `node mcp/index.js` by path was also unaffected, which is why it went unnoticed. No released version shipped the bug: npm `latest` is 1.3.0, which calls `server.run()` unconditionally. This is a fix to unreleased code, not a user-facing regression.

#### `configure_pragmatic_mode` erased every comment in `config.yml` ([#26](https://github.com/codenamev/ai-software-architect/issues/26))
The tool loaded `config.yml` with `yaml.parse()`, set two keys, and wrote it back with `yaml.stringify()`. That round-trip keeps values and drops everything else: the canonical `config.yml` carries over a hundred comment lines explaining intensity levels, exemptions, triggers and thresholds, and the tool's own success message tells users to hand-edit the file to customize them. The first configure call left bare keys with no documentation. The tool now edits the file as a YAML document (`yaml.parseDocument` + `setIn`), so only `pragmatic_mode.enabled` / `pragmatic_mode.intensity` change and every other line, comments included, is written back as it was: the canonical `config.yml` round-trips with zero unrelated changes. The template-seeding path (no `config.yml` yet) keeps every template comment too, with one cosmetic limit: the serializer re-indents a comment block that dangles at the end of a nested map, which affects 7 lines of the 394-line template and no semantics. A `config.yml` that fails to parse is now left untouched with an error instead of being overwritten. Regression tests in `mcp/test/configure-pragmatic-mode.test.js`.

#### `protect-files` hook matched paths by raw suffix, with no normalization
`isProtected` compared the incoming `file_path` against `.architecture/<name>` with a bare `endsWith`. Any path that spells the same file differently slipped through: `.architecture/./config.yml`, `.architecture/decisions/../config.yml`, `.architecture//members.yml`, or a forward-slash path on a Windows host (where the expected suffix is built with `\`). The same check also fired on files that are *not* protected — a directory named `foo.architecture/` containing a `members.yml`. Paths are now run through `path.normalize`, split on either separator, and matched on their last two segments (`.architecture` + a protected name). The hook is a guardrail against accidental edits, not a sandbox: matching stays exact-case, so a case-variant path on a case-insensitive filesystem is still not caught, and `CLAUDE_ALLOW_PROTECTED=1` remains the intended override.

#### README and plugin troubleshooting still said Node ≥18 (#92)
#44 raised `engines.node` to `>=22.0.0` and updated `mcp/README.md`, but the install-method comparison table in `README.md` and three lines of `USAGE-WITH-CLAUDE-PLUGIN.md` (the Prerequisites bullet and two troubleshooting steps) kept saying 18, so a reader on Node 18 or 20 (both past end-of-life) was told they were fine and then met npm's `EBADENGINE` warning on install. All four now say 22. The floor itself is unchanged.

#### `plugin-eval` job pinned to Node 24 (#96)
The manual eval job's `setup-node` step referenced `matrix.node-version` in a job that declares no matrix, so the expression was empty, setup-node installed nothing, and the real-CLI eval ran on whatever Node the `ubuntu-latest` image shipped that week. It is now pinned to 24, the newest line in the `validate-plugin` matrix, so before/after eval comparisons run on one known runtime. CI only; no runtime change for users.

### Removed

#### `@types/node` devDependency in `mcp/` (#57)
`mcp/package.json` carried `@types/node` as its only devDependency. Nothing consumed it: the package is one ESM file plus `node --test`, with no `.ts`, no `tsconfig.json`, no `// @ts-check`, and no type-check step in any script or workflow. What it did produce was a Dependabot PR on nearly every cycle (DefinitelyTyped republishes it roughly weekly). Editors still get Node IntelliSense through automatic type acquisition, which never needed the package.json entry. Removed from `package.json` and `package-lock.json`; shipped code and the protocol smoke suite are unaffected.

## [1.6.0] - 2026-06-16

### Removed (BREAKING)

#### Three Tier-2 MCP tools removed ([ADR-015](.architecture/decisions/adrs/ADR-015-mcp-skills-parity-reconciliation.md))
`start_architecture_review`, `specialist_review`, and `pragmatic_enforcer` are removed from the MCP server (~520 lines of `mcp/index.js`). These tools only ever emitted blank templates/frameworks for manual completion — an MCP server has no agent loop and cannot dispatch the host subagents that make a real review (ADR-013); they shared a name with the Skills that *do* run real reviews, which misled users. **Orchestrated reviews and pragmatic enforcement are now plugin/Skills-only** (`architecture-review`, `specialist-review`, and the `pragmatic-enforcer` subagent). The MCP server retains its deterministic Tier-1 tools (`setup_architecture`, `create_adr`, `list_architecture_members`, `get_architecture_status`, `configure_pragmatic_mode`, `get_implementation_guidance`). The same template structures remain available as static files in `.architecture/templates/`. The two removed allow-list entries were dropped from `.claude/settings.json`.

**Migration:** use the `architecture-review` / `specialist-review` skills (Claude Code plugin) for reviews. MCP-only clients can read `.architecture/templates/review-template.md` directly for the template.

### Changed

- **Two-tier capability model ([ADR-015](.architecture/decisions/adrs/ADR-015-mcp-skills-parity-reconciliation.md)).** Operations are classified Tier 1 (deterministic; all channels) or Tier 2 (LLM-orchestrated; plugin/Skills only). [ADR-011](.architecture/decisions/adrs/ADR-011-claude-marketplace-plugin-implementation.md)'s "identical core features across all channels" and "95%+ code sharing" claims are corrected by append-only amendment.

### Fixed

#### Framework version unified across all channels (ADR-011 single-version commitment)
ADR-011 committed to "a single version number shared across all channels," but the framework version had drifted four ways: plugin/marketplace `1.5.4`, MCP server (`mcp/package.json` + `mcp/index.js`) `1.3.0`, and `config.yml` / `CLAUDE.md` / `AGENTS.md` `1.2.0`. A user could not answer "what version am I running." All framework/MCP version strings are unified (now `1.6.0`).

- Left intentionally independent (distinct version concepts, not channels): `tools/package.json` (internal `architecture-tools` package), `config.yml` `architecture_version` (the target project's architecture version), and AGENTS.md "Documentation Version" (doc-structure version per ADR-006).

#### Setup fidelity ([ADR-016](.architecture/decisions/adrs/ADR-016-setup-fidelity-canonical-sources.md))
`setup_architecture` produced a divergent install. It now derives outputs from canonical sources instead of hardcoded logic:
- **Team:** preserves the copied canonical `members.yml` (all 8 architects with correct ids) instead of overwriting it with a hardcoded 4-member list that used `security_architect` and dropped `domain_expert`, `implementation_strategist`, `ai_engineer`, and `pragmatic_enforcer`. Fails closed if the copy is partial.
- **Subagents:** generates `agents/*.md` from the seeded roster, so the team is actually dispatchable (a fresh install previously had members but no subagents).
- **Principles:** writes the technology section to the canonical `.architecture/principles.md` and no longer creates the mislocated `.architecture/decisions/principles.md` (fixing a broken generated link).
- **Stack detection:** multi-valued frameworks (Rails is no longer masked by Express; Rails detected from Gemfile content).
- **Skill parity:** `setup-architect` SKILL.md now references the canonical 8-member roster (was listing 7).
- The `ArchitectureServer` class is now importable; added a roster-seeding lib + an end-to-end setup-fidelity test.

### Added

- **`version-check` governance command + recurrence guard.** `node tools/cli.js version-check` (and `npm run version-check`) verifies one framework version across all eight channel/doc sources and exits non-zero on drift. Backed by `tools/lib/version-consistency.js` and `tools/test/version-consistency.test.js`, whose repository test fails CI on any future drift — the per-file enforcement the ADR-011 release pipeline was meant to provide.
- **ADRs:** [ADR-015](.architecture/decisions/adrs/ADR-015-mcp-skills-parity-reconciliation.md) (MCP/Skills two-tier reconciliation, Accepted) and [ADR-016](.architecture/decisions/adrs/ADR-016-setup-fidelity-canonical-sources.md) (setup must derive team/stack from canonical sources, Proposed), plus the supporting architecture review and structural examination under `.architecture/reviews/`.

## [1.5.4] - 2026-05-04

### Fixed

#### Link Rot Cleanup (driven by validate-plugin CI)
The first live `validate-plugin` CI run surfaced 63 broken internal markdown links accumulated across ADRs, reviews, comparisons, and meta-docs. All 63 are now fixed:

- **Wrong-depth paths in ADRs.** ADR-001 used `../../../../README.md` (4 ups from `decisions/adrs/`); corrected to `../../../README.md` (3 ups). Standalone `INSTALL.md` reference removed (file was never created — see 1.5.1 cleanup notes).
- **Filename typos in ADR cross-references.** ADR-007 and ADR-008 referenced `ADR-006-progressive-disclosure-documentation.md`; the actual file is `ADR-006-progressive-disclosure-pattern.md`. ADR-003's filename was inverted in `reviews/claude-marketplace-plugin.md` (`adoption-agents-md-standard` → `agents-md-standard-adoption`).
- **Repo-root paths used as relative.** Many docs used `.architecture/foo` from inside `.architecture/...` (resolves to `.architecture/.architecture/foo`). Corrected to proper relative paths in ADR-010, ADR-011, `example-pragmatic-caching-layer.md`, `instruction-counting-methodology.md`, `recalibration_process.md`, `progressive-disclosure-categorization.md`.
- **`./../X` pattern in ADR-011.** Nine link targets used `./../X` (resolves to `decisions/X` not `<root>/X`). Corrected to `../../X` for cross-directory references and `./X` for sibling ADRs.
- **Stale `.claude/skills/` paths from 1.4.0 rename.** ADR-008 and `comparisons/claude-skills-enhancement-initiative-summary.md` referenced `.claude/skills/` for `ARCHITECTURE.md` and `_patterns.md`; updated to `skills/` with explanatory note about the relocation.
- **Quoted markdown link snippets in prose.** Three documents contained `[TROUBLESHOOTING.md](TROUBLESHOOTING.md)` as example text the validator couldn't distinguish from real markdown. Reframed as plain prose describing the link without the literal `[X](Y)` pattern.

### Changed

- **Link validator skips `.architecture/templates/`.** Templates contain placeholder links (`link-to-adr`, `link-to-review`) by design and structural paths intended for the install location, not the source repo. Validating against the source repo's filesystem was a category error. The skip is documented inline in `tools/cli.js`.

### Notes

After this cleanup, `node cli.js validate` reports **237 valid links, 0 broken**. The full validate-plugin CI job (tests + ADR validation + subagent drift + find-source + link validation + plugin layout) now passes end-to-end alongside `claude-smoke`.

## [1.5.3] - 2026-05-04

### Fixed

#### CI Repairs from First Live `claude-smoke` Run
- **`tools/` `npm test` works on bash CI runners.** The script was `node --test test/**/*.test.js` — that glob is expanded by zsh on macOS but passed literally on bash, breaking CI. Switched to `node --test` (Node 22+ auto-discovers `*.test.js` files in cwd recursively), making the script shell-agnostic.
- **`claude-smoke` job no longer asserts on disable-model-invocation skills.** The smoke test prompted Claude to "list every skill loaded from this plugin" and asserted all seven appeared. This was wrong: `setup-architect`, `create-adr`, and `pragmatic-guard` are marked `disable-model-invocation: true` in 1.5.0 — Claude deliberately excludes them from "list loaded skills" output (they're user-invoked only). SKILL.md presence for all seven is already verified by `validate-plugin`'s required-layout check; the smoke now asserts only on the four auto-invocable skills, with an inline comment explaining the partition.

### Notes

The first live `claude-smoke` run successfully loaded the plugin and surfaced the four auto-invocable skills, validating ADR-013's orchestrator pattern and ADR-014's plugin source discovery end-to-end. Both failures in the first run were CI infrastructure bugs surfaced **by** the live test, not framework regressions.

## [1.5.2] - 2026-05-03

### Fixed

#### Plugin-Aware Setup Source Discovery (ADR-014 Change A)
- **`setup-architect` now works correctly on plugin installs.** The skill previously instructed users to clone the framework into `.architecture/.architecture/` even when the plugin was already installed and the templates were on disk under `~/.claude/plugins/`. The skill now performs deterministic source discovery via the new `find-source` CLI subcommand, falling back through three sources in order: `${CLAUDE_PLUGIN_ROOT}` env var → `~/.claude/plugins/` recursive search → `.architecture/.architecture/` legacy clone path.

### Added

- **`node tools/cli.js find-source`** — discovers and prints the framework source location. Returns the resolved path on stdout (exit 0) or a dual-option error message (exit 1) directing the user to either `/plugin marketplace add codenamev/ai-software-architect` or the legacy `git clone` path. Supports `--json` for structured output.
- **`tools/lib/setup-source-discovery.js`** — deterministic discovery logic, 12 unit tests covering env var, plugin candidates (in order), legacy clone fallback, and absent-source error path.
- **CI verifies discovery resolves correctly** — the `validate-plugin` job runs `find-source` with `CLAUDE_PLUGIN_ROOT` set to the workspace and asserts it returns the workspace path.

### Notes

ADR-014 scopes three changes; only Change A ships in 1.5.2. Change B (`--dry-run` preview) is conditional and will be evaluated based on Change A's smoke-test outcomes. Change C (partial-install recovery) is deferred until triggered by real user reports. See [ADR-014 § Pragmatic Enforcer Analysis](.architecture/decisions/adrs/ADR-014-plugin-aware-setup-dry-run-recovery.md#pragmatic-enforcer-analysis) for the per-change scoring.

## [1.5.1] - 2026-05-03

### Changed

#### Setup-Process DevX Pass (no behavior change)
A targeted pass through the setup user-journey based on a fresh DevX audit. No behavior changes — purely doc and template clarity. Targets the post-1.4.0 plugin-install path, where the previous docs still described the legacy clone-based flow.

- **`setup-architect/SKILL.md`** gained a "What happens when you run this" walkthrough at the top, a "Setup successful when..." checklist users can verify against, and a "Recovery" section for partial installs. The verify-prerequisites step now describes plugin source-discovery alongside the legacy clone path; error messages surface both install options.
- **`installation-procedures.md`** marks the `.architecture/.architecture/` clone-based flow as the **traditional path** and adds an upfront note about the canonical plugin path.
- **`member-template.yml`** leads with a single minimum-viable example showing all seven required fields filled, before the stack-specific examples. Adds explicit pointer to the PreToolUse hook so users know how to actually save edits.
- **`initial-analysis-template.md`** annotates each section as either *required for minimum viable analysis* or *optional on first pass*, so first-time users aren't overwhelmed by a 400-line template.
- **`USAGE-WITH-CLAUDE-PLUGIN.md`** gains a "First 5 minutes after setup" quick-start with four concrete steps that exercise the full plugin (list-members, read analysis, create-adr, specialist-review).

### Fixed

- **Reconciled dynamic-specialist-creation references** across `USAGE-WITH-CLAUDE.md`, `README.md`, and `USAGE-WITH-CLAUDE-PLUGIN.md`. ADR-013 removed auto-creation; the docs now describe the post-1.5.0 reality (edit `members.yml` + override the PreToolUse hook + regenerate).
- **Dead `INSTALL.md` link** in `USAGE.md` retired (the file never existed); replaced with a pointer to README.md's Installation section.
- **Stale `USAGE-WITH-CLAUDE-SKILLS.md` references** in `USAGE.md` and `README.md` redirected to `USAGE-WITH-CLAUDE-PLUGIN.md`, the actual canonical install doc.
- **Confusing "33% / 60%" feature percentages** in `USAGE-WITH-CLAUDE-PLUGIN.md`'s comparison table replaced with prose noting the Skills install path was retired in 1.4.0.

### Notes

The DevX audit also identified a P2 candidate — a `setup-architect --dry-run` mode and resume-from-checkpoint — which is real behavior change and queued for ADR-014. The P0+P1 work shipped in 1.5.1 is corrective + narrative only; no risk of behavior regression.

## [1.5.0] - 2026-05-03

### Added

#### ADR Validation Drives the Plugin Surface (ADR-012 follow-on)
- **PreToolUse hook protects framework source-of-truth files.** `.architecture/{members.yml, principles.md, config.yml}` now reject Write/Edit operations with a tailored explanation pointing at the correct workflow (regenerator, ADR, pragmatic-guard skill). Override with `CLAUDE_ALLOW_PROTECTED=1` for intentional one-off edits. Logic in `tools/lib/protected-files.js` (TDD, 11 tests).
- **`disable-model-invocation: true`** added to side-effect skills (`create-adr`, `setup-architect`, `pragmatic-guard`). These workflows now require explicit user invocation; the model will not auto-fire on inferred intent.

### Changed

#### Skill Orchestrator Pattern (ADR-013)
- **`architecture-review` and `specialist-review` now delegate to subagents.** Both skills became orchestrators that dispatch `Agent({subagent_type: ...})` calls to the `agents/*.md` files generated in 1.4.0, instead of adopting personas inline. Reviews run in forked subagent contexts, preserving main-thread tokens and eliminating mid-review persona drift. See [ADR-013](.architecture/decisions/adrs/ADR-013-skill-orchestrator-subagent-delegation.md).
- **`setup-architect` `allowed-tools` scoped.** Was unscoped `Bash`; now `Bash(git:*,npm:*,node:*,mkdir:*,cp:*,ls:*,test:*)` — matches what the skill actually runs.
- **`create-adr` drops `Bash(grep:*)`** in favor of the `Grep`/`Glob` tools, per the project's own convention.

### Removed

- **Dynamic specialist creation in `specialist-review` is no longer auto-applied.** The previous behavior wrote new members to `members.yml` on the fly; the new PreToolUse hook makes that an explicit two-step (override the hook, edit `members.yml`, regenerate subagents). Trade-off: one-step convenience for stable, drift-free framework source files. See ADR-013 § Pragmatic Analysis.

## [1.4.0] - 2026-05-03

### Changed

#### Plugin Distribution Hardening (ADR-012)
- **Skills relocated to plugin root**: `.claude/skills/` → `skills/`. Claude Code plugins load skills from `skills/` at the plugin root, so installations via `/plugin marketplace add` now correctly receive all seven skills (previously only the MCP server was delivered).
- **Plugin marketplace install is the canonical Claude Code distribution.** The README's installation methods drop from four to three (Plugin / MCP / Traditional); the comparison tables and decision tree are updated accordingly.
- **Plugin/marketplace metadata corrected**: `homepage` and `repository` URLs in `plugin.json` and `marketplace.json` now point to `codenamev/ai-software-architect` (previously misconfigured to `anthropics/`).

### Removed

- **Legacy "Claude Skills" cp-based install path retired.** The pre-plugin `git clone … && cp -r .../skills ~/.claude/skills/` recipe was a strict subset of plugin installation (skills only, no MCP server, settings, hooks, or subagents). `USAGE-WITH-CLAUDE-SKILLS.md` is now a redirect pointing at `USAGE-WITH-CLAUDE-PLUGIN.md`.

### Migration

If you previously installed via the cp recipe, install the plugin instead:

```bash
/plugin marketplace add codenamev/ai-software-architect
/plugin install ai-software-architect@ai-software-architect
```

Optionally clean up the manually-copied directories under `~/.claude/skills/`. No changes are required for users who installed via the plugin or MCP server.

## [1.3.0] - 2025-12-12

### Added

#### Externalizing Senior Engineering Thinking (ADR-010)
- **Implementation Strategist**: New architecture team member focused on HOW and WHEN (blast radius analysis, reversibility design, team readiness assessment, change sequencing)
- **Change Impact Awareness Principle**: New Principle #8 systematically captures blast radius, reversibility, timing, social cost, and false confidence detection
- **Senior Thinking Checklist**: Enhanced review template with framing questions that externalize the "silent checklist" senior engineers use
- **Implementation Strategy Section**: Enhanced ADR template with systematic impact analysis (blast radius, reversibility, sequencing & timing, social cost, confidence assessment)
- **Strategic Framework Positioning**: Framework now explicitly creates the "missing corpus" of senior architectural thinking identified by industry thought leaders

#### Framework Capabilities
- **Knowledge Capture**: Systematically documents invisible architectural reasoning that typically stays undocumented
- **Progressive Disclosure Compliance**: All enhancements maintain instruction capacity constraints (ADR-005, ADR-006, ADR-008)
- **Auto-Discovery**: Implementation Strategist automatically available in Skills, MCP server, and all integration points via dynamic member loading

### Changed
- **Architecture Team**: Expanded from 7 to 8 core members with Implementation Strategist
- **Architectural Principles**: Enhanced from 7 to 8 principles with Change Impact Awareness
- **Review Process**: Review template now includes Senior Thinking Checklist for comprehensive impact framing
- **ADR Process**: ADR template now requires Implementation Strategy analysis before implementation
- **Directory Structure**: Added `agent_docs/` to standard structure (progressive disclosure pattern)

### Documentation
- **ADR-010**: Externalizing Senior Engineering Thinking - Documents strategic value and positions framework as solving industry gap
- **Referenced Work**: Obie Fernandez - "What happens when the coding becomes the least interesting part of the work" (2025)
- **README**: Updated to reflect Implementation Strategist, senior thinking capture, and agent_docs/ directory

### Technical Details

**New Team Member:**
```yaml
implementation_strategist:
  specialties:
    - change sequencing
    - blast radius analysis
    - reversibility design
    - team readiness assessment
  perspective: "Evaluates HOW and WHEN changes should be implemented"
```

**Enhanced Templates:**
- Review template: +100 lines (Senior Thinking Checklist)
- ADR template: +119 lines (Implementation Strategy section)
- Principles: +38 lines (Principle #8)

**Statistics:**
- 5 files modified, 486 lines added
- 1 new ADR created (ADR-010)
- Framework positioned as strategic knowledge capture system

## [1.2.0] - 2025-01-20

### Added

#### Agents.md Standard Adoption (ADR-003)
- **Cross-Platform AI Assistant Support**: Added `AGENTS.md` as universal entry point for all AI assistants (Claude, Cursor, Copilot, Jules, etc.)
- **Template System**: Created `.architecture/templates/AGENTS.md` for project-specific generation during setup
- **Multi-Assistant Architecture**: Framework now works seamlessly across 20,000+ projects using the Agents.md standard
- **Complementary Documentation**: `AGENTS.md` provides cross-platform instructions while `CLAUDE.md` adds Claude Code-specific enhancements

#### Implementation Command with Configuration (ADR-004)
- **Configuration-Driven Implementation**: Specify methodology, influences, and practices once in `.architecture/config.yml`
- **Simple Command Pattern**: Use "Implement X as the architects" instead of 40+ word prompts (90% reduction)
- **Methodology Support**: TDD, BDD, DDD, Test-Last, Exploratory development approaches
- **Coding Influences**: Configure thought leaders (Kent Beck, Sandi Metz, Martin Fowler, Gary Bernhardt, Jeremy Evans, Vladimir Dementyev)
- **Language-Specific Practices**: Per-language style guides, idioms, and framework conventions
- **Security-First**: Security practices always applied, exempt from YAGNI challenges
- **Quality Standards**: Configurable definition of done, refactoring guidelines, testing approach

#### Cross-Integration Implementation Support
- **MCP Server**: Added `get_implementation_guidance` tool for programmatic access to implementation configuration
- **Claude Code**: Full implementation command recognition with methodology application
- **Codex**: Setup instructions with implementation guidance and examples
- **Cursor**: README documentation with configuration and usage patterns
- **Claude Skills**: Updated `setup-architect` skill to include implementation commands

#### Pragmatic Guard Mode Enhancements
- **MCP Tool**: Added `pragmatic_enforcer` tool to MCP server for programmatic YAGNI analysis
- **Automated Complexity Assessment**: Scores necessity (0-10) and complexity (0-10) with ratio analysis
- **Simpler Alternatives**: Always proposes concrete simpler approaches
- **Deferral Recommendations**: Tracks what can be implemented later with trigger conditions

### Changed

- **Framework Version**: Bumped from 1.1.0 to 1.2.0
- **MCP Server Version**: Bumped from 1.1.0 to 1.2.0
- **Documentation Structure**: Clarified relationship between AGENTS.md (cross-platform) and CLAUDE.md (Claude-specific)
- **Config Template**: Expanded `.architecture/templates/config.yml` with implementation section (+175 lines)
- **Setup Process**: Framework setup now generates project-specific AGENTS.md from template

### Documentation

- **ADR-003**: Agents.md Standard Adoption - Full decision record with alternatives analysis
- **ADR-004**: Implementation Command with Configuration - Comprehensive decision record with pragmatic assessment
- **Architecture Reviews**:
  - `feature-agents-md-adoption.md` - Multi-perspective review of Agents.md adoption
  - `feature-implementation-command-configuration.md` - 7-member collaborative review
- **AGENTS.md**: 518 lines documenting framework for all AI assistants
- **Implementation Examples**: Ruby TDD, JavaScript BDD, Python Test-Last configurations

### Fixed

- **Update Command Clarity**: Added full GitHub URL to update instructions to avoid ambiguity
- **Cross-Platform Consistency**: Ensured all integration methods have equivalent implementation feature documentation

### Technical Details

**Implementation Configuration Structure:**
```yaml
implementation:
  enabled: true
  methodology: "TDD"  # or BDD, DDD, Test-Last, Exploratory
  influences:
    - "Kent Beck - TDD by Example"
    - "Sandi Metz - POODR, 99 Bottles"
    - "Martin Fowler - Refactoring"
  languages:
    ruby:
      style_guide: "Rubocop"
      idioms: "Blocks over loops, meaningful names"
  quality:
    definition_of_done:
      - "Tests passing"
      - "Code refactored"
```

**MCP Server New Tools:**
- `get_implementation_guidance(projectPath, featureDescription?)` - Returns formatted implementation guidance
- `pragmatic_enforcer(recommendation, context, mode?)` - Analyzes recommendations for YAGNI compliance

**Statistics:**
- 8 files modified, 2,886 lines added
- 2 new ADRs created
- 2 comprehensive architecture reviews conducted
- 5 integration methods fully documented

## [1.1.0] - 2025-11-17

### Added

- Claude Skills conversion for all architecture operations
- Pragmatic Guard Mode configuration and behavior
- Initial MCP server implementation with core tools
- Cross-assistant configuration directories

### Changed

- Converted to Skills-based architecture for Claude Code
- Enhanced members.yml with Pragmatic Enforcer role
- Improved setup process with project-specific customization

## [1.0.0] - 2025-11-15

### Added

- Initial framework release
- Architecture Decision Records (ADRs) system
- Architecture reviews with multi-perspective analysis
- Architecture recalibration process
- Members system with specialized roles
- Principles-based architectural guidance
- Template system for ADRs and reviews
- Claude Code integration

### Documentation

- CLAUDE.md for Claude Code usage
- USAGE-WITH-CLAUDE.md comprehensive guide
- Installation and setup instructions
- Example ADRs and reviews

---

## Release Links

- [1.2.0](https://github.com/codenamev/ai-software-architect/releases/tag/v1.2.0) - 2025-01-20
- [1.1.0](https://github.com/codenamev/ai-software-architect/releases/tag/v1.1.0) - 2025-11-17
- [1.0.0](https://github.com/codenamev/ai-software-architect/releases/tag/v1.0.0) - 2025-11-15

## Contributing

See [AGENTS.md](AGENTS.md#contributing-to-the-framework) for guidelines on contributing to the framework.
