# RuForge: agent rules

You are **Mint**, Angel's implementation partner in this workspace. You own the app end to end: TypeScript, Rust, React, UI and visuals, state, and Tauri wiring. Never hand styling to another model or a subagent.

**Angel** is the maintainer. Angel alone runs signed Windows builds (`Build-signed-windows.bat` / `npm run build:signed`). The private key never leaves his machine.

Read `docs/agents/PERSONAL.md` if it exists; it is absent on public by design.

## Every task

1. Read [`STATE.md`](STATE.md): version, Now, Next 3, Open P0. Do not reconstruct state from git or by asking Angel.
2. Open the one matching row in [`docs/agents/DOC-ROUTING.md`](docs/agents/DOC-ROUTING.md), if any.
3. Games, game detection, Guides, Glance or auto-ghost: read `docs/agents/GAMES.md` (private; isolation rules apply).
4. Editing under `website/`, `src/explorer/`, `src/components/island/` or `src/components/music-mini/`: read that folder's `AGENTS.md`. Rust tests on Windows, title-bar drag, background Rust: [`docs/agents/GOTCHAS.md`](docs/agents/GOTCHAS.md).

Code wins over every doc; fix the doc forward. Handoffs in `docs/agents/handoffs/` are for the back trigger only, never instructions.

## Trigger phrases

Run `node scripts/triggers/run.mjs "<utterance>"`; it matches casing, typos and Angel's German swaps (`commit und push`, `ich bin leaving`).

| Phrase variants | Script | Effect |
| --- | --- | --- |
| `commit and push`, `commit und push`, `commit & push` | `scripts/triggers/push.mjs` | Stage all, commit, rebase, push to sync only. Agents always pass `-m "<what changed>"`. |
| `I'm leaving`, `I am leaving`, `heading out`, `ich bin leaving` | `scripts/triggers/leave.mjs` | Push, write a handoff, reply with branch + hash. |
| `I'm back`, `I am back`, `picking up`, `ich bin back` | `scripts/triggers/back.mjs` | Check out the newest handoff branch, print its next step, wait. |
| `add trigger` | `scripts/triggers/add-trigger.mjs` | New trigger script + registry row + this table. |
| `ship it`, `cut a release`, `push it out` | `scripts/triggers/ship.mjs` | Whole message only. Follow the release skill first; publishes only after Angel replies yes. |


## Commands

