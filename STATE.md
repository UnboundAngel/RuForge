# RuForge: STATE

> Live cursor. Mint reads this FIRST, then `AGENTS.md`. Update LAST after user-visible app behavior that will ship. If this file and the code disagree, the code wins: fix this file forward. Never git-restore a dirty tree to match it.

Shipping version: 0.11.1 (unreleased)

Last shipped to users: 0.11.0

Last updated: 2026-12-04 (Unreleased log)

Status: 0.11.0 live on GitHub and updater.json (release https://github.com/UnboundAngel/RuForge/releases/tag/v0.11.0, tag on public snapshot `60c0085`). Shipped log entries tagged `"v":"0.10.1"` went out as 0.11.0. Version files read 0.11.0. WinGet `UnboundAngel.RuForge` is live (`winget install UnboundAngel.RuForge`). Installers carry no tools: yt-dlp and ffmpeg download on first launch. Public installers are built with `npm run build:signed` (Games included by default; `-NoGames` strips it), so Games ships free in the binary while its source stays private. From 0.6.0 on, the app checks `ruforge.app/updater.json` (Cloudflare Pages 302 to the GitHub raw file) with GitHub as the fallback; daily launch counts are in Cloudflare zone analytics filtered by path `/updater.json`. Companion still developer-gated on localhost. Local Vite binds 1430 (HMR 1431) so it does not collide with Finch on 1420. Website Astro is pinned to 4321.

Closed release notes for 0.7.0 and earlier: `docs/agents/release/versions/`. Do not paste them back into this file.

## Unreleased

Do not paste bullets here. Log: `docs/agents/release/shipped.jsonl`.

Write `.shipped-entry.txt` (line 1: `Area: sentence.` then optional file lines), then:

```
node scripts/shipped.mjs add
node scripts/shipped.mjs amend
node scripts/shipped.mjs find keyword
node scripts/shipped.mjs list
```

Rules: root `AGENTS.md` → **How to log Unreleased**.

## Now

Saturday Christmas update (2026-12-05) ships as 0.11.1. Teased in the "From the dev" bell notice (`e8202d59`); the spoiler image (card fan, rarity labels dropped) is `docs/ruforge/design/achievements/promo/spoiler.html`.

- Headline: Achievements. 33 tiers across downloads, listening, watch time, data pulled, streaks and imported playlists (ids match `milestones.rs`), each with card, banner and emblem art ported from the promo (`src/components/achievements/`, `src/styles/achievements.css`). They show as banners in the bell, as a best-per-category shelf on the Music profile, and on a full Achievements page under the profile (tier ladders, progress to next). Promo, art source and screenshots: `docs/ruforge/design/achievements/` (private). The What's new sneak peek reactions (`/api/react` on the poll D1 tables) shipped with 0.11.0.
- Also in it (13 shipped-log entries, `node scripts/shipped.mjs list`): System Tray and Launch at startup apply on launch, so X fully quits with the tray off even while music plays (Ruforge-priv#14, closed); Launch at startup follows Task Manager's Startup apps; dev builds no longer register for startup; desktop island no longer steals focus while collapsed; the in-app island's click-out backdrop stops at the title bar so minimize and close keep hover while it is expanded; settings tooltips cut back in Angel's voice; profile button opens the Music profile on the first click; bug-report batch (storage bar refresh, dropped links load like pastes, bell text marquee, offline feed thumbnails, comments notch, login spinner, auto-hide chrome over maximize); creator page double menu.
- Still to do: clicking a bell banner to open the Achievements page (not built; bell rows also render in the island webview). Release prep not started: version files still read 0.11.0, no 0.11.1 updater notes or What's new draft yet, WinGet manifest bump after the release.
- Angel is editing it on his laptop before release; do not start release steps until he says ship it.

0.11.0 shipped: Volume leveling (Smooth or Per file, background leveling of old files), Music drag and drop (File Explorer drops, albums and artists onto playlists, queue and player bar drops, reorder and merge playlists, covers), faster library, slimmer island, add-to-last-playlist key. Drained into `docs/agents/release/versions/version-0.11.0.json`; roadmap flipped "the library loads quicker as it grows", "volume leveling" and "install and update with WinGet" to Finished. The creator page duplicate right-click menu fix landed after the 0.11.0 build and ships in 0.11.1.
Rust tests the app crate cannot run (`cargo test` crashes with STATUS_ENTRYPOINT_NOT_FOUND) live in `src-tauri/test-harness/`; see its README.
Unlanded July companion work (log.rs, trace_log.rs, routes.rs) was a local stash; backed up to sync branch `backup/companion-stash-2026-07-03`, not merged.
Linux: local `tauri dev` only (asset scopes + `src/platformPaths.ts`). Not a shipped target. Windows dev: `npm run dev:app` (Vite on 1430). Website: `npm run dev` in `website/` (Astro on 4321).

## Open P0 (blocks release)

None.

## Next 3 (priority order)

1. Download history log in the title bar bell (roadmap "a history of everything you've downloaded").
2. Playlist import Phase 2 CLI entry (`feat/playlist-import-cli`).
3. Window drag bug (Ruforge-priv#10), then clear the 0.7.0 build warnings (unused `NamedCount` re-export, `third_party_browser_args` in `hardware_acceleration.rs`).

## Notes (not P0)

- Now that 0.7.0+ shipped: update the winget manifest `AppsAndFeaturesEntries` `Publisher` to `UnboundAngel` (installer `bundle.publisher` now sets it).
- WinGet: `UnboundAngel.RuForge` merged in microsoft/winget-pkgs (PR 446178, 2026-11-27). `winget show` reported 0.10.0 on 2026-12-03, so each release needs a manifest version bump PR (or `wingetcreate update`) for the new installer.

- Codex stays out of app implementation by default. Use it for CI, GitHub, Cursor prompts, and review summaries. Codex chats: `docs/agents/codex/AGENTS.md`.
- SponsorBlock is integrated; master toggle on by default.
- Authorize Cleanup is shipped (`AuthorizeCleanupModal` + `delete_media_batch`). Legacy `authorize_cleanup` is unused. Do not list this as broken.
- `docs/changes.html` is not in the repo. Version graph: `docs/agents/release/versioner.html` + `docs/agents/release/versions/`.
- Companion is in tree but dev-gated (`showDebuggingSettings`). V1 is localhost only. Scope: `docs/ruforge/plans/companion-action-plan.md`.
- Release ordering learned on 0.5.0: draft the GitHub Release with the installer before the public snapshot, publish it right after, so the live `updater.json` never points at a missing asset.
