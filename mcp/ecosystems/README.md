# Ecosystems

One file per ecosystem tells `setup_architecture` how to recognise a language, its frameworks and its tests. The files are data; `../detect.js` does the matching.

```js
// rust.js
export default {
  language: "Rust",
  packageManager: "cargo",
  detect: { some: [{ path: "Cargo.toml" }] },
  frameworks: [
    { name: "Axum", some: [{ path: "Cargo.toml", contains: /^axum\s*=/m }] },
  ],
  tests: {
    some: [
      { path: "tests/" },
      { glob: "**/*.rs", contains: /^\s*#\[test\]/m },
    ],
  },
};
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `language` | yes | Name shown in the report |
| `packageManager` | no | Name shown in the report |
| `detect` | yes | Rule: does the project use this ecosystem? |
| `frameworks` | no | List of `{ name, <rule>, supersedes }`. `supersedes` names frameworks to drop when this one matches, as Next.js does with React |
| `variants` | no | Same shape as `frameworks`, reported as extra languages, as TypeScript is |
| `tests` | no | Rule: does it have tests? Without one, the report says "Unknown" |

## Rules

A rule is `{ some: [...] }` (any item matches) or `{ every: [...] }` (all do). Each item is one of:

- `{ path: "Cargo.toml" }`: that file exists. End it with `/` for a directory. Relative to the project root.
- `{ glob: "**/*_test.go" }`: some file matches. Supports `*`, `?`, `**` and `{a,b}`.
- `{ package: "react" }`: `package.json` lists it in `dependencies` or `devDependencies`.

`path` and `glob` items also take `contains`, a regular expression the file's text must match.

Glob searches skip hidden directories and `node_modules`, `target`, `vendor`, `dist`, `build`, `out`, `coverage`, `venv` and `__pycache__`. They stop at 5,000 files, and `contains` reads at most 500 files and 256 KB of each. If a search stops early without a match, the answer for tests is "Unknown", not "No".

Every ecosystem that matches is reported, so a Rails app with a `package.json` shows both.

## Add one to the framework

1. Write `<name>.js` here.
2. Add it to `index.js`.
3. Add `../test/samples/<name>.json`: small sample projects and what each should report. The tests fail without it.

## Add one to your own project

Save it as `.architecture/ecosystems/<name>.mjs` in your project **before** you run `setup_architecture`. Detection only runs during setup, and setup accepts an `.architecture/` that holds nothing but `ecosystems/`.

Your file replaces the built-in one for the same `language`. If it fails to load, the setup report says why and carries on without it.

These files are JavaScript, and setup runs them with your permissions. Read them before running setup on a repo you don't trust.
