---
name: ruforge-release
description: >-
  Ordered RuForge public release ritual: pre-flight, scope and version, update
  notes plus What's new, onboarding and website unified, signed NSIS, commit to
  main, public snapshot, gh release, STATE and roadmap roll, live verify. Use
  when Angel says ship, release, push it out, or when work is updater.json, gh
  release, WinGet, or a version bump for users.
---

# RuForge release

Steps run **in order**. Never skip, reorder or parallelize. A failed step stops the release; report it, never call a partial release a success.

- **Branch:** all release commits go to `main`. Not on `main`: stop. No feature branch, no git surgery on a dirty tree; ask Angel.
- **Roles:** Angel runs the signed build and approves the notes. Mint owns everything else.
- **Held release** (cut now, ship later): follow [`held-release.md`](held-release.md) instead of steps 8-9.
- Unreleased lives in `docs/agents/release/shipped.jsonl`, filtered by `STATE.md` `Shipping version`. Read it with `node scripts/shipped.mjs list`, never by opening the file.

## 1. Pre-flight

All must pass before anything else:

- `git fetch sync main`; `main` equals `sync/main` or is ahead of it only with Angel's work. Tree is clean apart from work Angel says ships.
- `npx tsc --noEmit -p .` passes.
- `npx vitest run` passes. A file that fails only on a hook timeout gets rerun alone (`npx vitest run <file>`); passing alone counts as flaky, name it in the report.
- `node scripts/file-size-check.mjs` passes.

## 2. Scope and version

- Every `held for v<x>` note in `STATE.md` (Now, Next 3) and in shipped rows: confirm the work is really in the code. Angel's word beats a failed grep; ask before calling something missing.
- `git branch -r --no-merged sync/main` and list the `feat/*` ones to Angel. Anything he expects in this release must be merged first.
- Drop anything Debugging-gated, scheduled-locked (`scripts/scheduled.mjs`) or Games-private from the public scope.
- Pick the bump with [`.cursor/rules/version-bump.mdc`](../../rules/version-bump.mdc). Never default to patch +1: one MINOR trigger (a new Settings control counts) means minor with patch 0.

## 3. Notes (Angel approves before the build)

Draft `updater.json` `notes`: a JSON string holding `{ notes, additions[], fixes[] }`. `notes` is a short markdown teaser of `- **Area**: line` bullets; each label becomes a What's new tile. Then show the draft to Angel and wait for his OK. Notes never change after the signed build without a rebuild discussion.

Hygiene, every line:

- Voice per [`docs/agents/angel-voice.md`](../../../docs/agents/angel-voice.md): talks to the user, plain words, says where to find it (Settings > Playback).
- No emdashes. No Shorts. No internal names, file paths, flags or ticket numbers.
- Fixes list only bugs users could hit in the last public version. A bug introduced and fixed between releases is not a fix.
- The `notes` string parses as JSON and the outer file still parses.
- Each teaser label matches a key in `AREAS` (`src/components/whats-new/areas.tsx`, lowercased) or gets one added in step 4.

## 4. Every feature lands everywhere, under one name

Pick one user-facing name per feature and use it on every surface: teaser label, What's new tile, onboarding step, `website/src/content/features.json`, the roadmap entry and the generated changelog. For each addition:

- **Deep link.** Its `AREAS` entry has a `go` that opens the page the feature lives on and a `cta` naming it. If that page scrolls, `go` also smooth-scrolls the feature into view: the feature's element carries a `data-tip-anchor` (the marker tips use; Settings rows take `anchor="<id>"` on `SettingItem`), and `go` calls `revealAnchor("<id>")` from `src/components/whats-new/revealAnchor.ts` right after navigating (smooth scroll to center once it mounts, instant under reduced motion). A tile with no `go` is allowed only when the feature has no page (the island).
- **Onboarding.** Decide per feature and write the decision in the report:
  - Seen once and obvious: nothing.
  - Easier shown than told: a What's new clip, `src/assets/whats-new/<area-slug>.mp4` + `<area-slug>-poster.webp` (auto-attached by slug; Angel's captures go through `node scripts/dev/whats-new-clip.mjs`, agent captures through `scripts/dev/record.mjs`; under 400 KB, about 1280 wide).
  - Needs doing to learn (a gesture, a multi-step flow): an onboarding step in `src/lib/onboardingSteps.ts` with `introducedIn` = this version. Contract: `docs/agents/AGENT-REFERENCE.md`. Missing and warranted: ask Angel.
