# AI Software Architect MCP Server

Model Context Protocol (MCP) server providing the AI Software Architect framework as programmatic tools for Claude Code, Cursor, and other MCP-compatible AI assistants.

## Overview

The MCP server exposes the framework's core capabilities as callable tools, enabling:
- **Programmatic Access**: Use tools in automated workflows and scripts
- **Precise Control**: Call specific tools with exact parameters
- **Integration**: Connect with other MCP tools and services
- **Multi-Assistant Support**: Works with Claude Code, Cursor, and MCP-compatible assistants

For comparison with other integration methods, see the [main README](../README.md#integration-method-comparison).

## When to Choose MCP Server

**Choose MCP Server if you:**
- Need programmatic access to framework tools (automation, scripts, CI/CD)
- Want precise control with explicit tool parameters
- Use Claude Code or Cursor (MCP-compatible)
- Want advanced project analysis and automatic initial assessment
- Need to integrate with other MCP tools and services
- Prefer structured tool calls over natural language

**Choose Claude Skills if you:**
- Use Claude Code exclusively
- Want the simplest setup (no dependencies)
- Prefer automatic skill invocation
- Need all advanced features (pragmatic mode, dynamic members)
- Value portability across projects

**Choose Traditional Method if you:**
- Use multiple AI assistants (Copilot, Codex, etc.)
- Want maximum flexibility and customization
- Need full feature support (recalibration, pragmatic mode)
- Prefer natural language commands
- Want easiest setup (just clone repository)

See [Feature Comparison Table](../README.md#integration-method-comparison) for detailed breakdown.

## Installation

### Option 1: Using Claude Code

First install the package:
```bash
npm install -g ai-software-architect
```

Then add it to Claude Code:
```bash
claude mcp add ai-software-architect mcp
```

### Option 2: Install via npm

```bash
npm install -g ai-software-architect
```

### Option 3: Install from source

```bash
git clone https://github.com/codenamev/ai-software-architect.git
cd ai-software-architect/mcp
npm install
```

## Configuration

### Claude Code Configuration

Register it with `claude mcp add ai-software-architect -- mcp`, or add this to `~/.claude.json` (user scope) or your project's `.mcp.json`:

**For npm global install:**
```json
{
  "mcpServers": {
    "ai-software-architect": {
      "command": "mcp",
      "args": [],
      "env": {}
    }
  }
}
```

The npm package carries the server alone, not the framework tree, so
`setup_architecture` installs from the Claude Code plugin if it is present. If
you are not using the plugin, point the server at a clone of the repository and
setup works from that:

```json
{
  "mcpServers": {
    "ai-software-architect": {
      "command": "mcp",
      "args": [],
      "env": { "CLAUDE_PLUGIN_ROOT": "/path/to/ai-software-architect" }
    }
  }
}
```

The other five tools read the project's own `.architecture/` once setup has created it and need no framework tree.

**For source install:**
```json
{
  "mcpServers": {
    "ai-software-architect": {
      "command": "node",
      "args": ["/path/to/ai-software-architect/mcp/index.js"],
      "env": {}
    }
  }
}
```

### Which directories the tools may use

Every tool takes a `projectPath`, and the model chooses it, so the server only
accepts a path to an existing directory inside one of its allowed roots,
compared by real path so a symlink cannot step outside. A relative path such
as `.` is resolved against the directory the server was started in, then held
to the same rule:

- the directory the server was started in (Claude Code and the plugin start it
  in your project), plus
- any directories your client declares as MCP roots.

Your home directory and the filesystem root are never accepted as a project.
A path outside the allowed roots fails with an error naming them, and nothing
is read or written.

To use projects elsewhere (for example a client that starts servers in `/` or
in your home directory), set `AI_SOFTWARE_ARCHITECT_ROOTS` in the server's
`env` to the directories your projects live in, separated by `:` (`;` on
Windows). When set, it is the complete list: the start directory and client
roots no longer count.

```json
{
  "mcpServers": {
    "ai-software-architect": {
      "command": "mcp",
      "args": [],
      "env": { "AI_SOFTWARE_ARCHITECT_ROOTS": "/Users/me/projects:/Users/me/work" }
    }
  }
}
```

The tools also never write through a symlink inside the project: if
`CLAUDE.md`, `agents/`, `.architecture/` or any file or directory they would
write (an ADR, `config.yml`, `principles.md`) is a symlink, the call fails and
names it. Replace the link with a regular file or directory to continue.

### Cursor Configuration

Add this to your Cursor settings (`settings.json`):

**For npm global install** (add `"env": { "CLAUDE_PLUGIN_ROOT": "/path/to/ai-software-architect" }`
pointing at a clone so `setup_architecture` has a framework tree to install
from; Cursor has no Claude Code plugin to fall back on):
```json
{
  "mcp.servers": {
    "ai-software-architect": {
      "command": "mcp",
      "args": [],
      "env": { "CLAUDE_PLUGIN_ROOT": "/path/to/ai-software-architect" }
    }
  }
}
```

**For source install:**
```json
{
  "mcp.servers": {
    "ai-software-architect": {
      "command": "node",
      "args": ["/path/to/ai-software-architect/mcp/index.js"]
    }
  }
}
```

## Quick Start

### For Claude Code Users (Easiest)

1. **Install with Claude Code**:
   ```bash
   npm install -g ai-software-architect
   claude mcp add ai-software-architect mcp
   ```

2. **Test the installation**:
   Open Claude Code and try:
   ```
   Use the setup_architecture tool to set up the AI Software Architect framework in my current project.
   ```
   `setup_architecture` copies the framework from a clone named by
   `CLAUDE_PLUGIN_ROOT` in the server's `env` if set, otherwise from the
   installed Claude Code plugin (see Configuration; on the CLI route that is
   `claude mcp add -e CLAUDE_PLUGIN_ROOT=/path/to/ai-software-architect ai-software-architect -- mcp`).
   With neither, it returns those two options and writes nothing. The other
   five tools read the project's `.architecture/` and need no framework tree.

3. **Start using the framework**:
   - Create ADRs: "Use create_adr to document our database choice"
   - List your team: "Use list_architecture_members"
   - Check status: "Use get_architecture_status"

   > **Note**: Orchestrated architecture reviews and pragmatic enforcement are
   > **not** MCP tools. Run them via the plugin/Skills instead (the
   > `architecture-review` and `specialist-review` skills and the
   > `pragmatic-enforcer` subagent). See [Two-Tier Capability Model](#two-tier-capability-model).

### For Other AI Assistants

1. **Install the MCP server**:
   ```bash
   npm install -g ai-software-architect
   ```

2. **Configure your AI assistant** (see configuration sections above)

3. **Test and use** (same as steps 2-3 above)

## Two-Tier Capability Model

The framework splits capabilities into two tiers (see [ADR-015](../.architecture/decisions/adrs/ADR-015-mcp-skills-parity-reconciliation.md)):

- **Tier 1 — Deterministic operations**: File and config operations with
  predictable output. Available on **all channels, including this MCP server**:
  `setup_architecture`, `create_adr`, `list_architecture_members`,
  `get_architecture_status`, `configure_pragmatic_mode`,
  `get_implementation_guidance`. (`setup_architecture` needs a framework tree
  to copy from: the installed plugin or a `CLAUDE_PLUGIN_ROOT` clone, see
  [Configuration](#configuration).)
- **Tier 2 — LLM-orchestrated analysis**: Multi-perspective reviews and
  pragmatic enforcement that require an LLM to reason and generate content.
  These are **plugin/Skills only** and are **not** exposed as MCP tools. Use the
  `architecture-review` and `specialist-review` skills and the
  `pragmatic-enforcer` subagent.

## Available Tools (7 Tier-1 Tools)

The MCP server provides 7 deterministic Tier-1 tools corresponding to the framework's core operations:

### `setup_architecture`
**Standard Command Equivalent**: "Setup ai-software-architect"

Sets up the AI Software Architect framework in your project with full customization and analysis.

**What it does:**
1. **Project Analysis** - Detects languages, frameworks, and architectural patterns
2. **Framework Installation** - Creates complete `.architecture/` structure
3. **Customization** - Tailors team members, principles, and templates to your stack
4. **Integration Setup** - Configures CLAUDE.md for AI assistant collaboration
5. **Initial Analysis** - Conducts multi-perspective architectural analysis
6. **Documentation** - Installs the canonical templates and customized principles

**Parameters:**
- `projectPath` (string, required): Path to your project root directory (see [Which directories the tools may use](#which-directories-the-tools-may-use))

**Where the framework comes from:** the server installs from a framework tree it locates before writing anything, in this order: `CLAUDE_PLUGIN_ROOT` if set, the checkout the server itself runs from, then the installed plugin under `~/.claude/plugins` (versions Claude Code has marked orphaned after an update are skipped). A candidate must carry `.architecture/templates/adr-template.md` and its `tools/lib/subagent-generator.js` and `tools/lib/roster-seeding.js` must load; one that fails is skipped in favour of the next, and the tool reports which ones were incomplete only when no complete tree exists. When the server runs from the npm package (the plugin's `.mcp.json`, `npx -y ai-software-architect`) the package has no framework tree of its own, so the installed plugin is the source. If no tree is found, or none is complete, the tool returns an error with install instructions and leaves the project untouched. The report starts with a `Framework source:` line naming the tree that was used.

**Creates** files in four places in the project, and nowhere else: `.architecture/`, `.coding-assistants/`, `agents/` and `CLAUDE.md`. Everything is copied or generated straight from the framework tree, never overwriting a file the project already has; no scratch copy is made in the project:
- `.architecture/` with `templates/` (the canonical `adr-template.md`, `review-template.md`, `config.yml`, …), `agent_docs/`, `principles.md`, `config.yml`, a `members.yml` seeded from the framework's roster, a fresh `deferrals.md` from the template, and empty `decisions/adrs/`, `reviews/`, `recalibration/` and `comparisons/` directories. The framework's own ADRs, reviews and deferrals log are not copied
- `.coding-assistants/` with the canonical assistant configurations (Cursor `.mdc` rules, Codex setup instructions, Claude guidance)
- `agents/<id>.md`, one subagent per seeded member. A file already at that path is left as it is: if it differs from the generated version, the generated one is not written, and the report names it and says how to get it (`node tools/cli.js generate-subagents` writes all of them to `.claude/agents/` instead). The report counts subagents as written, already present and identical, or kept
- `CLAUDE.md` integration (created or enhanced)
- `.architecture/reviews/initial-system-analysis.md` - Comprehensive initial assessment

**MCP-Specific Features:**
- Advanced project analysis (language/framework detection)
- Automatic member customization based on tech stack
- Initial architectural analysis from all team members

### `create_adr`
**Standard Command Equivalent**: "Create ADR for [decision topic]"

Creates a new Architectural Decision Record with automatic numbering.

**Parameters:**
- `title` (string, required): Title of the ADR
- `context` (string, required): Context and background for the decision
- `decision` (string, required): The architectural decision being made
- `consequences` (string, required): Consequences of this decision
- `supersedes` (string, optional): ID of an existing ADR this one replaces, e.g. `ADR-007`. The new ADR gets `supersedes: ADR-007` in its frontmatter, and in the same call the old ADR gets `status: superseded`, `superseded-by: ADR-XXX`, and a matching Status section. If the target doesn't exist or is already superseded, the call fails and nothing is written.
- `affects` (string[], optional): Project-relative globs for the files this decision governs, e.g. `["src/payments/**", "config/billing.yml"]`. They are written to the new ADR's frontmatter as an `affects:` block list (one `  - glob` line each, single-quoted when YAML needs it, as for `**/*.sql`), so `find_relevant_adrs` and the plugin's pre-edit hook match the ADR by file path. Brace globs like `src/{api,web}/**` work. Entries must be non-blank and may not contain line breaks or quote characters; at most 50. An empty list writes nothing.
- `projectPath` (string, required): Path to your project root directory (see [Which directories the tools may use](#which-directories-the-tools-may-use))

**Creates:**
- `.architecture/decisions/adrs/ADR-XXX-title.md` with sequential numbering. The next number is one past the highest number used by any file in the folder, legacy `0001-slug.md` names included, so a number is never reused
- An ADR rendered from `.architecture/templates/adr-template.md` (the installed copy, so your customizations apply): Status is set to `Proposed` with the date, and your context, decision, and consequences become the opening paragraph of their sections. Every other `[bracketed]` prompt in the template stays — including the sub-lists inside Decision and Consequences (Positive/Negative/Neutral) and whole sections like Decision Drivers and Alternatives Considered — for you to complete or delete. The tool gives you a scaffold that passes `validate-adr`, not a finished record.

**Example:**
```javascript
{
  title: "Use PostgreSQL for primary database",
  context: "Need reliable ACID-compliant relational database with JSONB support",
  decision: "Adopt PostgreSQL 15+ as primary database",
  consequences: "Better data integrity, requires PostgreSQL expertise on team",
  projectPath: "/path/to/project"
}
```

> **Reviews are Tier 2, not MCP tools.** Orchestrated architecture reviews and
> specialist reviews require LLM reasoning and are available only via the
> plugin/Skills (`architecture-review` and `specialist-review`). See
> [Two-Tier Capability Model](#two-tier-capability-model).

### `list_architecture_members`
**Standard Command Equivalent**: "List architecture members"

Lists all architecture team members with their specialties and domains.

**Parameters:**
- `projectPath` (string, required): Path to your project root directory (see [Which directories the tools may use](#which-directories-the-tools-may-use))

**Returns:**
- Formatted list of team members from `.architecture/members.yml`
- Each member's name, title, specialties, domains, and perspective. Only `id` is required: a line whose field is absent is left out, and a member with no `name` is listed by its `id`
- "No team members configured" when `members.yml` is empty, has no `members:` key, or its `members:` value isn't a list
- A line under the heading, quoted with `>`, that names `members.yml` as the source (see [Project-file trust](#project-file-trust)). Each field is rendered on one line and capped at 500 characters; a list such as `specialties` is joined first, then capped

### `get_architecture_status`
**Standard Command Equivalent**: "What's our architecture status?"

Gets current state of architecture documentation with counts and metrics.

**Parameters:**
- `projectPath` (string, required): Path to your project root directory (see [Which directories the tools may use](#which-directories-the-tools-may-use))

**Returns:**
- ADR count: files in `.architecture/decisions/adrs/` named `ADR-NNN-slug.md`, the same names `validate-adr` accepts and `find_relevant_adrs` searches. Any other `.md` there (examples such as `example-*.md`, legacy `0001-slug.md`) is reported as a separate number, not counted. Rename a file to `ADR-NNN-slug.md` to have it counted. `create_adr` still skips any number those files use, so after a legacy `0007-slug.md` the next ADR is `ADR-008` even if the count shows fewer ADRs
- Review count (from `.architecture/reviews/`, excluding the `initial-system-analysis.md` that setup writes)
- Team member count (from `.architecture/members.yml`)
- Framework setup status
- Available actions summary

### `find_relevant_adrs`
**Standard Command Equivalent**: "Which ADRs cover this?"

Finds the ADRs that govern a question or a file, so an agent reads recorded decisions before changing code. Plain matching, no embeddings: keywords against ADR titles and bodies (rarer terms weigh more), plus optional `affects:` globs in ADR frontmatter against a file path.

**Parameters:**
- `projectPath` (string, required): Path to your project root directory (see [Which directories the tools may use](#which-directories-the-tools-may-use))
- `query` (string, optional): Question or topic
- `filePath` (string, optional): Project-relative path of a file you are about to change
- `limit` (integer 1-20, optional): Maximum ADRs to return (default 5)

At least one of `query` or `filePath` is required.

**Returns:** JSON with `searched` (ADR count) and `adrs`, each with `id`, `title`, `status`, `file`, `current`, `matched` reasons, and `score`. A superseded ADR comes back with `current: false` and `supersededBy`, never as the decision in force. Relation fields are omitted when absent rather than returned as null. An empty result carries a `note`.

### `configure_pragmatic_mode`
**Standard Command Equivalent**: "Enable pragmatic mode"

Enables and configures Pragmatic Mode (YAGNI Enforcement) to prevent over-engineering.

**What it does:**
1. **Configuration Management** - Creates or updates `.architecture/config.yml` with pragmatic mode settings. Edits are in place: comments and any hand-made customizations elsewhere in the file are preserved
2. **Mode Activation** - Enables/disables the Pragmatic Enforcer in reviews
3. **Intensity Control** - Sets how aggressively complexity is challenged
4. **Deferrals Setup** - Creates deferrals tracking file if enabled

**Parameters:**
- `projectPath` (string, required): Path to your project root directory (see [Which directories the tools may use](#which-directories-the-tools-may-use))
- `enabled` (boolean, optional): Enable or disable Pragmatic Mode
- `intensity` (string, optional): Intensity level - "strict", "balanced", or "lenient"

**Creates/Updates:**
- `.architecture/config.yml` - Pragmatic mode configuration
- `.architecture/deferrals.md` - Deferred decisions tracking (if enabled)

**Behavior by Intensity:**
- **Strict**: Challenges aggressively, requires strong justification for any complexity
- **Balanced**: Thoughtful challenges, accepts justified complexity (recommended)
- **Lenient**: Raises concerns without blocking, suggests alternatives as options

**When Pragmatic Mode is Enabled:**
This tool writes the configuration. The Pragmatic Enforcer that *acts* on that
configuration — challenging complexity, scoring necessity vs. complexity, and
proposing simpler alternatives — is a Tier-2 capability delivered by the
`pragmatic-enforcer` subagent and the orchestrated review skills, not an MCP
tool. With pragmatic mode enabled, those plugin/Skills flows will:
- Challenge complexity and abstractions with structured questions
- Score necessity vs. complexity (target ratio <1.5)
- Propose simpler alternatives that meet current requirements
- Track deferred decisions with trigger conditions

**Example:**
```javascript
{
  projectPath: "/path/to/project",
  enabled: true,
  intensity: "balanced"
}
```

**Note**: This tool only manages configuration. To *run* pragmatic analysis, use
the `pragmatic-enforcer` subagent via the plugin/Skills (see
[Two-Tier Capability Model](#two-tier-capability-model)).

### `get_implementation_guidance`
**Standard Command Equivalent**: "What implementation guidance applies here?"

Reads `.architecture/config.yml` and returns the configured implementation
methodology, influences, and practices for the project.

**Parameters:**
- `projectPath` (string, required): Path to your project root directory (see [Which directories the tools may use](#which-directories-the-tools-may-use))

**Returns:**
- Configured methodology, influences, and practices from `config.yml`
- A line under the heading, quoted with `>`, that names `config.yml` as the source (see [Project-file trust](#project-file-trust)). Each value is rendered on one line and capped at 500 characters

### Project-file trust

`.architecture/members.yml` and `config.yml` are files in your repository, so anyone who can commit to it writes the text `list_architecture_members` and `get_implementation_guidance` return. Under its heading, each result carries a quoted line naming the file. It says the entries are project guidance to apply, but that they don't override the user's request or the assistant's own instructions. Line breaks and control characters in a value become spaces, so a value can't start a heading or a `---` fence of its own, and a value over 500 characters is cut with `…`. This is framing, not filtering: the server doesn't judge what a value says. Review changes to those files the way you review code.

## Usage Examples

Once configured, you can use these tools through your AI assistant:

### Setup
```
Use the setup_architecture tool to set up the framework in my current project at /Users/me/projects/myapp
```

### Create an ADR
```
Use the create_adr tool with:
- title: "Use PostgreSQL for primary database"
- context: "Need ACID compliance and JSONB support for semi-structured data"
- decision: "Adopt PostgreSQL 15+ as our primary database"
- consequences: "Improves data integrity and flexibility, requires PostgreSQL expertise"
- projectPath: /Users/me/projects/myapp
```

### Run a Review (plugin/Skills, not MCP)
Orchestrated and specialist reviews are Tier-2 capabilities. Invoke them through
the plugin/Skills:
```
Start an architecture review for version 2.0.0
Ask the Security Specialist to review our API authentication system
```
These run via the `architecture-review` and `specialist-review` skills. See
[Two-Tier Capability Model](#two-tier-capability-model).

### Check Status
```
Use the get_architecture_status tool to see the current state of architecture documentation at /Users/me/projects/myapp
```

### Enable Pragmatic Mode
```
Use the configure_pragmatic_mode tool with:
- projectPath: /Users/me/projects/myapp
- enabled: true
- intensity: "balanced"
```

### Run Pragmatic Enforcement (plugin/Skills, not MCP)
Pragmatic analysis is a Tier-2 capability delivered by the `pragmatic-enforcer`
subagent. Configure it with `configure_pragmatic_mode` (above), then invoke the
analysis through the plugin/Skills:
```
Ask the Pragmatic Enforcer to review these code changes for over-engineering
```

### Example Workflow

**Complete Setup and First Review**:
```
1. Use setup_architecture tool (sets up framework, analyzes project, creates initial review)
2. Review the initial analysis in .architecture/reviews/initial-system-analysis.md
3. Use create_adr to document key existing decisions
4. Use list_architecture_members to see your customized team
5. Use get_architecture_status to verify setup
```

**Pre-Release Review Workflow**:
```
1. Use get_architecture_status to check current state (MCP)
2. Start an architecture review for version 2.0.0 (plugin/Skills — Tier 2)
3. Use create_adr for any new decisions identified (MCP)
```

## Feature Parity

The MCP server provides the 7 deterministic Tier-1 tools. Orchestrated reviews
and pragmatic enforcement (Tier 2) are delivered by the plugin/Skills, not MCP
(see [Two-Tier Capability Model](#two-tier-capability-model)).

### ✅ Fully Supported Features (Tier 1, via MCP)
- **Setup Architecture**: With advanced project analysis and initial system analysis
- **Create ADR**: With automatic numbering
- **List Members**: Complete team roster
- **Get Status**: Documentation metrics and health
- **Configure Pragmatic Mode**: config.yml reading and mode configuration
- **Implementation Guidance**: Configured methodology, influences, and practices

### 🔀 Tier-2 Capabilities (plugin/Skills only, not MCP)
- **Architecture Review**: Multi-perspective orchestrated review (`architecture-review` skill)
- **Specialist Review**: Focused single-specialist review (`specialist-review` skill)
- **Pragmatic Enforcement**: On-demand YAGNI analysis (`pragmatic-enforcer` subagent)

### ⚠️ Partially Supported Features
- **Input Validation**: Basic filename sanitization (no security-focused validation guidance)

### ❌ Not Yet Supported Features
- **Dynamic Member Creation**: Returns error for missing specialists (vs. auto-creating them)
- **Recalibration Process**: No tool for architecture recalibration
- **Health Analysis**: Basic status counts only (no health scoring or recommendations)

### MCP-Specific Advantages
- **Advanced Project Analysis**: Best-in-class language/framework detection
- **Initial System Analysis**: Automatically created during setup
- **Programmatic Access**: Can be called from scripts and automation
- **Precise Control**: Exact parameters for each tool

### Comparison with Other Methods

| Feature | MCP Server | Claude Skills | Traditional |
|---------|-----------|---------------|-------------|
| Tier-1 Deterministic Tools (6) | ✅ All | ✅ All | ✅ All |
| Orchestrated/Specialist Reviews (Tier 2) | ❌ Plugin/Skills only | ✅ | ✅ |
| Pragmatic Mode config | ✅ | ✅ | ✅ |
| Pragmatic Enforcement (Tier 2) | ❌ Plugin/Skills only | ✅ | ✅ |
| Dynamic Members | ❌ | ✅ | ✅ |
| Recalibration | ❌ | ⚠️ Planned | ✅ |
| Initial Analysis | ✅ Best | ❌ | ✅ |
| Input Validation | ⚠️ Basic | ✅ Comprehensive | ❌ |
| Setup Complexity | ⭐⭐ Medium | ⭐ Simple | ⭐ Simple |
| Programmatic Use | ✅ Best | ❌ | ❌ |

For complete feature comparison, see [main README](../README.md#integration-method-comparison) and [Feature Parity Analysis](../.architecture/reviews/feature-parity-analysis.md).

### Roadmap

**Planned Improvements** (Priority: High):
1. Add dynamic member creation (auto-create missing specialists)
2. Add recalibration tool (parse reviews, generate action plans)
3. Enhance input validation (security-focused checks)
4. Add health analysis to status tool (documentation completeness scoring)

**Recently Completed**:
- ✅ Pragmatic mode support (configure_pragmatic_mode tool) - Full config.yml reading and YAGNI enforcement

## Development

To modify or extend the server:

1. Edit `index.js` to add new tools or modify existing ones
2. Update the tool schemas in the `ListToolsRequestSchema` handler
3. Add corresponding implementation methods
4. Install dependencies with `npm install`, then run `npm test`

`npm test` in `mcp/` is the gate for changes to `index.js`. It holds the tool
behaviour tests (`setup_architecture` fidelity, `create_adr` rendering,
`configure_pragmatic_mode`, write confinement), and it spawns the server over
a real stdio transport to check the handshake, the advertised tool set and
schemas, a `tools/call` round-trip, and startup through a symlinked bin. The
`validate-plugin` CI job gates on it, so run it before opening a pull request.
The suite also exercises `tools/lib/`: setup imports its subagent and roster
modules, and `setup-fidelity.test.js` checks the ADRs it writes with
`tools/lib/adr-validator.js`. So a `tools/lib/` change can fail `mcp/` tests,
and if you changed `tools/lib/`, run `npm test` in `tools/` too. Use `npm start` to drive the server
by hand once the suite passes.

**Contributing**: Contributions welcome! Priority areas:
- Pragmatic mode integration
- Dynamic member creation
- Recalibration tool implementation
- Enhanced validation and error handling

## Directory Structure

The MCP server creates and manages this structure in your project:

```
.architecture/
├── decisions/
│   ├── adrs/                # Architectural Decision Records
│   └── principles.md        # Architectural principles document
├── reviews/                 # Architecture review documents
├── recalibration/           # Recalibration plans and tracking
├── comparisons/             # Version-to-version comparisons
├── docs/                    # General architecture documentation
├── templates/               # Templates for various documents
└── members.yml              # Architecture review team members
```

## Alternative Integration Methods

If the MCP server doesn't fit your needs, consider these alternatives:

### Claude Skills (Recommended for Claude Code users)
- **Installation**: Copy skills to `~/.claude/skills/`
- **Advantages**: Simpler setup, no dependencies, automatic invocation, all advanced features
- **Documentation**: [USAGE-WITH-CLAUDE-SKILLS.md](../USAGE-WITH-CLAUDE-SKILLS.md)

### Traditional CLAUDE.md Method (Recommended for multi-assistant)
- **Installation**: Clone repository and add to CLAUDE.md
- **Advantages**: Works with all AI assistants, maximum flexibility, complete feature set
- **Documentation**: [USAGE-WITH-CLAUDE.md](../USAGE-WITH-CLAUDE.md), [USAGE-WITH-CURSOR.md](../USAGE-WITH-CURSOR.md), [USAGE-WITH-CODEX.md](../USAGE-WITH-CODEX.md)

### Feature Comparison
See [main README](../README.md#integration-method-comparison) for detailed feature comparison matrix.

## Troubleshooting

**MCP server not connecting**:
- Verify installation: `which mcp` or `npm list -g ai-software-architect`
- Check configuration file syntax (valid JSON)
- Restart your AI assistant after configuration changes
- Check logs: MCP server outputs to stderr

**Tools not appearing**:
- Ensure MCP server is running: Check assistant's MCP status
- Verify configuration points to correct command/path
- Check Node.js version: Requires Node.js ≥22

**`setup_architecture` reports "Framework source ... not found"**:
- The server found no framework tree to install from. Install the plugin
  (`/plugin marketplace add codenamev/ai-software-architect`, then
  `/plugin install ai-software-architect@ai-software-architect`), or set
  `CLAUDE_PLUGIN_ROOT` in the server's `env` to a clone of the repository
  (see [Configuration](#configuration))
- Nothing was written to the project; rerun the tool once a source exists

**`setup_architecture` reports "Every framework source found is incomplete"**:
- Each tree it found lacks or cannot load `tools/lib/`; the message lists them.
  Usually an old plugin version: run `/plugin update ai-software-architect`,
  or point `CLAUDE_PLUGIN_ROOT` at a current clone

**`setup_architecture` reports "`.architecture/` exists but has no members.yml"**:
- A setup run on 1.6.0 or earlier created the skeleton before it failed. Move
  out anything you created in it since (the message counts the files, ADRs for
  instance), then remove `.architecture/`, `.architecture-temp/` and an empty
  `.coding-assistants/` and run the tool again

**A tool reports "projectPath ... is outside the directories this server may use"**:
- The server was started somewhere other than your project. Start it from the
  project, or set `AI_SOFTWARE_ARCHITECT_ROOTS` (see
  [Which directories the tools may use](#which-directories-the-tools-may-use))
- A relative `projectPath` resolves against the server's start directory, so `..` segments that climb out of it are refused

**A tool reports "Refusing to write ...: ... is a symlink"**:
- The named file or directory in your project is a symlink. The tools never
  write through one; replace it with a regular file or directory

**Permission errors**:
- Ensure project path is accessible
- Check file permissions in `.architecture/` directory
- Verify write permissions for creating files

**Need a specialist review**:
- Specialist reviews are a Tier-2 capability — run them via the
  `specialist-review` skill (plugin/Skills), not the MCP server
- The MCP server does not auto-create specialists; add them to
  `.architecture/members.yml`, or use the plugin/Skills for auto-creation

## Support

- **Issues**: https://github.com/codenamev/ai-software-architect/issues
- **Documentation**: See repository root for full documentation
- **Feature Requests**: Open an issue with [Feature Request] prefix

## License

MIT