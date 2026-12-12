# Audio audit, 2026-12-07

Scope: volume leveling coverage (A), and sloppy code in audio, playback, loudness and download code (B). Read-only. Line numbers are from the working tree on 2026-12-07. Several of these files had uncommitted edits from another agent at the time (equalizer work), so lines in `musicPreview.ts`, `volumeLeveler.ts`, `usePreviewOutput.ts` and `audioAnalyserGraph.ts` may move.

Each item is marked **verified** (the code path was read end to end) or **unverified** (inferred, or depends on timing that was not checked).

## How leveling coverage works today (for reference)

- Measure: ffmpeg `ebur128`, cached in `app_cache_dir/loudness`. The key is SHA256 of the lowercased path, size and mtime seconds (`src-tauri/src/commands/loudness/mod.rs:57-66`). `.json` means a profile, `.none` means no audio. Unreadable results and errors are not cached.
- Background queue (`src-tauri/src/commands/loudness/queue.rs`): a known set (`known.json`, u64 path keys). Each full library walk calls `note_library_walk`, and only paths missing from the previous walk count as fresh and get queued. The first walk ever queues nothing; the user is offered the backlog tip instead.
- Full walks happen only on a forced reindex: startup, download finish (`downloader.rs:1563-1568`), restore from Recently deleted (`recently_deleted.rs:470`), `library_set_config` (linking roots, drops, settings), `invalidateEntries`, forced cold view mounts, playlist import, and the migrate duplicate sweep. There is no filesystem watcher.
- On demand: `get_loudness_profile` checks the cache, then measures behind one FIFO semaphore (`mod.rs:105-108`, `158-172`).
- Frontend: `loudnessProfiles.ts` keeps a 64-entry `settled` map keyed by `path.toLowerCase()`. While no profile has arrived, `levelingGainNow` returns `UNMEASURED_GAIN` (-6 dB), and returns 1 once it receives `null`.

## A. Holes in volume leveling coverage (ranked by user impact)

### A1. Closing the app mid-batch loses the queue for good (verified)
- Scenario: the user downloads 30 songs, or links a folder of 500, and closes RuForge an hour later before the idle worker gets through them. On the next launch none of the unfinished files are queued again. They play at -6 dB with a slow fade-in every time until opened once, and get properly leveled only after the on-demand measure finishes.
- Where: `queue.rs:295-303` saves the walk into `known.json` before anything is measured. `queue.rs:306-309` queues the fresh paths into `pending`, which lives only in memory. The worker (`queue.rs:356-376`) counts `Err` and `Unreadable` as done and drops them, so those are never retried either. `loudness_stop` also clears auto-queued download paths through `finish_batch`.
- Minimal fix: on each walk, queue known paths that have no cache file (an `uncached(known)` pass, which is cheap because it only stats the cache files). This replaces "fresh since the last walk" as the trigger. Alternatively, persist `pending` next to `known.json` and remove each entry only after a `.json` or `.none` is written.

### A2. Turning leveling off and back on never measures the files added in between (verified)
- Scenario: the user turns leveling off for a week, downloads 40 songs, then turns it back on. Walks still ran while it was off and added those 40 to the known set without queueing them. `loudness_set_auto(true)` only flips the flag. The backlog tip has already been shown once, and only ever fires at 50 or more files, so nothing measures them.
- Where: `queue.rs:295-309` updates known regardless of `AUTO`. `queue.rs:465` (`loudness_set_auto`) does not queue anything. `src/playback/loudness/useLevelingBacklogPrompt.ts` (one-shot `volumeLevelingBacklogAsked`, `MIN_BACKLOG` 50).
- Minimal fix: the same `uncached(library)` pass as A1, run when `loudness_set_auto(true)` flips from false. The simpler fallback is to skip updating known while `AUTO` is false.