- **Shortcuts.** Every new key or gesture has its Settings > Shortcuts row.
- **Website.** Run the content pass in [`website-content.md`](website-content.md) now, so the snapshot in step 8 carries it.

## 5. Bump versions

`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` `[package] version`, plus `Cargo.lock` for the crate. All three match. Set `updater.json` `version` and `url` (`.../releases/download/v<semver>/RuForge_<semver>_x64-setup.exe`); leave `signature` empty.

## 6. Signed build (Angel only)

Start `npm run build:signed` in a Terminal tab titled "signed build" and link it (no terminal tool: give the command in a code block). It includes Games by default, which every public installer needs; never pass `-NoGames` for a release. Angel types the signing password; never ask for it, read it or store it. Wait for Angel to say it finished.

Upgrade check: Angel runs the new installer over his installed public version and opens the app once. Playlists, Liked Songs, settings, stats and the queue must survive. A loss stops the release.

## 7. Finish `updater.json` and website assets

- `signature` = the **contents** of `src-tauri/target/release/bundle/nsis/RuForge_<semver>_x64-setup.exe.sig`, never a path. Set `pub_date`.
- `npm run prep:website-release` writes `website/src/content/releases/v<x-y-z>.md`, copies the installer to `website/public/releases/` and builds the site. Never hand-edit a version string on the site; it reads `updater.json`.

## 8. Commit, GitHub Release, snapshot

Order matters: the live `updater.json` must never point at a missing asset.

1. Commit everything (version files, `updater.json`, step 4 and 7 output, unreleased code) and push to `sync` `main`.
2. `gh release create v<semver> --draft -R UnboundAngel/RuForge` with the NSIS `.exe`. No `.sig` files.
3. Snapshot: `node scripts/setup-git-remotes.mjs`, `git fetch sync main`, `git fetch public main`, `node scripts/publish-snapshot.mjs --dry-run`, then `RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs "Release: v<semver>"`. Record the snapshot hash. Never `git push public`.
4. `gh release edit v<semver> -R UnboundAngel/RuForge --target <snapshot sha> --draft=false`.

## 9. Roll the record and republish

- `docs/agents/release/versions/version-<semver>.json` and its row in `docs/agents/release/versioner.html` ([`CHANGELOG-AUTHORING.md`](../../../docs/agents/release/CHANGELOG-AUTHORING.md); read it here only).
- `STATE.md`: `Last shipped to users` = this version, `Shipping version` = next, refresh Status, Now, Next 3, Open P0, `Last updated`. `shipped.jsonl` stays as is.
- `website/src/content/roadmap.json`: every `"roadmapStatus": "unreleased"` entry this release covers flips to `"status": "Finished"` and loses `roadmapStatus`. List each flip, or write "No roadmap entries to flip."
- Commit to `sync` `main`, dry-run the snapshot (only `STATE.md`, `docs/`, `website/` may appear; app code means stop and ask), then `RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs "Release: v<semver> website and roadmap"`. The roadmap's "coming in vX" label reads `Shipping version` at build time, which is why this second snapshot exists.

## 10. HARD BLOCK: live verify

- `https://raw.githubusercontent.com/UnboundAngel/RuForge/main/updater.json` parses, `version` is this release, `platforms.windows-x86_64.signature` is long base64.
- The GitHub Release asset name equals the `updater.json` `url` filename.
- `node scripts/verify-website-release.mjs --wait 600` passes every row.

Any failure means the release failed. Committed is not live.

**Rollback** (live `updater.json` broken: bad signature, missing asset, crash on launch): on `sync` `main`, restore `updater.json` to the previous release's content, commit, snapshot with `"Rollback: updater.json to v<prev>"`, verify it is live. Users who already updated keep the new build; tell Angel which fix release they need.

## 11. Report

Version and why, pre-flight result (flaky files named), sync commit and snapshot hashes, GitHub Release URL, live version, website check result, roadmap flips, website files touched, per-feature onboarding decision, anything left for Angel.

WinGet: if `UnboundAngel.RuForge` is merged in `microsoft/winget-pkgs` (see `STATE.md` Notes), remind Angel the manifest needs a version bump PR. While the first PR is still in review, write "WinGet: first PR still in review".

## Sneak peek (optional, never part of the release)

Only for work that is **not** in this release and has something real to show (a branch, a finished design). Propose it to Angel with what it would show; build nothing until he says yes. Never tease a feature this release already ships.