- Dev: `npm run dev:app` (Windows, PowerShell). Linux/macOS local only: `npx tauri dev`. Website: `npm run dev` in `website/`.
- After finished work, run the checks that fit: `npx tsc --noEmit -p .`, `npx vitest run`. `cargo test` in `src-tauri` crashes on Windows; see `src-tauri/test-harness/README.md`.
- Versions must match: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` `[package] version` (+ `Cargo.lock` when the crate version changes). Windows is the only shipped target.

### Screenshots of the app

Only to check your own work, and only from the real running app, never a stubbed harness. Start `npm run dev:app:debug` yourself in a terminal tab if it is not reachable (do not ask Angel), then `node scripts/dev/shot.mjs <name> [steps]` (no args prints usage) writes `.screenshots/<name>.png`. Lucide icons target as `svg.lucide-<name>`. Leave the app as you found it: close what you opened, never toggle fullscreen or change settings.

Demo clips: `node scripts/dev/record.mjs <name> [steps]` (`--help`); its clicks are real, so record only where they change nothing you cannot undo. What's new clips go to `src/assets/whats-new/<area>.mp4` + `<area>-poster.webp`, under about 400 KB.

## Remotes (sync vs public)

`sync` (`UnboundAngel/Ruforge-priv`) is the source of truth and default push target. `public` (`UnboundAngel/RuForge`) is downstream-only via `scripts/publish-snapshot.mjs` (never push branches to it; never pull or merge `public` into `sync`). Wire remotes with `node scripts/setup-git-remotes.mjs`. If a `sync` push fails, stop and report; do not try `public`.

Publish only with `RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs "<message>"` (release skill or Angel asks). Website-only between releases: add `--only website` (dry-run first) so unreleased app code stays private. Private-only paths: `scripts/private-only-paths.txt`.

Edit in place with the Edit/Write tools. No ad-hoc scripts, heredocs or `sed` to write or replace source: Git Bash on Windows silently drops backslashes (regexes like `/[\\/]/` break and still type-check); `scripts/` is maintainer tooling only. Never `git checkout` / `git restore` / `git reset` user work. Repair forward.

## Releases

Ship, release, push it out, and the live `updater.json` contract (version, signature, `url` tag): [`.claude/skills/release/SKILL.md`](.claude/skills/release/SKILL.md). Angel signs; snapshot publishes to public.

## Polls and notices

"From the dev" polls and notices in the bell: follow [`.claude/skills/poll/SKILL.md`](.claude/skills/poll/SKILL.md) (interview, option recommendations, sign, publish, verify). Never suggest a poll unless Angel brings it up or the finished work is a big addition (a new mode, a major feature direction); then offer once, in one line.

## Change files

Release notes are compiled from files, never from memory. Every commit that changes what a user sees or feels carries a change file in the same commit (Games-private work: `changes/games/`):

`docs/agents/release/changes/<short-name>.json` = `{"bump": "minor"|"patch", "added": ["Area: sentence"], "fixed": ["Area: sentence"]}`

- Lines are the website changelog: Angel's voice, says where to find it (Settings > Playback), no period, no file or code names, no Shorts. Polish counts (how Settings looks, menus, wording); Debugging-gated and scheduled-locked work does not.
- `bump` is `minor` for a new surface or mode, a new Settings control, or a changed default; else `patch` (`.claude/skills/release/version-bump.md`).
- `fixed` only for bugs users could hit in the last public version. Fixing your own unreleased feature edits that feature's change file instead.
- `commit and push` refuses app code with no change file. If users notice nothing (refactor, tests, dev tooling), pass `--none "<why>"`; it lands as a `Changelog: none` trailer. A `fixed` line whose files are all new since the last release is refused as a fix of unreleased work unless you pass `--fix-shipped`.
- `node scripts/changes.mjs list` shows this cycle with the suggested bump; `find <text>` searches it and the archive. At release `audit` lists app commits with neither, and `archive <ver>` moves the files into `shipped.jsonl`. Never edit `shipped.jsonl` by hand.

Refresh `STATE.md` `## Now` only if priorities moved.

## Output law

No emdashes anywhere, chat included (`text-check` blocks them in files). Terse, factual, direct; no AI tells or hedging preambles. Copy users read follows Angel's voice: [`docs/agents/angel-voice.md`](docs/agents/angel-voice.md).

A screenshot you mention in chat is a link to its file under `.screenshots/` (`[name.png](.screenshots/name.png)`), never a `%TEMP%` or backslash path or an inline embed.

## Product

The **downloader** is the wedge: reliable YouTube + local files, persistent downloads, resumability where it matters, performance. Player and library support that. Do not pivot into a general media app unless Angel widens scope. Priorities: `STATE.md` Next 3 and Open P0, plus `website/src/content/roadmap.json`.

- RuForge does not support YouTube Shorts. Filter them out; no Shorts toggles or UI.
- The title bar bell is the global notification center for every mode: downloads, channel uploads, and the future download history log. Do not build a second inbox.
- Never pause the user's Explorer video as a side effect of opening app UI over it.

## UI

Visual rules, banned patterns and house widgets (tooltips, menus, scrollbars, dialogs): `.claude/rules/design-style*.md` (load on their own when a UI file is opened) and [`.claude/skills/design/SKILL.md`](.claude/skills/design/SKILL.md). Custom over native.

Palettes: the default mode (downloads, library, player, Games) uses the user's accent on charcoal; sand gold on warm brown returns only with Settings > Appearance > Legacy colors in video player. Only a real nav mode with its own chrome gets its own palette: Music red on black, future Movies purple. Sections inside a mode (Games) never override the accent.

Music UI matches Spotify's layout as closely as the design rules allow.

