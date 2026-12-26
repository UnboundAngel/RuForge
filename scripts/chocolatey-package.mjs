#!/usr/bin/env node
/**
 * Points the Chocolatey package at the shipped release: version, installer URL and
 * sha256 all come from updater.json (`version`, `platforms.windows-x86_64.url`,
 * `windows.sha256`), then `choco pack` writes dist-choco/ruforge.<version>.nupkg when
 * choco is installed.
 *
 *   node scripts/chocolatey-package.mjs            update the files and pack
 *   node scripts/chocolatey-package.mjs --no-pack  update the files only
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { exitWith, failWith, setHint, useHints } from './agent-hint.mjs';

useHints();
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('Usage: node scripts/chocolatey-package.mjs [--no-pack]');
  exitWith(0, 'Printed usage only; run `node scripts/chocolatey-package.mjs` after the release updater.json is final.');
}
const unknown = args.filter((a) => a !== '--no-pack');
if (unknown.length) exitWith(2, `Unknown argument ${unknown[0]}; run \`node scripts/chocolatey-package.mjs --help\`.`);

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = join(repoRoot, 'packaging', 'chocolatey', 'ruforge');
const updater = JSON.parse(readFileSync(join(repoRoot, 'updater.json'), 'utf-8'));
const { version } = updater;
const url = updater.platforms?.['windows-x86_64']?.url ?? '';
const sha256 = updater.windows?.sha256 ?? '';
if (!/^[0-9a-f]{64}$/.test(sha256) || !url.includes(`/v${version}/`)) {
  failWith(
    `updater.json has no windows.sha256 or its url is not for v${version}`,
    'Run `npm run prep:website-release` after the signed build so updater.json records the installer hash, then rerun this.',
  );
}

function rewrite(file, replacements) {
  const path = join(pkgDir, file);
  let text = readFileSync(path, 'utf-8');
  for (const [pattern, value] of replacements) text = text.replace(pattern, value);
  writeFileSync(path, text, 'utf-8');
}

rewrite('ruforge.nuspec', [[/<version>[^<]*<\/version>/, `<version>${version}</version>`]]);
rewrite(join('tools', 'chocolateyinstall.ps1'), [
  [/url64bit\s*=\s*'[^']*'/, `url64bit       = '${url}'`],
  [/checksum64\s*=\s*'[^']*'/, `checksum64     = '${sha256}'`],
]);
console.log(`Chocolatey package set to v${version} (${sha256.slice(0, 12)}...)`);

if (args.includes('--no-pack')) {
  exitWith(0, `Package files point at v${version}; pack with \`node scripts/chocolatey-package.mjs\` where choco is installed.`);
}
const outDir = join(repoRoot, 'dist-choco');
mkdirSync(outDir, { recursive: true });
const pack = spawnSync('choco', ['pack', join(pkgDir, 'ruforge.nuspec'), '--outputdirectory', outDir], { stdio: 'inherit', shell: true });
if (pack.status !== 0) {
  exitWith(
    pack.status ?? 1,
    'choco pack failed or choco is not installed; install Chocolatey from an admin PowerShell (chocolatey.org/install), then rerun this.',
  );
}
setHint(`Packed dist-choco/ruforge.${version}.nupkg; push it with \`choco push dist-choco/ruforge.${version}.nupkg --source https://push.chocolatey.org/\`.`);
