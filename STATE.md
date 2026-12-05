# RuForge: STATE

> Live cursor. Mint reads this FIRST, then `AGENTS.md`. Update LAST after user-visible app behavior that will ship. If this file and the code disagree, the code wins: fix this file forward. Never git-restore a dirty tree to match it.

Shipping version: 0.11.2 (unreleased)

Last shipped to users: 0.11.1

Last updated: 2026-12-05 (0.11.1 released)

Status: 0.11.1 live on GitHub and updater.json (release https://github.com/UnboundAngel/RuForge/releases/tag/v0.11.1, tag on public snapshot `a14f8a3`). Version files read 0.11.1. 0.11.0 only checked for updates at launch, so tray users on it see 0.11.1 after a restart or a manual check (bell notice `update-check-fix` tells them); 0.11.1 onward rechecks hourly. WinGet `UnboundAngel.RuForge` is live (`winget install UnboundAngel.RuForge`). Installers carry no tools: yt-dlp and ffmpeg download on first launch. Public installers are built with `npm run build:signed` (Games included by default; `-NoGames` strips it), so Games ships free in the binary while its source stays private. From 0.6.0 on, the app checks `ruforge.app/updater.json` (Cloudflare Pages 302 to the GitHub raw file) with GitHub as the fallback; daily launch counts are in Cloudflare zone analytics filtered by path `/updater.json`. Companion still developer-gated on localhost. Local Vite binds 1430 (HMR 1431) so it does not collide with Finch on 1420. Website Astro is pinned to 4321.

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

Nothing in flight for 0.11.2 yet. Follow-ups from 0.11.1: clicking a bell achievement banner to open the Achievements page (not built; bell rows also render in the island webview), and the WinGet manifest bump for 0.11.1.

0.11.1 shipped (Christmas update, 2026-12-05): Achievements (33 tiers with card, banner and emblem art; bell banners, Music profile shelf, full page with card backs), background update checks (hourly, after failures, on network return and window focus), From the dev feed every 15 min, tray quit and startup fixes, desktop island focus, rewritten settings tooltips, bug-report batch. Drained into `docs/agents/release/versions/version-0.11.1.json`; roadmap flipped "real art for every achievement you unlock in the bell" to Finished.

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
- WinGet: `UnboundAngel.RuForge` merged in microsoft/winget-pkgs (PR 446178, 2026-11-27). `winget show` reported 0.10.0 on 2026-12-03, so each release needs a manifest version bump PR (or `wingetcreate update`) for the new installer; 0.11.1 still needs one.

- Codex stays out of app implementation by default. Use it for CI, GitHub, Cursor prompts, and review summaries. Codex chats: `docs/agents/codex/AGENTS.md`.
- SponsorBlock is integrated; master toggle on by default.
- Authorize Cleanup is shipped (`AuthorizeCleanupModal` + `delete_media_batch`). Legacy `authorize_cleanup` is unused. Do not list this as broken.
- `docs/changes.html` is not in the repo. Version graph: `docs/agents/release/versioner.html` + `docs/agents/release/versions/`.
- Companion is in tree but dev-gated (`showDebuggingSettings`). V1 is localhost only. Scope: `docs/ruforge/plans/companion-action-plan.md`.
- Release ordering learned on 0.5.0: draft the GitHub Release with the installer before the public snapshot, publish it right after, so the live `updater.json` never points at a missing asset.
