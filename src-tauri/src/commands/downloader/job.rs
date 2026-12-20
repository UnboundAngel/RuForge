use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::SystemTime;

use tauri::{AppHandle, Emitter, Manager, State};

use crate::download_job_manager::{kill_ytdlp_tree, DownloadJobManager};
use crate::media_engine_adapter::{auth_from_download_options, MediaEngineState};
use media_engine::{
    progress::ProgressTracker,
    url::validate_http_url,
    ytdlp_args::{build_download_args, effective_filename_template, insert_options_before_urls},
    validated_choices_from_options,
};

use crate::commands::download_failure::format_download_job_failure;
use crate::commands::musicmeta::find_recent_audio_files;
use crate::download_artifacts::{trash_job_files, JobArtifacts};

use super::comments::spawn_comments_sidecar_for_single_video;
use super::post_download::{
    escape_output_template, log_post_download_files_written, post_download_diag_listing_root,
    printed_paths_file, resolve_finished_download_output_path, spawn_scrub_previews_for_recent_videos,
    take_printed_paths, trash_partial_extractions,
};
use super::{
    browser_cookie_arg_for_auth, download_options_without_cookies,
    ytdlp_download_options_with_ruforge_export, ytdlp_has_configured_cookie_source,
    DownloadJobFinishedPayload, DownloadOptions, ProgressPayload,
};