### A3. Replace download at the same path: never measured, and the old profile keeps playing (verified)
- Scenario: the user replaces a bad rip using "Replace" on a library card. The new file lands at the same path, so the walk does not count it as fresh and the idle queue never sees it. Its cache key differs (new size and mtime), so the old profile does not hit in Rust. But the frontend `settled` map is keyed by path only, so for the rest of the session the new file plays with the old file's loudness curve, which is wrong by however much the two masters differ.
- Where: `src/replaceLibraryDownload.ts:9-15` (deletes, then `fetchEntries` without forcing). `queue.rs:284-309` treats a path as fresh only when it is new. `src/playback/loudness/loudnessProfiles.ts:17-20` keys `settled` by lowercased path only. `load()` re-fetches only when the cached value is `null`.
- Minimal fix: store `path -> (size, mtime)` in known and treat a changed pair as fresh. In the frontend, key `settled` by `path|size|mtime` (`MediaFile` already carries size and mtime), or clear the entry for a path when `upsertGalleryMediaFile` replaces it.

### A4. A transient failure plays at full unleveled volume, louder than "unmeasured" (verified)
- Scenario: the file is still locked by the downloader or antivirus, ffmpeg hiccups, or ffmpeg is not installed yet. `get_loudness_profile` returns `None`, the same value it returns for "no audio stream". The leveler then treats the song as having no audio, sets gain 1 and jumps up from the -6 dB hold. This is the loudest possible outcome for exactly the files that most need leveling.
- Where: `src-tauri/src/commands/loudness/mod.rs:170` (`_ => None` folds `NoAudio`, `Unreadable` and `Err` together). `src/playback/loudness/volumeLeveler.ts:76-79` (`null` sets the curve to null). `loudnessProfiles.ts:75` (`levelingGainNow` returns 1 for `null`).
- Minimal fix: return a tagged result (`{ kind: "none" }` vs `{ kind: "unavailable" }`). On `unavailable`, keep the profile `undefined` so `UNMEASURED_GAIN` stays in effect, and do not settle it, so the next play retries.

### A5. A library that existed before ffmpeg arrived never gets measured (verified for the error path; first-run ordering unverified)
- Scenario: on a fresh install the startup walk can happen before the ffmpeg download finishes. `tool_command` returns `Err`, the worker drops every file in milliseconds, and known already holds them all. Nothing re-queues them when ffmpeg lands.
- Where: `src-tauri/src/tools/mod.rs:30-33`. `queue.rs:356-376` (worker drops `Err`).
- Minimal fix: when the worker gets `Err` from a missing tool, stop the batch and put the path back. When the ffmpeg install completes, run the A1 `uncached` pass.

### A6. Moving, renaming or migrating the library re-measures everything and orphans the old cache (verified)
- Scenario: the user changes the output folder and migrates. Every file now has a new path, so every cache key misses and the queue starts hours of ffmpeg work on files it already measured. The old entries stay on disk forever, because nothing prunes the cache folder.
- Where: `mod.rs:57-66` (the path is in the key). `src-tauri/src/commands/migrate.rs:111-143` (rename or copy; mtime is kept, so only the path changes). No pruning anywhere in `commands/loudness/`.
- Minimal fix: key by size, mtime and a small content hash (first and last 64 KB) instead of the path. Add a prune pass to the queue's idle time that deletes cache files whose keys are not in the current library.

### A7. Fast skipping leaves the current song at -6 dB for seconds (verified for the code path; impact size unverified)
- Scenario: the user skips five songs quickly. Each skip, plus the next-track prefetch, queues a full decode on the single FIFO gate with no way to cancel. The song the user settles on waits behind the ones already skipped. The background worker can also decode the same file at the same time.
- Where: `mod.rs:105-108` (one semaphore), `mod.rs:166` (measure under the gate). `useMusicPlayback.ts:755-756` (prefetch per load).
- Minimal fix: a per-path in-flight map shared by on-demand and background, so a second request awaits the first. Have on-demand take a LIFO slot, or give each request a generation number so superseded ones bail out before decoding.

### A8. Files copied into a library folder while the app runs wait for the next forced walk (verified)
- Scenario: the user drags 20 songs into the Music folder in Explorer. They show up only after the next forced reindex (download finish, settings change, restart), and only then get queued. The module doc says they are measured "on their own", which overclaims.
- Where: `queue.rs:2-3` (doc). There is no watcher in `src-tauri/src/library/`.
- Minimal fix: fix the doc now. A watcher is listed as an idea below, not a fix.

