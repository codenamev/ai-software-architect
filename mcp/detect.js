// Works out what a project is built with from the ecosystem files in
// ecosystems/ (ADR-017). Each file is data; this module is the only code that
// reads it. ecosystems/README.md documents the format.
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ecosystems as builtIn } from "./ecosystems/index.js";

// Glob rules walk the project once. The caps keep setup quick on a huge tree;
// a search that hits one answers "unknown" instead of "no".
export const MAX_FILES = 5000;
export const MAX_READS = 500;
export const MAX_BYTES = 256 * 1024;
const SKIP_DIRS = new Set([
  "node_modules", "target", "vendor", "dist", "build", "out", "coverage", "venv", "__pycache__",
]);

export const PROJECT_ECOSYSTEMS = path.join(".architecture", "ecosystems");

// `*` and `?` stay inside one path segment, `**/` spans any number of them
// (including none), and `{a,b}` is a choice.
export function globToRegExp(glob) {
  let source = "";
  let depth = 0;
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i];
    if (glob.startsWith("**/", i)) { source += "(?:[^/]+/)*"; i += 2; }
    else if (glob.startsWith("**", i)) { source += ".*"; i += 1; }
    else if (char === "*") source += "[^/]*";
    else if (char === "?") source += "[^/]";
    else if (char === "{") { source += "(?:"; depth += 1; }
    else if (char === "}" && depth > 0) { source += ")"; depth -= 1; }
    else if (char === "," && depth > 0) source += "|";
    else source += char.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
  }
  return new RegExp(`^${source}$`);
}

// The project as rules see it. Listing and package.json are read once, on
// first use.
class Project {
  constructor(root) { this.root = root; }

  async has(rel) {
    try {
      const stat = await fs.stat(path.join(this.root, rel));
      return rel.endsWith("/") ? stat.isDirectory() : stat.isFile();
    } catch {
      return false;
    }
  }

  // true, false, or null when the file is longer than we read.
  async contains(rel, pattern) {
    let handle;
    try {
      handle = await fs.open(path.join(this.root, rel));
      const { bytesRead, buffer } = await handle.read(Buffer.alloc(MAX_BYTES), 0, MAX_BYTES, 0);
      // search() ignores lastIndex, so a /g pattern is safe to reuse.
      if (buffer.toString("utf8", 0, bytesRead).search(pattern) !== -1) return true;
      return bytesRead === MAX_BYTES ? null : false;
    } catch {
      return false;
    } finally {
      await handle?.close();
    }
  }

  packages() {
    this.packagesPromise ??= fs.readFile(path.join(this.root, "package.json"), "utf8")
      .then((text) => {
        const manifest = JSON.parse(text.replace(/^\uFEFF/, ""));
        return { ...manifest?.dependencies, ...manifest?.devDependencies };
      })
      .catch(() => ({}));
    return this.packagesPromise;
  }

  listing() {
    this.listingPromise ??= this.walk();
    return this.listingPromise;
  }

  // Breadth first, so a cap cuts off the deepest files. Symlinks and hidden
  // directories are not followed.
  async walk() {
    const files = [];
    const queue = [""];
    for (let i = 0; i < queue.length; i += 1) {
      const entries = await fs.readdir(path.join(this.root, queue[i]), { withFileTypes: true }).catch(() => []);
      entries.sort((a, b) => (a.name < b.name ? -1 : 1));
      for (const entry of entries) {
        const rel = queue[i] + entry.name;
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith(".")) queue.push(`${rel}/`);
        } else if (entry.isFile()) {
          if (files.length === MAX_FILES) return { files, complete: false };
          files.push(rel);
        }
      }
    }
    return { files, complete: true };
  }
}

// Every matcher answers true, false, or null for "couldn't tell".
async function matchItem(project, item) {
  if (item.package) return Object.hasOwn(await project.packages(), item.package);
  if (item.path) {
    if (!(await project.has(item.path))) return false;
    return item.contains ? project.contains(item.path, item.contains) : true;
  }
  const { files, complete } = await project.listing();
  const pattern = globToRegExp(item.glob);
  const hits = files.filter((file) => pattern.test(file));
  if (!item.contains) return hits.length > 0 || (complete ? false : null);
  let unsure = !complete || hits.length > MAX_READS;
  for (const file of hits.slice(0, MAX_READS)) {
    const found = await project.contains(file, item.contains);
    if (found) return true;
    if (found === null) unsure = true;
  }
  return unsure ? null : false;
}

async function matchRule(project, rule) {
  // With `some`, one true settles it; with `every`, one false does.
  const settles = Boolean(rule.some);
  let unsure = false;
  for (const item of rule.some ?? rule.every) {
    const result = await matchItem(project, item);
    if (result === settles) return settles;
    if (result === null) unsure = true;
  }
  return unsure ? null : !settles;
}