#[tauri::command]
pub async fn start_download_job(
    app: AppHandle,
    _engine_state: State<'_, MediaEngineState>,
    manager: State<'_, DownloadJobManager>,
    job_id: String,
    url: String,
    mut options: DownloadOptions,
    resume: bool,
) -> Result<(), String> {
    validate_http_url(&url).map_err(|e| e.message)?;
    manager.try_claim_active_job(&job_id)?;

    // Internal cookies must be CookieManager-exported before any yt-dlp spawn.
    // Never pass chrome:<live WebView2 profile> via --cookies-from-browser for inspect:
    // the open explorer profile locks the DB and yt-dlp can hang with no progress.
    let cookie_fallback = if ytdlp_has_configured_cookie_source(
        options.browser_cookies.as_deref(),
        options.cookie_file.as_deref(),
    ) {
        Some(options.clone())
    } else {
        None
    };

    let (auth_options, cookie_export_guard) =
        if options.browser_cookies.as_deref() == Some("ruforge") {
            match ytdlp_download_options_with_ruforge_export(&app, &options).await {
                Ok(pair) => pair,
                Err(e) => {
                    manager.release_claim_if_pending(&job_id)?;
                    return Err(e);
                }
            }
        } else if ytdlp_has_configured_cookie_source(
            options.browser_cookies.as_deref(),
            options.cookie_file.as_deref(),
        ) {
            (options.clone(), None)
        } else {
            (download_options_without_cookies(&options), None)
        };

    let browser_arg = match auth_options.browser_cookies.as_deref() {
        Some("ruforge") => None,
        browser => {
            match browser_cookie_arg_for_auth(&app, browser, auth_options.cookie_file.as_deref()) {
                Ok(arg) => arg,
                Err(e) => {
                    manager.release_claim_if_pending(&job_id)?;
                    return Err(e);
                }
            }
        }
    };

    // Do not re-run dual format inspect here. Hydrate already called get_video_info;
    // a second simulate pair was hanging after yt-dlp exited (no transfer spawn).
    // Filename template uses playlist_output_folder from options when present.
    let download_options = auth_options;

    let choices = validated_choices_from_options(
        &download_options.format,
        download_options.audio_only,
        &download_options.audio_format,
        &download_options.sub_langs,
    )
    .map_err(|e| {
        let _ = manager.release_claim_if_pending(&job_id);
        e.message
    })?;

    let paths = crate::commands::download_paths::download_paths(&options);

    let filename_template_eff = effective_filename_template(
        &serde_json::Value::Null,
        &options.filename_template,
        &choices,
        &paths,
    );

    let output_dir = options.output_dir.trim().to_string();
    if output_dir.is_empty() {
        manager.release_claim_if_pending(&job_id)?;
        return Err("Failed to create output directory: path is empty".into());
    }
    options.output_dir = output_dir.clone();
    if let Err(e) = crate::library::path_access::allow_path(&app, &output_dir) {
        manager.release_claim_if_pending(&job_id)?;
        return Err(format!("Download folder \"{output_dir}\" is not allowed: {e}"));
    }
    if let Err(e) = std::fs::create_dir_all(&output_dir) {
        manager.release_claim_if_pending(&job_id)?;
        return Err(format!(
            "Failed to create output directory \"{}\": {}",
            output_dir, e
        ));
    }

    let download_auth = if download_options.browser_cookies.is_some()
        || download_options.cookie_file.is_some()
    {
        let auth = if let Some(ref export) = cookie_export_guard {
            auth_from_download_options(None, Some(&export.path().display().to_string()), None)
        } else {
            auth_from_download_options(
                download_options.browser_cookies.as_deref(),
                download_options.cookie_file.as_deref(),
                browser_arg,
            )
        };
        match auth {
            Ok(a) => a,
            Err(e) => {
                manager.release_claim_if_pending(&job_id)?;
                return Err(e);
            }
        }
    } else {
        None
    };

    let args = match build_download_args(
        &url,
        &choices,
        &output_dir,
        &filename_template_eff,
        resume,
        download_auth.as_ref(),
        crate::deno_binary::resolved_deno_path_if_present(&app).as_deref(),
    ) {
        Ok(a) => a,
        Err(e) => {
            manager.release_claim_if_pending(&job_id)?;
            return Err(e.message);
        }
    };
    let shell = match crate::tools::download_ytdlp_command(&app) {
        Ok(c) => c,
        Err(e) => {
            manager.release_claim_if_pending(&job_id)?;
            return Err(e);
        }
    };

    // Ask yt-dlp for the exact final path. Guessing by mtime misattributes files when several
    // music downloads run back to back, since tagging keeps touching the earlier ones.
    let printed_paths = printed_paths_file(&job_id);
    let _ = std::fs::remove_file(&printed_paths);
    let mut args = args;
    // Destination lines must round-trip non-ASCII titles to real paths for JobArtifacts.
    insert_options_before_urls(
        &mut args,
        [
            "--print-to-file".into(),
            "after_move:filepath".into(),
            escape_output_template(&printed_paths),
            "--encoding".into(),
            "utf-8".into(),
        ],
    );

    #[cfg(not(target_os = "linux"))]
    let spawned = shell.args(args).spawn();
    // The shell plugin cannot arm a parent-death signal or a process group.
    #[cfg(target_os = "linux")]
    let spawned = crate::process_group::spawn_with_events(shell.args(args));
    let (mut rx, child) = match spawned {
        Ok(pair) => pair,
        Err(e) => {
            manager.release_claim_if_pending(&job_id)?;
            return Err(format!("Failed to start yt-dlp download: {}", e));
        }
    };
    #[cfg(not(target_os = "linux"))]
    let child_job = crate::child_job::ChildJob::adopt(child.pid());

    crate::rf_log!(
        "download.ytdlp",
        log::Level::Warn,
        "yt-dlp download child spawned for job {}",
        job_id
    );

    match manager.place_running_child(&job_id, child) {
        Ok(Ok(())) => {}
        Ok(Err(child)) => {
            kill_ytdlp_tree(child);
            return Err("Download job was cancelled before yt-dlp could start.".into());
        }
        Err(lock_err) => return Err(lock_err),
    }

    let cookie_export_summary = cookie_export_guard
        .as_ref()
        .map(|g| g.report.summary_line());

    let manager_bg = manager.inner().clone();
    let comments_cookie_fallback = cookie_fallback.clone();
    tauri::async_runtime::spawn(async move {
        use tauri_plugin_shell::process::CommandEvent;

        let _cookie_export_guard = cookie_export_guard;
        #[cfg(not(target_os = "linux"))]
        let _child_job = child_job;

        let download_started_at = SystemTime::now();
        let diag_root = post_download_diag_listing_root(
            Path::new(&options.output_dir),
            &filename_template_eff,
        );
        let auto_scrub = options.auto_scrub_previews && !options.audio_only;
        let browser_cookies_for_errors = options.browser_cookies.clone();
        let scrub_spawned = Arc::new(AtomicBool::new(false));
        let mut tracker = ProgressTracker::default();
        let mut error_log = String::new();
        let mut artifacts = JobArtifacts::new(Path::new(&options.output_dir));
        let mut last_output_bytes = 0u64;
        let mut heartbeat = tokio::time::interval(std::time::Duration::from_secs(5));
        heartbeat.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);

        loop {
            let event = tokio::select! {
                event = rx.recv() => match event {
                    Some(event) => event,
                    None => break,
                },
                _ = heartbeat.tick() => {
                    if artifacts.post_processing() {
                        let bytes = artifacts.output_bytes();
                        if bytes != last_output_bytes {
                            last_output_bytes = bytes;
                            let _ = app.emit("download-job-heartbeat", job_id.clone());
                        }
                    }
                    continue;
                }
            };
            match event {
                CommandEvent::Stdout(line_bytes) => {
                    let line = String::from_utf8_lossy(&line_bytes).to_string();
                    artifacts.observe_line(&line);
                    if let Some(mut progress) = tracker.handle_stdout_line(&line) {
                        progress.job_id = job_id.clone();
                        let status = match progress.status {
                            media_engine::DownloadStatus::PostProcessing => "processing",
                            _ => "downloading",
                        };
                        let _ = app.emit(
                            "download-progress",
                            ProgressPayload {
                                job_id: job_id.clone(),
                                percentage: progress.percentage,
                                speed: progress.speed,
                                eta: progress.eta,
                                status: status.to_string(),
                                current_index: progress.current_index,
                                total_items: progress.total_items,
                                current_item_title: progress.current_item_title,
                                downloaded_bytes: progress.downloaded_bytes,
                                total_bytes: progress.total_bytes,
                            },
                        );
                    }
                }
                CommandEvent::Stderr(line_bytes) => {
                    media_engine::progress::append_stderr_bounded(
                        &mut error_log,
                        &line_bytes,
                        ProgressTracker::STDERR_MAX_BYTES,
                    );
                }
                CommandEvent::Terminated(payload) => {
                    if let Err(e) = manager_bg.remove_active(&job_id) {
                        crate::rf_log!("download.jobs", log::Level::Error, "job {} remove_active: {}", job_id, e);
                    }

                    let paused = match manager_bg.take_paused(&job_id) {
                        Ok(b) => b,
                        Err(e) => {
                            crate::rf_log!("download.jobs", log::Level::Error, "job {} take_paused: {}", job_id, e);
                            false
                        }
                    };
                    let reported_paths = take_printed_paths(&printed_paths);
                    let succeeded = !paused && payload.code == Some(0);
                    if !succeeded {
                        trash_partial_extractions(&artifacts, &reported_paths).await;
                    }
                    if paused {
                        let _ = app.emit("download-job-paused", job_id.clone());
                        return;
                    }

                    if succeeded {
                        let diag_root_log = diag_root.clone();
                        let started_log = download_started_at;
                        let job_artifacts = artifacts.clone();
                        let finals = reported_paths.clone();
                        let _ = tokio::task::spawn_blocking(move || {
                            log_post_download_files_written(&diag_root_log, started_log);
                            trash_job_files(
                                &job_artifacts.leftover_intermediates(&finals),
                                "download intermediate",
                            );
                        });
                        if auto_scrub && !scrub_spawned.swap(true, Ordering::SeqCst) {
                            spawn_scrub_previews_for_recent_videos(
                                app.clone(),
                                diag_root.clone(),
                                download_started_at,
                            );
                        }
                        if options.audio_only {
                            let enrich_root = diag_root.clone();
                            let enrich_since = download_started_at;
                            let stamp_artist_tags = options.stamp_artist_tags;
                            let enrich_app = app.clone();
                            let enrich_paths = reported_paths.clone();
                            tauri::async_runtime::spawn(async move {
                                let opts = crate::commands::musicmeta::EnrichOpts {
                                    artist_tags: stamp_artist_tags,
                                };
                                let targets = if enrich_paths.is_empty() {
                                    find_recent_audio_files(&enrich_root, enrich_since)
                                } else {
                                    enrich_paths
                                };
                                for audio_path in targets {
                                    let _ = crate::commands::musicmeta::enrich_music_meta_path(
                                        &enrich_app,
                                        &audio_path,
                                        crate::commands::musicmeta::EnrichMode::Full { force: false },
                                        opts,
                                    )
                                    .await;
                                    crate::commands::lyrics::ensure_lyrics_after_download(&audio_path)
                                        .await;
                                }
                            });
                        }
                        if options.download_comments
                            && crate::commands::comments_sidecar::is_single_video_download(
                                &options,
                                &filename_template_eff,
                            )
                        {
                            spawn_comments_sidecar_for_single_video(
                                app.clone(),
                                url.clone(),
                                comments_cookie_fallback.clone(),
                                diag_root.clone(),
                                download_started_at,
                            );
                        }
                        let output_path = reported_paths
                            .last()
                            .cloned()
                            .or_else(|| {
                                resolve_finished_download_output_path(
                                    &diag_root,
                                    download_started_at,
                                    options.audio_only,
                                )
                            })
                            .map(|p| p.to_string_lossy().into_owned());
                        if let Some(ref path) = output_path {
                            crate::rf_log!(
                                "download.jobs",
                                log::Level::Info,
                                "job {} finish output_path: {}",
                                job_id,
                                path
                            );
                        } else {
                            crate::rf_log!(
                                "download.jobs",
                                log::Level::Info,
                                "job {} finish output_path: (omitted)",
                                job_id
                            );
                        }
                        let app_reindex = app.clone();
                        tauri::async_runtime::spawn(async move {
                            if let Some(lib) = app_reindex.try_state::<crate::library::LibraryState>() {
                                let _ = lib.reindex(&app_reindex).await;
                            }
                        });
                        let _ = app.emit(
                            "download-job-finished",
                            DownloadJobFinishedPayload {
                                job_id: job_id.clone(),
                                url: url.clone(),
                                success: true,
                                error: None,
                                output_path,
                            },
                        );
                        return;
                    }

                    let mut err = format_download_job_failure(
                        &error_log,
                        payload.code,
                        browser_cookies_for_errors.as_deref(),
                        crate::deno_binary::resolved_deno_path_if_present(&app).is_some(),
                    );
                    // Diagnostics trail the cause: the UI shows the first line, and prefix checks read the start.
                    if let Some(summary) = &cookie_export_summary {
                        err = format!("{err}\n{summary}");
                    }
                    crate::rf_log!("download.jobs", log::Level::Error, "job {} failed: {}", job_id, err);
                    let _ = app.emit(
                        "download-job-finished",
                        DownloadJobFinishedPayload {
                            job_id: job_id.clone(),
                            url: url.clone(),
                            success: false,
                            error: Some(err),
                            output_path: None,
                        },
                    );
                    return;
                }
                _ => {}
            }
        }

        if let Err(e) = manager_bg.remove_active(&job_id) {
            crate::rf_log!("download.jobs", log::Level::Error, "job {} remove_active (channel end): {}", job_id, e);
        }
        trash_partial_extractions(&artifacts, &take_printed_paths(&printed_paths)).await;
        let paused = match manager_bg.take_paused(&job_id) {
            Ok(b) => b,
            Err(e) => {
                crate::rf_log!("download.jobs", log::Level::Error, "job {} take_paused (channel end): {}", job_id, e);
                false
            }
        };
        if !paused {
            let err = "Download process ended unexpectedly".to_string();
            crate::rf_log!("download.jobs", log::Level::Error, "job {}: {}", job_id, err);
            let _ = app.emit(
                "download-job-finished",
                DownloadJobFinishedPayload {
                    job_id,
                    url,
                    success: false,
                    error: Some(err),
                    output_path: None,
                },
            );
        }
    });

    Ok(())
}
