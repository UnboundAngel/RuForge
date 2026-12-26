# Rust test harnesses

`cargo test` on the app crate crashes on Windows (STATUS_ENTRYPOINT_NOT_FOUND), so these small crates compile app modules through `#[path]` with stub dependencies and run their tests on their own. Each is its own workspace, separate from `src-tauri`.

| Crate | Covers |
| --- | --- |
| `child-job/` | `child_job.rs`: kill-on-close job objects, timeouts, force-killed owners, long and detached runs |
| `listen-log/` | `music_listen_log.rs`, `music_playlists.rs`, `capability_audit.rs` (with a `tauri` stub) |
| `activity-log/` | `activity_log.rs`, `activity_stats.rs`, `music_playlists.rs` (write_atomic): monthly JSONL, rollups, milestones, label gate |
| `game-match/` | `games/game_match.rs`: game exe and window title matching for game detection |
| `discord-activity/` | `discord_rpc/activity.rs` and `worker.rs` (fake pipe): Discord presence payload checks, send budget, stale clear, dead-pipe reconnect, cover hold |
| `source-tag/` | `library/source_tag.rs`: download source detection (youtube, youtube_music, x, extractor key, local, unknown) |
| `download-job-manager/` | `download_job_manager.rs`: pause flags, pending claims, stop-all (stubs `CommandChild` and the process-tree kill) |
| `download-artifacts/` | `download_artifacts.rs`; `src/lib.rs` carries a copy of `strip_ytdlp_stream_suffix` from `commands/gallery.rs`, so keep the two in step |
| `playlist-import-cli/` | `playlist_import_cli/` args, validate, report, staging, user_path: `ruforge --import` options, the format check against `docs/ruforge/playlist-import-sample.json`, every outcome ending in a `Hint:` line (and one JSON doc with `hint` under `--json`), exit codes, user PATH text edits, staged-file refusals. The Win32 and Tauri parts need a live Windows run |
| `dev-captures/` | `commands/dev_captures/names.rs`, `store.rs` and `edit.rs`: name and batch id checks (red-team cases), PNG body and caller gate, trash, restore, originals, marks, copy save, revert |
| `cover-bars/` | `cover_bars.rs`: baked black bar detection and cropping for cover thumbnails |

Run with `cd src-tauri/test-harness/<crate> && cargo test`.
