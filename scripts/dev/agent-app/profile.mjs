// The agent copy's own app-data folders and first-launch seed. The Rust side appends ".agent" to the
// identifier the debug build was compiled with, and Tauri keys every data folder on it.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SUFFIX = '.agent';
/** The only CDP port a debug build opens: the binary strips it from every window but the agent copy. */
export const AGENT_CDP_PORT = 9223;

export function agentIdentifier(repoRoot) {
  const dev = JSON.parse(readFileSync(join(repoRoot, 'src-tauri', 'tauri.dev.conf.json'), 'utf8'));
  return `${dev.identifier}${SUFFIX}`;
}

export function profileDirs(identifier) {
  const roaming = process.env.APPDATA;
  const local = process.env.LOCALAPPDATA;
  if (!roaming || !local) throw new Error('APPDATA / LOCALAPPDATA are not set.');
  // Never let a bad identifier turn these into the maintainer's own dev or release profile.
  if (!identifier.endsWith(SUFFIX)) throw new Error(`Refusing non-agent identifier ${identifier}.`);
  return { data: join(roaming, identifier), local: join(local, identifier) };
}

// Everything that reaches past the app's own window (startup entry, tray, overlays above games,
// the island over the desktop, Discord, background pollers) stays off in the hidden copy.
const SEED_SETTINGS = {
  launchAtStartup: false,
  minimizeToTray: false,
  islandMode: 'off',
  gameDetectionEnabled: false,
  inGameOverlayEnabled: false,
  autoAddInstalledGames: false,
  discordPresenceEnabled: false,
  watchlistAlerts: false,
  playlistWatchEnabled: false,
};

/** Writes settings and library config only when missing, so changes an agent makes on purpose stick. */
export function seedProfile(dirs, vault) {
  mkdirSync(dirs.data, { recursive: true });
  const settings = join(dirs.data, 'settings.json');
  if (!existsSync(settings)) writeFileSync(settings, `${JSON.stringify(SEED_SETTINGS, null, 2)}\n`);
  // Agents shoot dev tools too, and the Agent app row lives on the Debugging tab this gate shows.
  mkdirSync(dirs.local, { recursive: true });
  const gate = join(dirs.local, 'dev-gate.json');
  if (!existsSync(gate)) writeFileSync(gate, `${JSON.stringify({ showDebuggingSettings: true })}\n`);
  const library = join(dirs.data, 'library-config.json');
  if (!existsSync(library)) {
    const config = { extraScanDirs: [], internalVault: vault, legacyImportDone: true, outputDir: vault, saveToInternal: true };
    writeFileSync(library, `${JSON.stringify({ config }, null, 2)}\n`);
  }
}

export function wipeProfile(dirs) {
  for (const d of [dirs.data, dirs.local]) rmSync(d, { recursive: true, force: true });
}

/**
 * Welcome, tips and tours live in the webview's localStorage, which only exists once the webview
 * has run. Marking them seen makes every shot start on the plain app instead of a first-run overlay.
 */
export async function markFirstRunSeen(page, version) {
  const changed = await page.evaluate(async (ver) => {
    if (localStorage.getItem('ruforge-welcome-seen') === '1') return false;
    const { ONBOARDING_STEPS } = await import('/src/lib/onboardingSteps.ts');
    localStorage.setItem('ruforge-welcome-seen', '1');
    localStorage.setItem('ruforge-onboarding-last-seen-version', ver);
    localStorage.setItem('ruforge-onboarding-done-steps', JSON.stringify(ONBOARDING_STEPS.map((s) => s.id)));
    return true;
  }, version);
  if (changed) await page.reload({ waitUntil: 'load' });
  return changed;
}
