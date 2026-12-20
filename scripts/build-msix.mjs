#!/usr/bin/env node
/**
 * Microsoft Store package: `tauri build --no-bundle`, then stage ruforge.exe with the manifest
 * (src-tauri/msix/AppxManifest.xml), logos drawn from the app icon, resources.pri, and pack it with
 * the Windows SDK's makeappx. The Store re-signs the package, so nothing here signs it.
 * The NSIS installer (npm run build:signed) is untouched; the two builds share target/release.
 *
 *   node scripts/build-msix.mjs [--skip-build] [--no-games] [--json]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, failWith, nestedEnv, printJson, setHint, useHints } from './agent-hint.mjs';

useHints();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tauriDir = path.join(root, 'src-tauri');
const outDir = path.join(tauriDir, 'target', 'msix');
const stage = path.join(outDir, 'stage');
const args = new Set(process.argv.slice(2));
const KNOWN = new Set(['--skip-build', '--no-games', '--json', '--help', '-h']);

const USAGE = `Usage: node scripts/build-msix.mjs [--skip-build] [--no-games] [--json]
  --skip-build  pack the ruforge.exe already in src-tauri/target/release
  --no-games    strip Games mode (never for the Store release)
  --json        one JSON object on stdout`;

if (args.has('--help') || args.has('-h')) {
  console.log(USAGE);
  exitWith(0, 'printed usage; run node scripts/build-msix.mjs to build the Store package');
}
const unknown = [...args].filter((a) => !KNOWN.has(a));
if (unknown.length) {
  console.error(USAGE);
  exitWith(2, `unknown option ${unknown.join(', ')}; rerun with only the options listed above`);
}

/** MSIX wants four numeric parts and no prerelease tag: 0.12.1 becomes 0.12.1.0. */
function packageVersion() {
  const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const parts = String(version).split(/[-+]/)[0].split('.').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 65535)) {
    failWith(`package.json version "${version}" is not x.y.z`, 'fix the version in package.json, then rerun');
  }
  return { app: version, msix: `${parts.join('.')}.0` };
}

function sdkBin() {
  const kits = 'C:/Program Files (x86)/Windows Kits/10/bin';
  const found = fs.existsSync(kits)
    ? fs.readdirSync(kits)
        .filter((d) => /^10\.\d+\.\d+\.\d+$/.test(d) && fs.existsSync(path.join(kits, d, 'x64', 'makeappx.exe')))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    : [];
  if (!found.length) {
    failWith('makeappx.exe not found under the Windows 10/11 SDK', 'install the Windows SDK (winget install Microsoft.WindowsSDK.10.0.26100), then rerun');
  }
  return path.join(kits, found.at(-1), 'x64');
}

function run(file, argv, opts = {}) {
  execFileSync(file, argv, { cwd: root, stdio: args.has('--json') ? 'pipe' : 'inherit', ...opts });
}

function buildExe() {
  const env = nestedEnv({ RUFORGE_PUBLIC_BUILD: args.has('--no-games') ? '1' : '' });
  run('npx', ['tauri', 'build', '--no-bundle'], { env, shell: true });
}

function copyInto(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

/** Same layout as the installer's `bundle.resources`, so the licenses ship beside the exe. */
function stageFiles(version) {
  fs.rmSync(stage, { recursive: true, force: true });
  fs.mkdirSync(stage, { recursive: true });
  const exe = path.join(tauriDir, 'target', 'release', 'ruforge.exe');
  if (!fs.existsSync(exe)) {
    failWith(`${exe} is missing`, 'run node scripts/build-msix.mjs without --skip-build');
  }
  copyInto(exe, path.join(stage, 'ruforge.exe'));
  for (const name of fs.readdirSync(path.join(tauriDir, 'licenses'))) {
    copyInto(path.join(tauriDir, 'licenses', name), path.join(stage, 'licenses', name));
  }
  copyInto(path.join(root, 'LICENSE'), path.join(stage, 'licenses', 'RUFORGE-LICENSE.txt'));
  const manifest = fs.readFileSync(path.join(tauriDir, 'msix', 'AppxManifest.xml'), 'utf8');
  fs.writeFileSync(path.join(stage, 'AppxManifest.xml'), manifest.replaceAll('{{VERSION}}', version));
}

function makeAssets() {
  run('powershell', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass',
    '-File', path.join(root, 'scripts', 'msix', 'make-assets.ps1'),
    '-Source', path.join(tauriDir, 'icons', 'icon.png'),
    '-OutDir', path.join(stage, 'Assets'),
  ]);
}

/** resources.pri maps Square44x44Logo.png to its scale and targetsize files; without it Windows shows blank tiles. */
function makePri(bin) {
  const config = path.join(outDir, 'priconfig.xml');
  run(path.join(bin, 'makepri.exe'), ['createconfig', '/cf', config, '/dq', 'en-US', '/pv', '10.0.0', '/o']);
  run(path.join(bin, 'makepri.exe'), [
    'new', '/pr', stage, '/cf', config, '/mn', path.join(stage, 'AppxManifest.xml'),
    '/of', path.join(stage, 'resources.pri'), '/o',
  ]);
}

function pack(bin, version) {
  const msix = path.join(outDir, `RuForge_${version}_x64.msix`);
  run(path.join(bin, 'makeappx.exe'), ['pack', '/d', stage, '/p', msix, '/o']);
  // A .msixupload is a zip holding the .msix; Partner Center takes either.
  const upload = msix.replace(/\.msix$/, '.msixupload');
  const zip = `${upload}.zip`;
  fs.rmSync(upload, { force: true });
  run('powershell', ['-NoProfile', '-Command', `Compress-Archive -LiteralPath '${msix}' -DestinationPath '${zip}' -Force`]);
  fs.renameSync(zip, upload);
  return { msix, upload };
}

const version = packageVersion();
const bin = sdkBin();
if (!args.has('--skip-build')) buildExe();
stageFiles(version.msix);
makeAssets();
makePri(bin);
const out = pack(bin, version.msix);

const rel = (p) => path.relative(root, p).replaceAll('\\', '/');
const hint = `packed RuForge ${version.msix} for x64 at ${rel(out.upload)}; upload it in Partner Center > Packages, to certify it first, run from an admin terminal: appcert.exe test -appxpackagepath "${out.msix}" -reportoutputpath "${path.join(outDir, 'wack.xml')}"`;
if (args.has('--json')) {
  printJson({ ok: true, version: version.msix, msix: rel(out.msix), msixupload: rel(out.upload) }, hint);
} else {
  console.log(`\nMSIX:       ${out.msix}\nmsixupload: ${out.upload}`);
  setHint(hint);
}
