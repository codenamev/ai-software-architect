# Claude Code Project Setup Template

The section appended to a user's project `CLAUDE.md` during setup is no longer kept here. Its one canonical copy is [`../claude/CLAUDE.md`](../claude/CLAUDE.md): MCP `setup_architecture` appends that file, and the setup-architect skill's customization guide carries a verbatim mirror that a test keeps identical (#111).

The section is deliberately a short pointer. `CLAUDE.md` loads on every turn, and the framework budgets it at under 30 instructions (ADR-005), so the command catalogue lives in `.architecture/agent_docs/README.md`, which is read on demand. Don't paste a command list into the user's `CLAUDE.md`.

If the user's `CLAUDE.md` already mentions "AI Software Architect Framework" (setup checks for that phrase), leave it alone.
