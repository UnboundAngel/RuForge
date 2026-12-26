import assert from "node:assert/strict";
import { test } from "vitest";
import { planChecks } from "../../scripts/githooks-pre-push.mjs";
import { linuxRelevant } from "../../scripts/linux-check.mjs";

const rev = ["--rev", "abc", "--since", "def"];
const names = (plan) => plan.root.map(([script]) => script);

function planFor(changed, scopes) {
  return planChecks(new Set(scopes), rev, { changed });
}

test("src-tauri change runs linux-check last and platform-contract once", () => {
  const list = names(planFor(["src-tauri/src/lib.rs"], ["app"]));
  assert.equal(list.filter((n) => n === "linux-check.mjs").length, 1);
  assert.equal(list.filter((n) => n === "platform-contract-check.mjs").length, 1);
  assert.equal(list.at(-1), "linux-check.mjs");
  assert.ok(list.indexOf("knip-check.mjs") < list.indexOf("linux-check.mjs"));
});

test("ts-only change skips linux-check but keeps platform-contract", () => {
  const list = names(planFor(["src/App.tsx"], ["app"]));
  assert.ok(!list.includes("linux-check.mjs"));
  assert.ok(list.includes("platform-contract-check.mjs"));
});

test("website-only change runs neither", () => {
  const plan = planFor(["website/src/pages/index.astro"], ["website"]);
  assert.deepEqual(plan.root, []);
  assert.deepEqual(plan.website, rev);
});

test("unknown changed paths keep the linux check on", () => {
  const plan = planChecks(null, rev, { changed: null });
  assert.ok(names(plan).includes("linux-check.mjs"));
});

test("linuxRelevant paths", () => {
  assert.ok(linuxRelevant(["src-tauri/Cargo.toml"]));
  assert.ok(linuxRelevant(["src-tauri/tauri.linux.conf.json"]));
  assert.ok(linuxRelevant(["website/public/tools-v2.json"]));
  assert.ok(linuxRelevant(["Cargo.lock"]));
  assert.ok(!linuxRelevant(["src-tauri/target/debug/x.rs"]));
  assert.ok(!linuxRelevant(["src/App.tsx", "docs/a.md"]));
});
