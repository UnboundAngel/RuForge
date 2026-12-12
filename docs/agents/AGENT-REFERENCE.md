# RuForge: agent reference (read when routed)

## Stack and architecture

- React 19, TypeScript, Vite, Tailwind v4, Zustand (`src/store/ruforgeStore.ts`, persisted through `ruforgePersistStorage.ts`). Tauri v2 (`src-tauri/`), WebView2 on Windows.
- Webviews: `main`, `mini` (`MiniPlayer.tsx`), optional `explorer`. Zustand does not span webviews; they talk only through Tauri `emit` / `listen`.
- `App.tsx` keeps window chrome state (`isMini`, `isMaximized`) in React on purpose. Music mode swaps the shell to `MusicShell`.
- Gallery lives in `MediaView`; `GalleryView.tsx` is legacy and unimported.
- Invariant: never leave `activeTab === "player"` with `playingFile === null`. Stop handlers clear both together; Player uses an outer shell plus `PlayerViewWithFile`.
- Mini player "back to app" focuses `main` before closing mini. Auto-advance never remounts `<video>` with a `key`; it dips opacity. Resume positions and thumbnail bars: `src/playbackStorage.ts`.
- When unsure, read `ruforgeStore.ts`, `App.tsx`, `MiniPlayer.tsx` and `tauri.conf.json` before a large refactor.

## Comments

The test for every comment line, docstrings included: if deleting it leaves the code equally clear, delete it. Keep only why: constraints, tradeoffs, external references, intent the signature cannot carry.

## Updater internals

- `src/App.tsx` calls `check()` at startup; it returns `null` unless live `updater.json` has a higher version. Notes come from `updater.json` at check time, never from the GitHub Release body.
- Two surfaces: `UpdaterMainOverlays` (teaser, 3 lines) and `WhatsNewDialog`. `notes` is an optional `# Headline` plus `- **Area**: sentence` lines; each area maps to a tile in `src/components/whats-new/areas.tsx`, `**Fixes**:` folds into one line.
- Signing, `.sig` contents and the release `url` tag: `.claude/skills/release/SKILL.md`. Angel alone signs.

## Shortcuts contract

Every new key or input gesture (chord, Ctrl+wheel, drag, double-click, click combo) gets a Settings > Shortcuts row in the same change.

- Keyboard chords go in `HOTKEY_ACTIONS` (`src/lib/hotkeys.ts`) and get a keycap row in `src/components/settings/FixedActionRows.tsx`. Only `scope: "system"` actions and the few marked `rebindable: true` can be changed; ask Angel before marking another.
- Gestures apps do not let you rebind (wheel, drag, double-click, Esc and other reserved keys) go in as `FixedHotkeyKeys` rows in the matching group in `src/components/SettingsView.tsx`.
- Mouse gestures render as keycaps through the `MOUSE_*` tokens in `src/components/settings/HotkeyBindingControl.tsx`, never as plain words.

## Onboarding contract

In-app walkthrough for features not yet shown, chained after post-install What's New. Island steps: read the island architecture doc first.

- Each step has `introducedIn: "<semver>"`; `ruforge-onboarding-last-seen-version` holds the highest completed version, and steps above it run.
- Feature steps use a 16:9 media slot and an optional `settingsGate` on existing `RuforgeSettings` booleans only.
- Code: `src/lib/onboardingSteps.ts`, `src/lib/onboardingStorage.ts`, `src/components/onboarding/`, media under `src/assets/onboarding/` via Vite import.
- At release, scan `node scripts/changes.mjs list` for features that need a step and ask Angel before ship if one is missing.
