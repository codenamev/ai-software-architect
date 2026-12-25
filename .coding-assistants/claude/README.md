# Claude Code Configuration

This directory contains configuration files for Claude Code integration with the AI Software Architect framework.

## Available Files

### `CLAUDE.md`
The section setup appends to a user's project `CLAUDE.md`, and its one canonical copy (#111). It is a heading and one sentence pointing at `.architecture/agent_docs/README.md` (commands and workflows) and `.architecture/principles.md`. It is a fragment to append, not a whole `CLAUDE.md`.

## Configuration Approach

`CLAUDE.md` loads on every turn, so the framework keeps its share of it small (ADR-005 budgets it at under 30 instructions):
- **The appended section** says where the records are and where the commands are documented
- **`.architecture/agent_docs/`** holds the command catalogue and procedures, read when an architecture task comes up
- **Skills** carry the step-by-step behavior for setup, reviews, and ADRs

## Setup Process

When users trigger setup with commands like "Setup architecture", Claude Code:

1. **Detects Setup Context**: Verifies framework availability and project location
2. **Analyzes Target Project**: Identifies technology stack and architectural patterns  
3. **Framework Installation**: Moves framework files and creates directory structure
4. **Customizes for Project**: Updates members.yml and principles for technology stack
5. **Cleanup & Finalize**: Removes template files and ensures clean installation
6. **Guides Next Steps**: Provides project-specific usage guidance

## Framework Integration

Claude Code integrates with the `.architecture/` directory structure:
- **Architecture Decision Records (ADRs)** in `.architecture/decisions/`
- **Architecture reviews** in `.architecture/reviews/`
- **Recalibration plans** in `.architecture/recalibration/`
- **Architecture members** defined in `.architecture/members.yml`
- **Project principles** in `.architecture/principles.md`

## Key Capabilities

### Setup Recognition
- "Setup .architecture"
- "Setup ai-software-architect"
- "Setup software architect"
- "Customize architecture"

### Architecture Reviews
- "Start architecture review for version X.Y.Z"
- "Start architecture review for 'feature name'"
- Full multi-perspective analysis using defined architecture members

### Specialized Reviews
- "Ask Security Architect to review these code changes"
- "Have Performance Specialist review this database schema"
- Dynamic creation of new architecture member roles as needed

### Recalibration
- "Start architecture recalibration for version X.Y.Z"
- Translation of review findings into actionable implementation plans

## User Project Integration

During setup, the contents of [`CLAUDE.md`](CLAUDE.md) in this directory are appended to the user's existing `CLAUDE.md` (or a new one is created). Existing project instructions are kept, and a file that already has an `## AI Software Architect Framework` section is left alone.

## Documentation References

- [Claude Code Documentation](https://docs.anthropic.com/en/docs/claude-code)
- [AI Software Architect Framework](../../README.md)
- [Appended CLAUDE.md section](CLAUDE.md)