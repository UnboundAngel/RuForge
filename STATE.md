# RuForge: STATE

> Live cursor. Mint reads this FIRST, then `AGENTS.md`. Update LAST after user-visible app behavior that will ship. If this file and the code disagree, the code wins: fix this file forward. Never git-restore a dirty tree to match it.

Shipping version: 0.12.1 (unreleased)

Last shipped to users: 0.12.0

Last updated: 2026-12-12

Status: 0.12.0 live on GitHub and updater.json (release https://github.com/UnboundAngel/RuForge/releases/tag/v0.12.0, tag on public snapshot `205d0ee`). Version files read 0.12.0. 0.11.1 onward rechecks for updates hourly. WinGet `UnboundAngel.RuForge` is live (`winget install UnboundAngel.RuForge`). Installers carry no tools: yt-dlp and ffmpeg download on first launch. Public installers are built with `npm run build:signed` (Games included by default; `-NoGames` strips it), so Games ships free in the binary while its source stays private. From 0.6.0 on, the app checks `ruforge.app/updater.json` (Cloudflare Pages 302 to the GitHub raw file) with GitHub as the fallback; daily launch counts are in Cloudflare zone analytics filtered by path `/updater.json`. Companion still developer-gated on localhost. Local Vite binds 1430 (HMR 1431) so it does not collide with Finch on 1420. Website Astro is pinned to 4321.

Closed release notes for 0.7.0 and earlier: `docs/agents/release/versions/`. Do not paste them back into this file.

## Unreleased

Do not paste bullets here. One file per change in `docs/agents/release/changes/`; read them with `node scripts/changes.mjs list`. Rules: root `AGENTS.md` **Change files**.

## Now

0.12.1 / next: the Achievements follow-ups still open on the roadmap ("more achievements, and more ways to show them off": worldwide unlock counts, profile shelf picks, closest to unlocking, secret and seasonal achievements, share a card). Secret and seasonal ones are one-off badges, not threshold ladders: `achievementCatalog.ts` only knows six families of tiers (`FAMILY_ORDER`) and the profile shelf shows one card per family, so add a one-off achievement kind and a place for it on the page and shelf before adding any. Worldwide counts must be opt-in and anonymous and need PRIVACY.md updated in the same release (PRIVACY.md already misses `/api/poll` and `/api/react`). Popout miniplayer UI rework depends on the open bell poll. WinGet 0.12.0 bump: waits on the WINGET_TOKEN secret, then `gh workflow run winget.yml -R UnboundAngel/RuForge -f tag=v0.12.0`.

0.12.0 shipped (2026-12-12): Equalizer (presets, strength, draggable curve, Compare, player bar entry), Discord covers, artist in the member list and Watch on YouTube button, contextual Explorer bottom bar with Download, bell notifications in the island by default, background volume leveling of old files, Crossfade and Playback speed panels, Debugging updater rows merged. Drained into `docs/agents/release/versions/version-0.12.0.json`; roadmap flipped the equalizer and the Explorer download buttons to Finished.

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
4. Deferred 0.12.0 review nits: EQ gains re-solved per chain, the styledOutput waiting Set, the old notificationsInIsland key, the ExplorerWatchQueueButton timer, the musicMenuUi stranded comment, `is_file` on the main thread, bridge retry, SMTC log spam, the Discord exit hang.

## Notes (not P0)

- Now that 0.7.0+ shipped: update the winget manifest `AppsAndFeaturesEntries` `Publisher` to `UnboundAngel` (installer `bundle.publisher` now sets it).
- WinGet: `UnboundAngel.RuForge` merged in microsoft/winget-pkgs (PR 446178, 2026-11-27). `winget show` reported 0.10.0 on 2026-12-03, 0.10.0 came from an outside contributor (PR 493818). From 0.12.0 on, `.github/workflows/winget.yml` on the public repo opens the bump PR when a release is published; it needs the `WINGET_TOKEN` secret (classic PAT, public_repo + workflow) on UnboundAngel/RuForge.

- Codex stays out of app implementation by default. Use it for CI, GitHub, Cursor prompts, and review summaries. Codex chats: `docs/agents/codex/AGENTS.md`.
- SponsorBlock is integrated; master toggle on by default.
- Authorize Cleanup is shipped (`AuthorizeCleanupModal` + `delete_media_batch`). Legacy `authorize_cleanup` is unused. Do not list this as broken.
- `docs/changes.html` is not in the repo. Version graph: `docs/agents/release/versioner.html` + `docs/agents/release/versions/`.
- Companion is in tree but dev-gated (`showDebuggingSettings`). V1 is localhost only. Scope: `docs/ruforge/plans/companion-action-plan.md`.
- Release ordering learned on 0.5.0: draft the GitHub Release with the installer before the public snapshot, publish it right after, so the live `updater.json` never points at a missing asset.
