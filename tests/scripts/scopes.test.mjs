import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "vitest";
import { fileURLToPath } from "node:url";
import { appExtraPaths, BRIDGE_OUT, classify, pathspecFor, scopesOf, SHARED_IMPORTS, WEBSITE_READS } from "../../scripts/scopes.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SKIP_DIRS = new Set(["node_modules", "target", "dist", ".git", ".astro"]);

function files(dir, exts, out = []) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const name of readdirSync(abs)) {
    const full = join(abs, name);
    if (SKIP_DIRS.has(name)) continue;
    if (statSync(full).isDirectory()) files(relative(ROOT, full), exts, out);
    else if (exts.some((e) => name.endsWith(e))) out.push(full);
  }
  return out;
}

const toRel = (abs) => relative(ROOT, abs).replace(/\\/g, "/");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("classification and scopes", () => {
  assert.deepEqual([...scopesOf(["website/src/pages/index.astro", "docs/ruforge/legal/privacy.md"])], ["website"]);
  assert.deepEqual([...scopesOf(["src/App.tsx"])], ["app"]);
  assert.deepEqual([...scopesOf(["website/src/components/ReleaseGroupList.tsx"])].sort(), ["app", "website"]);
  assert.deepEqual([...scopesOf(["website/src/content/upcoming.json"])], ["app"]);
  assert.equal(classify("website\\src\\content\\releases\\v0-1-5.md"), "shared");
  assert.equal(classify("website/public/tools.json"), "bridge-out");
  assert.equal(classify("website/src/content/roadmap.json"), "shared");
  assert.equal(classify("website/README.md"), "website");
});

test("pathspecs", () => {
  assert.deepEqual(pathspecFor("all"), ["."]);
  const app = pathspecFor("app");
  assert.equal(app[0], ".");
  assert.ok(app.includes(":(exclude)website"));
  const web = pathspecFor("website");
  for (const p of BRIDGE_OUT) assert.ok(web.includes(`:(exclude)${p}`));
  assert.ok(web.includes(":(exclude)website/src/content/releases"));
  for (const p of appExtraPaths()) assert.notEqual(classify(p), "website", p);
  assert.ok(appExtraPaths().includes("website/public/tools.json"));
});