### A9. Leveling off still queues the startup walk (unverified, timing)
- Scenario: `AUTO` defaults to true in Rust until the frontend calls `loudness_set_auto(false)` from `startMainVolumeLeveler` (`volumeLeveler.ts:213-227`). If the startup walk finishes first, fresh files get measured even though the user turned leveling off. The cost is CPU only.
- Where: `queue.rs` `AUTO` static, `volumeLeveler.ts:221`.
- Minimal fix: persist the auto flag on the Rust side, or default it to false and let the frontend turn it on.

### A10. A walk during a download can measure intermediate files (unverified, timing; low)
- Scenario: with parallel downloads on (the default is 1, see `src/types.ts:109`), a walk triggered by another job's finish can see `X.f137.mp4` or a complete `X.webm` before audio extraction. Those get queued and measured, which wastes ffmpeg time and leaves dead cache files.
- Where: `src-tauri/src/commands/gallery.rs:209-228` (`is_walkable_media_file` skips only stranded `.temp` merges).
- Minimal fix: also skip yt-dlp format fragments (`.f<digits>.`) and any path a running download job owns.

Minor (verified): `note_library_walk` receives entries before `retain_existing_media_entries` runs (`library_state.rs:566` vs `353`), so files deleted between the walk and the filter can enter known.

## B. Sloppy code (ranked by user impact, then size)

| # | Where | Problem | Refactor | Saves |
|---|---|---|---|---|
| B1 | `src/components/music/useMusicPlayback.ts:348-363`, `465`, `1040`, `1198` | Runs `.some`, `.findIndex` and `.find` over `libraryAudio`, `folderAudioPlaylist` and `effectivePlaylist` with `f.path === path` on every render and every resolve. This is a hot-path scan, and the raw path compare misses case and slash variants. | Build one `Map<mediaPathKey, index>` per playlist array, cached in a `WeakMap` keyed by the array (`indexByPathKey(list)` in `src/lib/mediaPathMatch.ts`), and look up with `mediaPathKey`. | about 10, plus removes O(n) work per render |
| B2 | `src/components/music/useMusicPlayback.ts` (1378 lines, hook limit 400, baselined) | The crossfade engine (`runRampFrame`, `peekNextForCrossfade`, `commitCrossfade`, `armOrTickCrossfade`, about 420-675), the volume ramp (`rampPrimaryVolume`, 231-253) and resume handling all live in one hook. | Split into `useMusicCrossfade.ts` (ramp, arm, commit), `useMusicVolumeRamp.ts`, and keep load and resume in the main hook. | about 0 net; brings the file under baseline |
| B3 | `src/playback/loudness/loudnessProfiles.ts:20` | `keyOf = path.toLowerCase()` is a local copy of path keying, so a forward-slash and a back-slash spelling of the same file get two entries and two fetches. | Use `mediaPathKey` from `src/lib/mediaPathMatch.ts`. Same issue at `src/components/music/musicLibrarySearch.ts:37`. | 2 |
| B4 | `src/components/music/musicPreview.ts:124` | Repeats the leveled gain formula `Math.min(1, uiVolumeToGain(volume) * level)` that already lives in `mediaOutputGain` (`src/applyMediaOutputState.ts:14-18`). Preview leveling bypasses the `levelGains` map, so the two paths can drift (for example if the cap or taper changes). | Export `leveledOutputGain(ui, level)` from `applyMediaOutputState.ts`, used by both `mediaOutputGain` and the preview. | 1-2, mainly removes drift risk |
| B5 | `loudnessProfiles.ts:22-26`, `musicPreview.ts:39-44`, `feedPreview.ts:41`, `achievementTextures.ts:294`, `localImageSrc.ts:37`, `musicExplorePlaylistCache.ts:42` | Six copies of the same insertion-order Map LRU (`delete`, `set`, evict the first key). | `lruSet(map, key, value, cap)` in `src/lib/lruMap.ts`. | about 20 |
| B6 | `src-tauri/src/commands/loudness/queue.rs:408-435` (`counted_status`, clone at 411) | Clones the whole library entry Vec on every status call, and the Settings popover asks for status on every per-file progress event. | Count under the read lock, or cache the uncached count and update it as each file finishes. | about 5, and removes an O(library) allocation per measured file |
| B7 | `queue.rs:227-230` vs `mod.rs:60-64` | Two copies of the path hashing (`path_key` and the first half of `cache_stem`). | One `fn path_digest(path) -> [u8; 32]` in `mod.rs`, used by both. | about 5 |
| B8 | `src/playback/loudness/volumeLeveler.ts:182` and `221` | Two separate store subscriptions both watch `volumeLeveling`. | Merge into one subscription inside `startMainVolumeLeveler`. | about 6 |
| B9 | `useLevelingBacklogPrompt.ts:7-12` and `src/components/settings/VolumeLevelingMeasurePopover.tsx:9-16` | `LibraryStatus` is declared twice. `PAUSE_SEC` 0.15 mirrors the Rust constant by hand. | Export the type from `src/playback/loudness/loudnessStatus.ts`. Have Rust return the pause in the status payload. | about 8 |
| B10 | `musicPreview.ts:146-166` (`fadeOutAndDrop`), `useMusicPlayback.ts:231-253` (`rampPrimaryVolume`) | Each has its own rAF linear volume ease next to the ramp in `musicPreview.ts:100-109`. | `rafEase(from, to, ms, onFrame, onDone)` in `src/playback/rafEase.ts`. | about 20 |
| B11 | `src-tauri/src/commands/media_engine_cmd.rs` | `media_engine_start_download` and `media_engine_inspect` have no TS callers (grep of `src/` and `website/`). The download path there also skips the reindex, so if it were ever wired up its files would miss leveling. | Delete both commands and their registration. | about 60 (unverified count; file not line-counted) |
| B12 | `src/components/music-mini/useMusicMiniPlayback.ts` (699 lines, hook limit 400, baselined) | Over the cap. Not read in depth in this audit. | Split when next touched (unverified which parts). | n/a |

