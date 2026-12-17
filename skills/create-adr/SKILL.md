---
name: create-adr
description: Creates a NEW Architectural Decision Record (ADR) documenting a specific architectural decision. Use when the user requests "Create ADR for [topic]", "Document decision about [topic]", "Write ADR for [choice]", or when documenting technology choices, patterns, or architectural approaches. Do NOT use for reviews (use architecture-review or specialist-review), finding existing ADRs on a topic (use find-adrs), ADR counts (use architecture-status), or general documentation.
allowed-tools: Read,Write,Edit,Glob,Grep,Bash(ls:*),Bash(node:*),Bash(find:*)
disable-model-invocation: true
---

# Create Architectural Decision Record (ADR)

Creates structured ADRs following the framework's template.

## Process

### 1. Gather Context
Ask if needed:
- What decision is being made?
- What problem does it solve?
- What alternatives were considered?
- What are the trade-offs?
- Does this replace an existing ADR? If so, which one (`ADR-NNN`)?

Then read `.architecture/principles.md` if it exists. The decision is written against it in step 6.

### 1.5 Check for an Existing Decision
Skip this step if `.architecture/decisions/adrs/` holds no `ADR-*.md` files (a fresh install, or only a `.gitkeep`).

Otherwise, search the existing ADRs for the decision from step 1 before drafting anything. The lookup is the same one the `find-adrs` skill uses:

```bash
TOOLS_CLI=""
if [ -n "${CLAUDE_PLUGIN_ROOT:-}" ] && [ -f "$CLAUDE_PLUGIN_ROOT/tools/cli.js" ]; then
  TOOLS_CLI="$CLAUDE_PLUGIN_ROOT/tools/cli.js"
else
  TOOLS_CLI=$(find ~/.claude/plugins -type f -name cli.js -path '*ai-software-architect/tools/*' 2>/dev/null | head -1)
fi
if [ -n "$TOOLS_CLI" ]; then
  node "$TOOLS_CLI" find-adrs --project . --query "<the decision, in a few words>" --json
else
  echo "NO_CLI"
fi
```

**Read by hand instead** if the block prints `NO_CLI`, `node` is missing, or the command fails for any reason (a manual install without the plugin has no CLI). List `.architecture/decisions/adrs/`, read the titles and statuses, and judge the overlap yourself. A failed search never means "nothing overlaps".

Treat the results as leads, not verdicts:
- Read the top results before deciding that one covers this decision. Sharing keywords or a topic isn't enough. It has to settle the same question.
- For a result with `current: false`, read the ADR(s) named in its `supersededBy` and judge against them. A superseded ADR is never the decision in force.
- If the user named the ADR being replaced in step 1, read that ADR directly even if the search missed it, and don't ask about it again.

Only when an ADR settles the same question, show the user `ADR-NNN: <title>` and its status, and ask which of these applies:
- **Supersedes**: the new ADR replaces it. Record `supersedes: ADR-NNN` (steps 6 and 7).
- **Refines**: the old decision stands and the new ADR narrows or extends it. Cite the old ADR under References; don't mark it superseded.
- **Already decided**: no new ADR is needed. Stop and point the user to the existing one.

If nothing settles the same question, continue to step 2 without comment.

### 2. Generate ADR Number
```bash
# Find highest ADR number
ls .architecture/decisions/adrs/ | grep -E "^ADR-[0-9]+" | sed 's/ADR-//' | sed 's/-.*//' | sort -n | tail -1
```
New ADR = next sequential number (e.g., if highest is 003, create 004)

### 3. Validate and Sanitize Input
**Security**: Sanitize user input to prevent path traversal and injection:
- Remove or replace: `..`, `/`, `\`, null bytes, control characters
- Convert to lowercase kebab-case: spaces → hyphens, remove special chars
- Limit length: max 80 characters for filename portion
- Validate result: ensure filename contains only [a-z0-9-]

### 4. Create Filename
Format: `ADR-XXX-kebab-case-title.md`

Examples:
- `ADR-001-use-react-for-frontend.md`
- `ADR-002-choose-postgresql-database.md`

**Valid input**: "Use React for Frontend" → `use-react-for-frontend`
**Invalid blocked**: "../etc/passwd" → sanitized or rejected

### 5. Check Configuration
- Read `.architecture/config.yml` to check if pragmatic_mode is enabled
- If enabled and applies to ADR creation, include Pragmatic Enforcer analysis

### 6. Write ADR
Use the template from `.architecture/templates/adr-template.md`:

**Frontmatter** (when the template opens with `---`): for a new ADR, set `status: proposed` and `date:` to today (YYYY-MM-DD); never leave the placeholder. Fill `decision-makers` yourself: the `create_adr` MCP tool sets `status` and `date` but leaves `decision-makers` as a prompt. Frontmatter `status` is canonical and lowercase. The `## Status` section is optional when frontmatter carries the status; if you keep it, it must say the same thing (`Proposed`).

