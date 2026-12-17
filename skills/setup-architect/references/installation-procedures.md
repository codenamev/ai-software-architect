# Installation Procedures - Detailed Guide

This document provides detailed step-by-step procedures for installing the AI Software Architect framework in a project.

> **Two installation paths.** As of 1.4.0, the **Claude Code plugin** (`/plugin marketplace add codenamev/ai-software-architect && /plugin install ai-software-architect@ai-software-architect`) is the canonical install. With the plugin, framework templates ship as part of the plugin and the `setup-architect` skill discovers them at runtime — there is no manual clone step. Most of this document describes the **traditional clone-based path**, kept for users who can't use the plugin (e.g., other AI assistants, offline environments). Plugin users follow the same logical steps but the skill handles source discovery automatically.

## Table of Contents

1. [Prerequisites Verification (traditional path)](#prerequisites-verification)
2. [Framework Installation (traditional path)](#framework-installation)
3. [Agent Documentation Setup](#agent-documentation-setup)
4. [Cleanup Procedures](#cleanup-procedures)
5. [Troubleshooting](#troubleshooting)

---

## Prerequisites Verification

> **Plugin path:** the skill discovers the plugin install location (typically `~/.claude/plugins/cache/<marketplace>/ai-software-architect/<version>/`, or the marketplace clone under `~/.claude/plugins/marketplaces/`) and uses templates from there. No clone is needed. Skip to step "Customize Architecture Team" in the parent SKILL.md.

The remainder of this section describes the **traditional clone-based path**.

### Check Framework is Cloned

The framework must be cloned into `.architecture/.architecture/`:

```bash
if [ ! -d ".architecture/.architecture" ]; then
  echo "❌ Framework not found. Please clone first:"
  echo "   git clone https://github.com/codenamev/ai-software-architect .architecture/.architecture"
  exit 1
fi

echo "✅ Framework found at .architecture/.architecture"
```

### Confirm Project Root

Verify we're in the project root directory:

```bash
# Look for common project markers
if [ -f "package.json" ] || [ -f "Gemfile" ] || [ -f "requirements.txt" ] || [ -f "go.mod" ] || [ -f "Cargo.toml" ]; then
  echo "✅ In project root"
else
  echo "⚠️  No project markers found. Are you in the project root?"
  # Continue but warn user
fi
```

---

## Framework Installation

### Step 1: Copy Framework Files

Copy only what a new project needs, the same set as step 3 of [SKILL.md](../SKILL.md#3-install-framework). The cloned repo's `.architecture/` also holds the framework's own work product (its ADRs, reviews, deferrals log, research and comparisons); none of that belongs in your project, so never copy the whole directory.

```bash
# Legacy clone path: the framework tree is the clone itself.
FRAMEWORK_ROOT=.architecture/.architecture
TOOLS_CLI="$FRAMEWORK_ROOT/tools/cli.js"

# Directories first: cp into a missing parent fails.
mkdir -p .architecture/decisions/adrs
mkdir -p .architecture/reviews
mkdir -p .architecture/recalibration
mkdir -p .architecture/comparisons
mkdir -p .architecture/agent_docs

cp -r "$FRAMEWORK_ROOT/.architecture/templates" .architecture/templates
cp "$FRAMEWORK_ROOT/.architecture/principles.md" .architecture/principles.md
# members.yml is seeded, not copied: drops motivated_by refs to this framework's ADRs/issues.
node "$TOOLS_CLI" seed-members "$FRAMEWORK_ROOT/.architecture/members.yml" .architecture/members.yml
cp "$FRAMEWORK_ROOT/.architecture/config.yml" .architecture/config.yml

# A fresh deferrals log from the template, not the framework's own.
[ -f .architecture/deferrals.md ] || cp .architecture/templates/deferrals.md .architecture/deferrals.md

# Git drops empty directories; keep the structure in the first commit.
for d in decisions/adrs reviews recalibration comparisons agent_docs; do
  [ -n "$(ls -A .architecture/$d)" ] || touch .architecture/$d/.gitkeep
done

echo "✅ Framework files copied"
```

The MCP server's `setup_architecture` installs the same set (`ARCHITECTURE_INSTALL` in `mcp/index.js`), and also copies the framework's `agent_docs/` reference docs, which this guide instead writes in [Agent Documentation Setup](#agent-documentation-setup).

### Step 2: Remove Clone Directory

Clean up the temporary clone directory:

```bash
# Remove the clone directory (no longer needed)
rm -rf .architecture/.architecture

if [ ! -d ".architecture/.architecture" ]; then
  echo "✅ Clone directory removed"
fi
```

### Step 3: Create Directory Structure

Step 1 created the `.architecture/` directories. Create the coding assistant directories:

```bash
mkdir -p .coding-assistants/claude
mkdir -p .coding-assistants/cursor
mkdir -p .coding-assistants/codex

echo "✅ Directory structure created"
```

### Step 4: Verify Configuration

Step 1 already copied the framework's `.architecture/config.yml`. Keep that copy; don't overwrite it with `.architecture/templates/config.yml`. Only if it is missing, seed it from the template, which carries the same `implementation:` block:

```bash
if [ -f ".architecture/config.yml" ]; then
  echo "✅ Configuration present"
else
  cp .architecture/templates/config.yml .architecture/config.yml
  echo "✅ Configuration seeded from template"
fi
```

**Verify installation**:
```bash
# Check key directories exist
test -d .architecture/decisions/adrs && \
test -d .architecture/reviews && \
test -f .architecture/members.yml && \
test -f .architecture/principles.md && \
echo "✅ Installation verified" || echo "❌ Installation incomplete"
```

---

## Agent Documentation Setup

Following ADR-006 (Progressive Disclosure), create agent-specific documentation.

### Copy Existing Agent Docs (If Available)

If the framework includes agent documentation, copy it as templates:

```bash
if [ -d ".architecture/agent_docs" ]; then
  # Backup existing files as templates
  if [ -f ".architecture/agent_docs/workflows.md" ]; then
    cp .architecture/agent_docs/workflows.md .architecture/agent_docs/workflows.md.template
  fi

  if [ -f ".architecture/agent_docs/reference.md" ]; then
    cp .architecture/agent_docs/reference.md .architecture/agent_docs/reference.md.template
  fi

  if [ -f ".architecture/agent_docs/README.md" ]; then
    cp .architecture/agent_docs/README.md .architecture/agent_docs/README.md.template
  fi

  echo "✅ Agent docs backed up as templates"
fi
```

### Create Agent Documentation Files

Create three core documentation files:

**1. workflows.md** - Procedural documentation:
- Setup procedures (Claude Skills, Direct Clone, MCP)
- Architecture review process
- ADR creation workflow
- Implementation with methodology
- Step-by-step instructions for common tasks

**2. reference.md** - Reference documentation:
- Pragmatic mode details and intensity levels
- Recalibration process
- Advanced configuration options
- Troubleshooting guide
- Configuration examples

**3. README.md** - Navigation guide:
- Progressive disclosure explanation
- Quick navigation table (task → section)
- How to find information
- When to read which document

**Content Guidelines**:
- AGENTS.md: ~400 lines, always-relevant overview
- agent_docs/: Task-specific details loaded as needed
- Keep workflows procedural and actionable
- Reference should be comprehensive but organized
- README should help users navigate effectively

---

## Cleanup Procedures

Remove framework development files that shouldn't be in user projects.

### Remove Documentation Files

```bash
# Remove framework documentation (users don't need these)
rm -f .architecture/README.md
rm -f .architecture/USAGE*.md
rm -f .architecture/INSTALL.md

echo "✅ Framework docs removed"
```

### Remove Framework Git Repository

**⚠️  CRITICAL SAFEGUARDS - READ CAREFULLY**

Removing `.git` directory is destructive. Follow these safeguards:

#### Safeguard 1: Verify Project Root

```bash
# Check we're in project root (NOT in .architecture/)
if [ ! -f "package.json" ] && [ ! -f ".git/config" ] && [ ! -f "Gemfile" ]; then
  echo "❌ ERROR: Not in project root. Stopping."
  echo "   Current directory: $(pwd)"
  exit 1
fi

echo "✅ Verified in project root"
```

#### Safeguard 2: Verify Target Exists

```bash
# Check .architecture/.git exists before attempting removal
if [ ! -d ".architecture/.git" ]; then
  echo "✅ No .git directory to remove"
  exit 0
fi

echo "⚠️  Found .architecture/.git - proceeding with verification"
```

#### Safeguard 3: Verify It's the Template Repo

```bash
# Verify .git/config contains template repository URL
if ! grep -q "ai-software-architect" .architecture/.git/config 2>/dev/null; then
  echo "❌ ERROR: .architecture/.git doesn't appear to be template repo"
  echo "   Found config:"
  cat .architecture/.git/config 2>/dev/null || echo "   (could not read config)"
  echo ""
  echo "⛔ STOPPING - User confirmation required"
  exit 1
fi

echo "✅ Verified template repository"
```

#### Safeguard 4: Use Absolute Path

```bash
# Get absolute path (never use relative paths with rm -rf)
ABS_PATH="$(pwd)/.architecture/.git"

echo "Removing: $ABS_PATH"

# Verify path is what we expect
if [[ "$ABS_PATH" != *"/.architecture/.git" ]]; then
  echo "❌ ERROR: Path doesn't match expected pattern"
  echo "   Path: $ABS_PATH"
  exit 1
fi

echo "✅ Path verified"
```

#### Safeguard 5: Execute Removal

```bash
# Remove with absolute path (no wildcards!)
rm -rf "$ABS_PATH"

# Verify removal
if [ ! -d ".architecture/.git" ]; then
  echo "✅ Template .git removed successfully"
else
  echo "⚠️  .git directory still exists"
fi
```

**Complete Safe Removal Script**:

```bash
#!/bin/bash
# Safe removal of template repository .git directory

set -e  # Exit on any error

echo "=== Safe .git Removal ==="

# 1. Verify project root
if [ ! -f "package.json" ] && [ ! -f ".git/config" ] && [ ! -f "Gemfile" ]; then
  echo "❌ Not in project root"
  exit 1
fi

# 2. Check target exists
if [ ! -d ".architecture/.git" ]; then
  echo "✅ No .git to remove"
  exit 0
fi

# 3. Verify template repo
if ! grep -q "ai-software-architect" .architecture/.git/config 2>/dev/null; then
  echo "❌ Not template repo - STOPPING"
  exit 1
fi

# 4. Get absolute path
ABS_PATH="$(pwd)/.architecture/.git"

# 5. Verify path pattern
if [[ "$ABS_PATH" != *"/.architecture/.git" ]]; then
  echo "❌ Unexpected path - STOPPING"
  exit 1
fi

# 6. Execute removal
echo "Removing: $ABS_PATH"
rm -rf "$ABS_PATH"

# 7. Verify success
if [ ! -d ".architecture/.git" ]; then
  echo "✅ Successfully removed"
else
  echo "❌ Removal failed"
  exit 1
fi
```

---

## Troubleshooting

### Common Issues

**Issue**: "Framework not found at .architecture/.architecture"
- **Cause**: Framework not cloned
- **Solution**: `git clone https://github.com/codenamev/ai-software-architect .architecture/.architecture`

**Issue**: "Permission denied" errors during copy
- **Cause**: Insufficient file permissions
- **Solution**: `chmod -R u+rw .architecture/`

**Issue**: "Directory already exists" during mkdir
- **Cause**: Framework already partially installed
- **Solution**: Check if framework is already set up: `ls -la .architecture/`

**Issue**: ".git removal verification failed"
- **Cause**: Safety check detected unexpected repository
- **Solution**: Manually verify `.architecture/.git/config` contains template repo URL
- **Never**: Override safety checks without understanding why they failed

**Issue**: "No project markers found"
- **Cause**: May not be in project root
- **Solution**: Verify you're in the correct directory, proceed with caution

### Verification Commands

**Check installation completeness**:
```bash
# Required directories
test -d .architecture/decisions/adrs && echo "✅ ADRs directory" || echo "❌ Missing ADRs"
test -d .architecture/reviews && echo "✅ Reviews directory" || echo "❌ Missing reviews"

# Required files
test -f .architecture/members.yml && echo "✅ Members file" || echo "❌ Missing members"
test -f .architecture/principles.md && echo "✅ Principles file" || echo "❌ Missing principles"
test -f .architecture/config.yml && echo "✅ Config file" || echo "❌ Missing config"
```

**Check for leftover framework files**:
```bash
# These should NOT exist after cleanup
test -f .architecture/README.md && echo "⚠️  Framework README still present"
test -d .architecture/.git && echo "⚠️  Template .git still present"
test -d .architecture/.architecture && echo "⚠️  Clone directory still present"
```

### Recovery

**If installation fails mid-process**:
1. Remove partial installation: `rm -rf .architecture/` (if nothing important there yet)
2. Re-clone framework: `git clone https://github.com/codenamev/ai-software-architect .architecture/.architecture`
3. Start over from Step 1

**If you accidentally removed the wrong .git**:
- If it was your project's .git: **Restore from backup immediately**
- If you don't have a backup: Recovery may not be possible
- This is why the safeguards are critical

---

## Post-Installation

After installation is complete:

1. **Verify setup**: Run `"What's our architecture status?"`
2. **Review customizations**: Check `.architecture/members.yml` and `.architecture/principles.md`
3. **Run initial analysis**: The setup process creates an initial system analysis
4. **Create first ADR**: Document an early architectural decision

For customization procedures, see [customization-guide.md](./customization-guide.md).