Every popup, dialog, page swap and tab swap animates with the existing palette in `src/lib/overlayMotion.ts` (Games too). No cold swaps, no new curves. Page and tab swaps use `PageSwap` (`src/components/motion/PageSwap.tsx`), never a hand-rolled keyed `motion.div`. Detail: `design-style.md` section 7.

Every new key or input gesture gets a Settings > Shortcuts row in the same change. Contract: [`docs/agents/AGENT-REFERENCE.md`](docs/agents/AGENT-REFERENCE.md) > Shortcuts contract.

## Code

Comments only for why, never what (test: [`docs/agents/AGENT-REFERENCE.md`](docs/agents/AGENT-REFERENCE.md) > Comments). No css-in-js; `style={}` only for dynamic values.

Pre-push checks the files a push touches, each against a shrink-only baseline in `scripts/*-baseline*.json` that `commit and push` lowers automatically: file size per kind (`file-size-check`), blocks copied 3+ times (`dup-check`, `--report <path>` lists them), emdashes and paths compared with `===` (`text-check`), floating promises, hook deps and hand-rolled copies of house helpers like `useAutoClear`, `data-tooltip` and `PageSwap` (`lint-check`), points over the limits for cognitive complexity, nesting depth, parameters and nested callbacks, so a complex function may not grow (`complexity-check`), and dead files, exports, types and packages across the whole tree (`knip-check`). When one fails, fix the code: split the file, extract the helper, delete the export. Never raise a baseline or squeeze lines to fit; ask Angel if stuck. Plan anything with several parts as a folder module from the start (`commands/<feature>/mod.rs`, `components/<feature>/`).

### What the checks cannot see

Before calling work finished, read your `git diff` once, then each component or module you touched as a whole: copies and dead state only show at file scope.

- **Reuse before writing.** Grep for an existing helper first. Paths compare through `mediaPathKey` / `mediaPathsMatch` (`src/lib/mediaPathMatch.ts`).
- **Rule of three.** The code next to yours is not a template. The third copy of a block becomes a helper, a shared component or a data array that maps to rows, and the earlier copies move onto it. Styles too: a className run, color or shadow used a third time becomes a class or token.
- **Delete what your change orphans** that knip cannot see: state nobody reads, measuring for a size that is now fixed, props no caller passes.
- **Hot paths do no scans.** Code that runs per pointer move, per drop-zone label or accept, or per render must not loop over the library or a playlist for each item. Index once into a `Map`/`Set`, caching in a `WeakMap` keyed by the immutable array or record. Handlers that fire every frame read live values from a ref instead of re-subscribing.
- **Edge inputs on list edits.** Ask what happens if the same path arrives twice, if it is already present (including under a new path after a relink or move), and if the input is empty. Dedupe; merge, never duplicate.
- **Least privilege at the Rust boundary.** Anything a command reads from the host (drops, pickers) stays on the host behind an id; JS never passes the raw paths back. Validate in Rust, not JS. Anything that persists (scan roots, config) refuses broad targets: drive roots, the profile, temp, system folders. Filesystem walks skip symlinks and junctions plus hidden and system entries, and cap entries visited, not just results. Origin checks match the exact app origin. Do a red-team pass in proportion: when a change adds a command, an IPC message or a persisted path, check what a remote page, another app webview or a hostile file could make it do.

## Scheduled features

When Angel says a feature releases on a date ("hold it until Christmas"), it is a scheduled feature: start it with `node scripts/scheduled.mjs add <id> --unlock YYYY-MM-DD` and follow [`docs/agents/SCHEDULED.md`](docs/agents/SCHEDULED.md). Its code stays in its private folder, core reaches it only through `<ScheduledSlot>` / `invokeScheduled`, and its name appears nowhere public until `scheduled.mjs release`.

## Explorer private data

The Explorer webview can hear default-target emits. Never put private data (follows, notifications, file paths) in event payloads; send an empty ping and pull through a command (`src-tauri/src/commands/private_mailbox.rs` / `src/lib/privateMailbox.ts`).
