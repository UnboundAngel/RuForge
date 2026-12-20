#!/usr/bin/env node
// Builds and opens the dev drop target used to test dragging library files out of RuForge.
// Usage: node scripts/dev/drop-target/run.mjs [out-folder]
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "DropTarget.cs");
const buildDir = join(tmpdir(), "ruforge-drop-target-build");
const exe = join(buildDir, "DropTarget.exe");
const out = process.argv[2] ?? join(tmpdir(), "ruforge-drop-target");

if (process.platform !== "win32") {
  console.error("drop target is Windows only");
  process.exit(1);
}

const csc = join(process.env.WINDIR ?? "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
if (!existsSync(csc)) {
  console.error(`csc.exe not found at ${csc}`);
  process.exit(1);
}

mkdirSync(buildDir, { recursive: true });
mkdirSync(out, { recursive: true });
if (!existsSync(exe) || statSync(exe).mtimeMs < statSync(source).mtimeMs) {
  execFileSync(csc, ["/nologo", "/target:winexe", `/out:${exe}`, "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll", source], {
    stdio: "inherit",
  });
}

spawn(exe, [out], { detached: true, stdio: "ignore" }).unref();
console.log(`drop target open; dropped files land in ${out}`);
