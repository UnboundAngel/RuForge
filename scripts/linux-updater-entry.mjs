#!/usr/bin/env node
/**
 * Adds the Linux platform entries to updater.json from a signed build in dist-linux/
 * (scripts/build-linux.sh --signed). Windows entries and every other field stay as they are.
 *
 * tauri-plugin-updater picks `linux-x86_64-appimage` or `linux-x86_64-deb` by how the running
 * copy was installed, then falls back to `linux-x86_64`. We write only the two specific keys:
 * the AppImage swaps itself in place, the .deb goes through dpkg with a polkit prompt.
 *
 * Usage: node scripts/linux-updater-entry.mjs [--dry-run]
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { failWith, setHint, useHints } from './agent-hint.mjs';

useHints();
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dry = process.argv.includes('--dry-run');
const updaterPath = join(root, 'updater.json');
const raw = readFileSync(updaterPath, 'utf-8');
const updater = JSON.parse(raw);
const version = updater.version;
const dist = join(root, 'dist-linux');

const FILES = [
  { key: 'linux-x86_64-appimage', name: `RuForge_${version}_amd64.AppImage`, required: true },
  { key: 'linux-x86_64-deb', name: `RuForge_${version}_amd64.deb`, required: false },
];

updater.platforms ??= {};
const added = [];
for (const { key, name, required } of FILES) {
  const sigPath = join(dist, `${name}.sig`);
  if (!existsSync(sigPath)) {
    if (required) {
      failWith(
        `missing ${sigPath}`,
        `dist-linux has no signed ${name} for v${version}; run scripts/build-linux-wsl.ps1 -Signed (Windows) or scripts/build-linux-docker.sh --signed (Linux) on Angel's machine (package.json and updater.json must both say ${version}), then rerun.`,
      );
    }
    console.warn(`skipping ${key}: no ${name}.sig`);
    continue;
  }
  const signature = readFileSync(sigPath, 'utf-8').trim();
  if (signature.length < 100 || /[\\/]/.test(signature.slice(0, 20))) {
    failWith(`${name}.sig does not look like signature contents`, 'The .sig file is not a minisign signature; rebuild with --signed and rerun.');
  }
  updater.platforms[key] = {
    url: `https://github.com/UnboundAngel/RuForge/releases/download/v${version}/${name}`,
    signature,
  };
  added.push(key);
  // The site and verify-website-release read this; the updater plugin ignores it.
  const file = join(dist, name);
  if (existsSync(file)) {
    updater.linux ??= {};
    updater.linux[key.endsWith('deb') ? 'deb' : 'appImage'] = { sha256: createHash('sha256').update(readFileSync(file)).digest('hex') };
  }
}

// updater.json is checked in with CRLF; keep it so the diff shows only the new entries.
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
if (!dry) writeFileSync(updaterPath, `${JSON.stringify(updater, null, 2).replace(/\n/g, eol)}${eol}`, 'utf-8');
console.log(`${dry ? 'Would set' : 'Set'} ${added.join(', ')} in updater.json for v${version}`);
setHint(
  dry
    ? `Dry run only; rerun without --dry-run to write ${added.join(' and ')} into updater.json.`
    : `updater.json now carries ${added.join(' and ')} for v${version}; attach the same file names to the draft GitHub release before the snapshot, per the release skill.`,
);