### Resolutions (same day)

- A1, A2, A5, A9: while leveling is on, Rust queues every uncached library file after each walk, when leveling is switched on, and when ffmpeg finishes installing (`queue_uncached` in `queue.rs`). The one-time backlog tip (`useLevelingBacklogPrompt`) is retired; nothing is left for it to offer. Stop sticks for the files that existed when it was pressed; files added later are still measured. Measure or toggling leveling clears it.
- A3: `forgetLoudnessProfiles` on replace; the Rust cache keys on content, so the new file misses.
- A4: `get_loudness_profile` returns `Err("unavailable")`; the frontend keeps `UNMEASURED_GAIN` and retries 3 times, 10 s apart.
- A6: cache keyed on size, mtime and a head/tail hash (`cache.rs`), not the path; old path-keyed entries are renamed on first hit.
- A7: play requests supersede older ones in Rust (`PLAY_GEN`); prefetches pass `prefetch: true` and never supersede, and a play never joins a prefetch in flight.
- A8: not fixed. Needs a folder watcher (see Ideas).
- A10: yt-dlp intermediates are skipped by the queue.
- B1, B3, B4, B5, B6, B7, B9, B11: done as proposed. B9 needed no shared type once the tip was gone; the popover reads `pauseSec` from the payload.
- B8: kept. The leveler's subscription follows the mode per attached element (main and pop-out); the second one only mirrors it to Rust.
- B10: not applicable. `fadeOutAndDrop` and `rampPrimaryVolume` differ enough (tail gain, per-element targets) that a shared helper fit one caller.
- B2, B12: open. Split when next touched.

Checked and fine: `src/playback/loudness/usePreviewOutput.ts`; music meta enrichment writes sidecars and cover jpgs only, never the audio file (`downloader.rs:1494-1520`), so it does not invalidate the loudness cache.

Not examined: `src/audioAnalyserGraph.ts` (another agent is editing it), `playbackMediaElement.ts`, `useMusicPlayback.ts` past line 900, `download_queue_file/`, `media.rs`.

## Ideas (not fixes)

- A folder watcher (`notify` crate) on the scan roots that debounces and runs a light walk, so files copied in from Explorer get indexed and leveled within seconds.
- A "Measuring N songs" row in the bell while the idle queue has work, with a pause button.
- Measure during download: run `ebur128` on the final file in the post-process step while it is still hot in the disk cache, and write the loudness cache before the library sees the file.
