import assert from "node:assert/strict";
import { test } from "vitest";
import { evaluate, handlerEntries, scanFile } from "../../scripts/platform-contract-check.mjs";

const LIB = `
macro_rules! invoke_handler_with {
    () => {
        tauri::generate_handler![
            alpha,
            crate::m::beta,
            #[cfg(windows)]
            taskbar::gamma,
        ]
    };
}
`;
const texts = (extra = {}) =>
  new Map([["src-tauri/src/lib.rs", LIB], ...Object.entries(extra)]);
const contract = (names, extra = {}) => ({
  commands: {
    core: { platforms: "both", names },
    win: { platforms: "windows", reason: "taskbar", names: ["gamma"] },
  },
  ...extra,
});

test("handler names and gates are parsed", () => {
  assert.deepEqual(
    handlerEntries(LIB, null).map((e) => [e.name, Boolean(e.gate)]),
    [["alpha", false], ["beta", false], ["gamma", true]],
  );
});

test("a matching contract passes", () => {
  assert.deepEqual(evaluate({ contract: contract(["alpha", "beta"]), texts: texts() }), []);
});

test("an unlisted command fails", () => {
  const codes = evaluate({ contract: contract(["alpha"]), texts: texts() }).map((f) => f.code);
  assert.deepEqual(codes, ["unlisted-command"]);
});

test("a stale entry fails", () => {
  const codes = evaluate({ contract: contract(["alpha", "beta", "gone"]), texts: texts() }).map((f) => f.code);
  assert.deepEqual(codes, ["stale-command"]);
});

test("a windows-gated command listed as both fails", () => {
  const c = { commands: { core: { platforms: "both", names: ["alpha", "beta", "gamma"] } } };
  assert.deepEqual(evaluate({ contract: c, texts: texts() }).map((f) => f.code), ["gated-command"]);
});

test("a windows item needs a counterpart when ungated code uses it", () => {
  const bad = "#[cfg(windows)]\nfn only_win() {}\nfn caller() {\n    only_win();\n}\n";
  const ok = `#[cfg(not(windows))]\nfn only_win() {}\n${bad}`;
  const c = contract(["alpha", "beta"]);
  const path = "src-tauri/src/x.rs";
  assert.deepEqual(evaluate({ contract: c, texts: texts({ [path]: bad }) }).map((f) => f.code), ["windows-item"]);
  assert.deepEqual(evaluate({ contract: c, texts: texts({ [path]: ok }) }), []);
});

test("gated callers do not count as ungated use", () => {
  const src = "#[cfg(windows)]\nfn only_win() {}\n#[cfg(windows)]\n{\n    only_win();\n}\n";
  assert.equal(scanFile(src).items.length, 1);
  assert.deepEqual(evaluate({ contract: contract(["alpha", "beta"]), texts: texts({ "src-tauri/src/x.rs": src }) }), []);
});