test("guard: src/ imports into website/ target shared files", () => {
  const hits = [];
  for (const f of files("src", [".ts", ".tsx", ".css"])) {
    const text = readFileSync(f, "utf8");
    for (const m of text.matchAll(/["'`]((?:\.\.?\/)+website\/[^"'`]+)["'`]/g)) {
      hits.push({ from: toRel(f), spec: m[1] });
    }
  }
  assert.ok(hits.length > 0, "expected the known ReleaseNotesParts/releaseNotes imports");
  for (const { from, spec } of hits) {
    const target = toRel(resolve(dirname(join(ROOT, from)), spec));
    if (spec.includes("*")) {
      const base = target.slice(0, target.indexOf("*"));
      assert.equal(classify(base + "x.md"), "shared", `${from} globs ${spec}`);
      continue;
    }
    const candidates = [target, ...[".ts", ".tsx", ".css", "/index.ts", "/index.tsx"].map((e) => target + e)];
    const real = candidates.find((c) => existsSync(join(ROOT, c)) && statSync(join(ROOT, c)).isFile());
    assert.ok(real, `${from} imports missing ${spec}`);
    assert.equal(classify(real), "shared", `${from} imports non-shared ${real}`);
  }
});

test("guard: shared closure is complete (imports inside shared files stay shared or external)", () => {
  const sharedFiles = [];
  for (const e of SHARED_IMPORTS) {
    const rel = e.replace(/\/$/, "");
    if (existsSync(join(ROOT, rel))) {
      if (statSync(join(ROOT, rel)).isDirectory()) sharedFiles.push(...files(rel, [".ts", ".tsx", ".css"]).map(toRel));
      else sharedFiles.push(rel);
    }
  }
  for (const f of sharedFiles.filter((x) => /\.(ts|tsx|css)$/.test(x))) {
    for (const m of read(f).matchAll(/(?:from\s+|import\s+|@import\s+)["'](\.[^"']+)["']/g)) {
      const target = toRel(resolve(dirname(join(ROOT, f)), m[1]));
      const real = [target, ...[".ts", ".tsx", ".css", ".json"].map((e) => target + e)].find(
        (c) => existsSync(join(ROOT, c)) && statSync(join(ROOT, c)).isFile(),
      );
      assert.ok(real, `${f} imports missing ${m[1]}`);
      assert.equal(classify(real), "shared", `${f} pulls ${real} which is not shared`);
    }
  }
});

test("guard: Rust include_str! into website exists and is not plain website", () => {
  let found = 0;
  for (const f of files("src-tauri/src", [".rs"])) {
    for (const m of read(toRel(f)).matchAll(/include_(?:str|bytes)!\(\s*"([^"]*website\/[^"]+)"/g)) {
      found++;
      const target = toRel(resolve(dirname(f), m[1]));
      assert.ok(existsSync(join(ROOT, target)), `${toRel(f)} includes missing ${target}`);
      assert.notEqual(classify(target), "website", `${target} is plain website but Rust embeds it`);
    }
  }
  assert.ok(found > 0);
});

test("guard: other app build inputs reference website only through known paths", () => {
  for (const f of ["vite.config.ts", "tsconfig.json", "tsconfig.node.json", "scripts/build-linux.sh"]) {
    if (!existsSync(join(ROOT, f))) continue;
    for (const line of read(f).split("\n")) {
      for (const m of line.matchAll(/website\/([\w./*-]+)/g)) {
        const p = `website/${m[1]}`;
        // Build outputs, tooling and ignore globs are not source imports.
        if (/^website\/(dist|\.astro|\.wrangler|public\/\*|node_modules|\*\*)/.test(p)) continue;
        assert.ok(["shared", "bridge-out"].includes(classify(p)), `${f} references ${p}`);
      }
    }
  }
});

test("guard: website files reading outside website/ are in WEBSITE_READS", () => {
  const covered = (p) => WEBSITE_READS.some((e) => (e.endsWith("/") ? p.startsWith(e) : p === e));
  assert.ok(covered("updater.json") && covered("STATE.md") && covered("docs/ruforge/legal/privacy.md"));

  assert.match(read("website/astro.config.mjs"), /join\(repoRoot, 'updater\.json'\)/);
  assert.match(read("website/src/lib/legal.ts"), /\.\.\/\.\.\/\.\.\/docs\/ruforge\/legal\//);
  assert.match(read("website/src/lib/roadmapNextVersion.ts"), /'\.\.\/STATE\.md'/);
  assert.match(read("website/src/lib/readCodeSnippet.ts"), /process\.cwd\(\), '\.\.'/);

  // Every snippet source named in the examples must sit under a documented read.
  const sources = [...read("website/src/lib/builtWithCodeExamples.ts").matchAll(/file:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(sources.length > 0);
  for (const s of sources) {
    assert.ok(covered(s) || s.startsWith("website/"), `snippet source ${s} not in WEBSITE_READS`);
  }

  // Any other website source climbing out with ../../.. or process.cwd()/.. must be one of the files above.
  const known = new Set([
    "website/astro.config.mjs",
    "website/src/lib/legal.ts",
    "website/src/lib/roadmapNextVersion.ts",
    "website/src/lib/readCodeSnippet.ts",
  ]);
  const roots = ["website/src", "website/functions", "website/scripts"];
  const extras = [];
  for (const r of roots) {
    for (const f of files(r, [".ts", ".tsx", ".astro", ".mjs"])) {
      const rel = toRel(f);
      if (known.has(rel)) continue;
      const text = readFileSync(f, "utf8");
      if (/process\.cwd\(\)[^\n]*'\.\.'|import\.meta\.url[^\n]*\.\.\/\.\.\/\.\.\//.test(text)) extras.push(rel);
    }
  }
  assert.deepEqual(extras, [], "undocumented website reads outside website/");
});