function checkName(value, where) {
  // Names are printed into the setup report, so they stay short and on one line.
  if (typeof value !== "string" || !/^[^\p{C}\u2028\u2029]{1,60}$/u.test(value)) {
    throw new Error(`${where} must be a one-line string of 1 to 60 characters`);
  }
}

function checkRule(rule, where) {
  const kinds = ["some", "every"].filter((kind) => rule?.[kind] !== undefined);
  if (kinds.length !== 1) throw new Error(`${where} needs either "some" or "every"`);
  const items = rule[kinds[0]];
  if (!Array.isArray(items) || items.length === 0) throw new Error(`${where}.${kinds[0]} must be a non-empty list`);
  items.forEach((item, i) => {
    const at = `${where}.${kinds[0]}[${i}]`;
    const targets = ["path", "glob", "package"].filter((key) => item?.[key] !== undefined);
    if (targets.length !== 1 || typeof item[targets[0]] !== "string" || item[targets[0]] === "") {
      throw new Error(`${at} needs exactly one of "path", "glob" or "package"`);
    }
    if (item.contains !== undefined && (!(item.contains instanceof RegExp) || targets[0] === "package")) {
      throw new Error(`${at}.contains must be a regular expression, on a "path" or "glob"`);
    }
  });
}

export function validateEcosystem(ecosystem) {
  if (!ecosystem || typeof ecosystem !== "object") throw new Error("the file needs a default export");
  checkName(ecosystem.language, "language");
  if (ecosystem.packageManager !== undefined) checkName(ecosystem.packageManager, "packageManager");
  checkRule(ecosystem.detect, "detect");
  if (ecosystem.tests !== undefined) checkRule(ecosystem.tests, "tests");
  for (const key of ["frameworks", "variants"]) {
    if (ecosystem[key] !== undefined && !Array.isArray(ecosystem[key])) throw new Error(`${key} must be a list`);
    (ecosystem[key] ?? []).forEach((entry, i) => {
      checkName(entry?.name, `${key}[${i}].name`);
      checkRule(entry, `${key}[${i}]`);
      if (entry.supersedes !== undefined && !Array.isArray(entry.supersedes)) {
        throw new Error(`${key}[${i}].supersedes must be a list`);
      }
    });
  }
  return ecosystem;
}

// A project's own ecosystems. A broken file is reported and skipped, so it
// can't stop setup.
async function loadProjectEcosystems(root) {
  const dir = path.join(root, PROJECT_ECOSYSTEMS);
  const loaded = [];
  const notes = [];
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const { name } of entries.filter((e) => e.isFile() && e.name.endsWith(".mjs")).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    try {
      const file = path.join(dir, name);
      // The server outlives an edit, and import() caches by URL.
      const { mtimeMs } = await fs.stat(file);
      const module = await import(`${pathToFileURL(file).href}?v=${mtimeMs}`);
      loaded.push(validateEcosystem(module.default));
      notes.push(`Loaded ${PROJECT_ECOSYSTEMS}/${name}`);
    } catch (error) {
      const reason = String(error?.message ?? error).replace(/[\p{C}\s]+/gu, " ").slice(0, 200);
      notes.push(`Skipped ${PROJECT_ECOSYSTEMS}/${name}: ${reason}`);
    }
  }
  return { loaded, notes };
}

export async function detectProject(root) {
  const project = new Project(root);
  const { loaded, notes } = await loadProjectEcosystems(root);
  // A project's file replaces the built-in one for the same language.
  const own = new Set(loaded.map((e) => e.language));
  const all = [...builtIn.filter((e) => !own.has(e.language)), ...loaded];

  const languages = [];
  const packageManagers = [];
  const frameworks = [];
  const testAnswers = [];
  const matching = async (entries = []) => {
    const hits = [];
    for (const entry of entries) if (await matchRule(project, entry)) hits.push(entry);
    const superseded = new Set(hits.flatMap((entry) => entry.supersedes ?? []));
    return hits.map((entry) => entry.name).filter((name) => !superseded.has(name));
  };

  for (const ecosystem of all) {
    if (!(await matchRule(project, ecosystem.detect))) continue;
    languages.push(ecosystem.language, ...(await matching(ecosystem.variants)));
    if (ecosystem.packageManager) packageManagers.push(ecosystem.packageManager);
    frameworks.push(...(await matching(ecosystem.frameworks)));
    testAnswers.push(ecosystem.tests ? await matchRule(project, ecosystem.tests) : null);
  }

  // Yes if any ecosystem has tests; no only if every one is sure it has none.
  let hasTests = null;
  if (testAnswers.includes(true)) hasTests = true;
  else if (testAnswers.length > 0 && !testAnswers.includes(null)) hasTests = false;

  return {
    languages: [...new Set(languages)],
    packageManagers: [...new Set(packageManagers)],
    frameworks: [...new Set(frameworks)],
    hasTests,
    notes,
  };
}
