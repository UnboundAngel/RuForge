import assert from "node:assert/strict";
import { test } from "vitest";
import { droppedLinuxPlatforms } from "../../scripts/linux-release-contract.mjs";

const entry = { url: "u", signature: "s" };
const withLinux = { platforms: { "windows-x86_64": entry, "linux-x86_64-appimage": entry, "linux-x86_64-deb": entry } };

test("a release that drops shipped Linux entries is caught", () => {
  assert.deepEqual(droppedLinuxPlatforms(withLinux, { platforms: { "windows-x86_64": entry } }), [
    "linux-x86_64-appimage",
    "linux-x86_64-deb",
  ]);
  assert.deepEqual(droppedLinuxPlatforms(withLinux, { platforms: { "windows-x86_64": entry, "linux-x86_64-appimage": entry } }), [
    "linux-x86_64-deb",
  ]);
});

test("no Linux entries live, or all kept, passes", () => {
  assert.deepEqual(droppedLinuxPlatforms({ platforms: { "windows-x86_64": entry } }, { platforms: {} }), []);
  assert.deepEqual(droppedLinuxPlatforms(withLinux, withLinux), []);
  assert.deepEqual(droppedLinuxPlatforms({}, {}), []);
});