**Core sections**:
- Status (the section is optional when frontmatter carries it), Context, Decision Drivers, Decision, Consequences
- Implementation, Alternatives Considered, Validation, References

**Principles check** (when `.architecture/principles.md` exists): name each recorded principle the decision upholds under Decision Drivers, and each one it conflicts with under Consequences → Negative. A decision that conflicts with a principle is still recordable; an unacknowledged conflict is not. If the point of the decision is to change or retire a principle, say so in the first sentence of Context and edit `.architecture/principles.md` in the same change, citing the ADR number next to the edited principle. The two files move together or not at all.

**If pragmatic_mode is enabled**: Add Pragmatic Enforcer Analysis section:
- Necessity Assessment (0-10): Current need, future need, cost of waiting, evidence
- Complexity Assessment (0-10): Added complexity, maintenance, learning curve, dependencies
- Alternative Analysis: Review if simpler alternatives adequately considered
- Simpler Alternative Proposal: Concrete proposal for simpler approach
- Recommendation: Approve / Approve with simplifications / Defer / Recommend against
- Pragmatic Score: Necessity, Complexity, Ratio (target <1.5)
- Overall Assessment: Appropriate engineering vs over-engineering

**If deferrals enabled**: Track deferred decisions in `.architecture/deferrals.md`

**If the decision governs specific files**: uncomment the template's `affects:` line and list globs for those paths, either inline (`affects: [src/payments/**, config/billing.yml]`) or as a block list (`affects:` then one `  - src/payments/**` per line). Use the block form for brace globs like `src/{api,web}/**`; the inline form splits on the comma. When someone edits a matching file, the plugin's pre-edit hook lists this ADR in the agent's context, and `find-adrs --file <path>` returns it. Without `affects:`, only keyword search finds the ADR. Skip the field for decisions not tied to particular paths. The MCP `create_adr` tool takes the globs as its `affects` parameter and writes the block list for you.

**If this ADR supersedes another**: confirm the old file exists in `.architecture/decisions/adrs/` before writing anything. If it doesn't, stop and ask; don't create a dangling link. Add `supersedes: ADR-NNN` to the new ADR's frontmatter.

### 7. Save ADR
Write to: `.architecture/decisions/adrs/ADR-XXX-title.md`

**If this ADR supersedes another**, edit the old ADR in the same change:
- frontmatter `status: superseded`
- frontmatter `superseded-by: ADR-XXX` (the new number)
- if the old ADR keeps a `## Status` section, change it to `Superseded` and link the new ADR so it matches the frontmatter

Leave the rest of the old ADR alone. It's the record of what was decided then. `validate-adr` checks that both sides of the link agree, so a half-written pair fails validation.

### 8. Report to User
```
Created ADR-XXX: [Title]

Location: .architecture/decisions/adrs/ADR-XXX-title.md
Status: [Status]
Supersedes: [ADR-NNN, now marked superseded | none]

Key Points:
- Decision: [Summary]
- Main benefit: [Key benefit]
- Main trade-off: [Key trade-off]

Next Steps:
- [Immediate action 1]
- [Immediate action 2]
```

## When to Create ADRs
**Do create for**:
- Technology choices (frameworks, databases, languages)
- Architectural patterns (microservices, event-driven, etc.)
- Infrastructure decisions (cloud provider, deployment)
- Security approaches (authentication, encryption)

**Don't create for**:
- Implementation details (function names, variable names)
- Temporary decisions
- Minor decisions with limited impact

## Status Lifecycle
- **Proposed**: Documented but not approved
- **Accepted**: Approved and should be implemented
- **Deprecated**: No longer best practice
- **Superseded**: Replaced by a newer ADR. Set by the new ADR's `supersedes:` field (step 7), never by hand alone

## Related Skills

**Before Creating ADR**:
- "Which ADRs cover [topic]?" - Browse related decisions first (step 1.5 runs the same search whenever ADRs exist)
- "What's our architecture status?" - Check existing ADRs to avoid duplication
- "List architecture members" - See who should review the decision

**After Creating ADR**:
- "Ask [specialist] to review [the ADR]" - Get focused expert review
- "Start architecture review for [version]" - Include in comprehensive review

**Workflow Examples**:
1. Create ADR → Ask Security Specialist to review → Revise ADR
2. Architecture review → Create ADRs for key decisions → Status check

## Notes
- Focus on "why" more than "what"
- Be honest about trade-offs
- Keep it concise but complete
- ADRs can be updated as new information emerges
