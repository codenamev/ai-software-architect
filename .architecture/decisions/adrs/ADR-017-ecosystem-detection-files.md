---
status: proposed
date: 2026-12-31
decision-makers: [Valentino Stoll, Minerva]
affects: [mcp/detect.js, mcp/ecosystems/**]
---

# ADR-017: One File per Ecosystem for Project Detection

## Status

Proposed

## Context

`setup_architecture` looks at a project and writes its languages, frameworks and "has tests" into the first report. The rules were a chain of `if` statements in `mcp/index.js`, and they were wrong in ways that more `if`s don't fix (#114, and the review of #179):

- A Rust crate with unit tests in `src/lib.rs` was reported as having none, because only file names were checked. The report then advised adding a testing strategy.
- Any `pom.xml` was reported as Spring Boot.
- Test rules applied to every language, so a Python file name could decide the answer for a Go repo.
- An unrecognised language still got a yes or no about tests.

We want to support many more ecosystems, and contributors should be able to add one without reading the server.

## Decision Drivers

* Adding an ecosystem should touch one obvious place.
* Mixed repos are common; one match must not hide another (ADR-016).
* The report should say "unknown" when we don't know.
* Projects should be able to describe their own stack.

## Decision

**Each ecosystem is one data file in `mcp/ecosystems/`, and `mcp/detect.js` is the only code that reads them.** The format is documented in `mcp/ecosystems/README.md`.

1. **Rules are `some` or `every` lists** of "this path exists", "a file matches this glob" or "`package.json` lists this package", with an optional `contains` pattern. `supersedes` stops Next.js also reporting as React.
2. **Every matching ecosystem is reported**, with its own test rule.
3. **Tests are yes, no or unknown.** It is unknown when nothing matches, when an ecosystem has no test rule, or when a search hits its limit without a match. Only a "no" produces testing advice.
4. **Searches are capped** at 5,000 files, 500 reads and 256 KB per file, and skip dependency and build directories.
5. **Projects can add their own** in `.architecture/ecosystems/*.mjs`. One for a language we already cover replaces ours. A file that fails to load is reported and skipped. Because detection only runs during setup, setup now accepts an `.architecture/` that contains only `ecosystems/`.
6. **Every built-in ecosystem needs sample projects** in `mcp/test/samples/`, with and without tests. One shared test runs them all.

### Running code from the project

Project files are JavaScript, and setup imports them with the user's permissions. We accept that: people run this server inside repos whose code they already run. The setup report names each file it loaded, and the README says to read them before running setup on a repo you don't trust. Nothing is loaded until the user calls `setup_architecture`.

The names in these files are printed into text the model reads (#110), so they must be one line of at most 60 characters.

## Alternatives Considered

* **Keep adding `if`s.** Least code today, but the test rules stay global and every new ecosystem edits the same function.
* **Railpack's providers**, one folder of code per language. Clear layout, but the first match wins, which is wrong for mixed repos.
* **Depend on `specfy/stack-analyser`.** Covers 700+ technologies, but adds 12 dependencies, and we found nothing in it that answers "does this have tests?"
* **YAML files for projects**, to avoid running code. Safer for untrusted repos, but a second format to document and validate.
* **Allow a function as a rule.** None of the first six ecosystems needed one. Add it when one does.

The rule style comes from Vercel's framework list, and the layout from Netlify's build-info.

## Consequences

### Positive

* A new ecosystem is one data file, one line in the index and its samples.
* The report stops stating guesses as facts.

### Negative

* The npm package grows from three files to twelve.
* Setup now runs project code when the project supplies an ecosystem file.
* Repos in languages we don't cover yet go from a guessed answer to "Unknown".

### Not covered

Projects whose manifest sits in a subfolder are still not recognised. Rust frameworks, PHP, Elixir, .NET, Swift and Gradle follow in later changes.
