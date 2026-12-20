use std::path::PathBuf;
use std::time::SystemTime;

use tauri::AppHandle;

use media_engine::{
    url::validate_http_url,
    ytdlp_args::{push_url_positionals, IGNORE_CONFIG},
};
use crate::ytdlp_binary::{ytdlp_push_js_runtime_args, ytdlp_shell_command};
use crate::ytdlp_rate_limit::{
    ytdlp_push_politeness_args, ytdlp_register_rate_limit_from_stderr,
    ytdlp_subprocess_rate_gate_wait,
};

use super::post_download::collect_recent_video_paths;
use super::{
    ytdlp_download_options_with_ruforge_export, ytdlp_has_configured_cookie_source,
    ytdlp_push_cookie_cli_args, ytdlp_stderr_is_missing_js_runtime, DownloadOptions,
    JS_RUNTIME_MISSING_PREFIX,
};

/// yt-dlp `youtube:max_comments` parent-thread cap (`max-parents`).
const COMMENTS_MAX_PARENTS: u32 = 25;
/// yt-dlp `youtube:max_comments` per-thread reply cap (`max-replies-per-thread`).
const COMMENTS_MAX_REPLIES_PER_THREAD: u32 = 5;
/// yt-dlp `youtube:max_comments` reply depth cap (`max-depth`: top-level + direct replies).
const COMMENTS_MAX_DEPTH: u32 = 2;
/// yt-dlp `youtube:comment_sort` (YouTube-side sort).
const COMMENTS_SORT: &str = "top";

fn ytdlp_comments_extractor_args() -> String {
    format!(
        "youtube:max_comments=all,{COMMENTS_MAX_PARENTS},all,{COMMENTS_MAX_REPLIES_PER_THREAD},{COMMENTS_MAX_DEPTH};comment_sort={COMMENTS_SORT}"
    )
}

async fn yt_dlp_comments_json_fetch(
    app: &AppHandle,
    url: &str,
    cookie_opts: Option<&DownloadOptions>,
) -> Result<serde_json::Value, String> {
    let extractor_args = ytdlp_comments_extractor_args();
    let mut args: Vec<String> = vec![
        IGNORE_CONFIG.into(),
        "-J".into(),
        "--skip-download".into(),
        "--write-comments".into(),
        "--extractor-args".into(),
        extractor_args,
    ];
    if let Some(opts) = cookie_opts {
        ytdlp_push_cookie_cli_args(
            app,
            &mut args,
            opts.cookie_file.as_deref(),
            opts.browser_cookies.as_deref(),
        )?;
    }
    let url = validate_http_url(url).map_err(|e| e.message)?;
    ytdlp_push_politeness_args(&mut args);
    ytdlp_push_js_runtime_args(app, &mut args);
    push_url_positionals(&mut args, [url]);

    ytdlp_subprocess_rate_gate_wait().await?;
    let output = crate::child_job::output(ytdlp_shell_command(app)?.args(args))
        .await
        .map_err(|e| format!("Failed to run yt-dlp (comments): {}", e))?;

    if !output.status.success() {
        let err_msg = String::from_utf8_lossy(&output.stderr).to_string();
        ytdlp_register_rate_limit_from_stderr(&err_msg).await;
        crate::rf_log!(
            "download.comments",
            log::Level::Warn,
            "yt-dlp comments fetch failed: {}",
            err_msg.lines().next().unwrap_or(&err_msg)
        );
        if ytdlp_stderr_is_missing_js_runtime(&err_msg) {
            return Err(format!("{}{}", JS_RUNTIME_MISSING_PREFIX, err_msg));
        }
        return Err(err_msg);
    }
    let parsed: serde_json::Value = serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("Failed to parse yt-dlp comments JSON: {}", e))?;
    Ok(parsed)
}

pub(crate) async fn fetch_ytdlp_comments_json(
    app: &AppHandle,
    url: &str,
    cookie_fallback: Option<&DownloadOptions>,
) -> Result<serde_json::Value, String> {
    yt_dlp_comments_json_fetch_with_cookie_fallback(app, url, cookie_fallback).await
}

async fn yt_dlp_comments_json_fetch_with_cookie_fallback(
    app: &AppHandle,
    url: &str,
    cookie_fallback: Option<&DownloadOptions>,
) -> Result<serde_json::Value, String> {
    match yt_dlp_comments_json_fetch(app, url, None).await {
        Ok(json) => Ok(json),
        Err(without_err) => {
            let Some(fallback) = cookie_fallback else {
                return Err(without_err);
            };
            if !ytdlp_has_configured_cookie_source(
                fallback.browser_cookies.as_deref(),
                fallback.cookie_file.as_deref(),
            ) {
                return Err(without_err);
            }
            let (resolved, cookie_guard) =
                ytdlp_download_options_with_ruforge_export(app, fallback).await?;
            let _cookie_guard = cookie_guard;
            yt_dlp_comments_json_fetch(app, url, Some(&resolved)).await
        }
    }
}

pub(super) fn spawn_comments_sidecar_for_single_video(
    app: AppHandle,
    url: String,
    cookie_fallback: Option<DownloadOptions>,
    listing_root: PathBuf,
    since: SystemTime,
) {
    tauri::async_runtime::spawn(async move {
        let json = match yt_dlp_comments_json_fetch_with_cookie_fallback(
            &app,
            &url,
            cookie_fallback.as_ref(),
        )
        .await
        {
            Ok(j) => j,
            Err(_e) => {
                return;
            }
        };

        let video_id = json
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if video_id.is_empty() {
            crate::rf_log!(
                "download.comments",
                log::Level::Warn,
                "comments fetch returned no video id"
            );
            return;
        }

        let raw_comments = json
            .get("comments")
            .and_then(|v| v.as_array())
            .map(|a| a.as_slice())
            .unwrap_or(&[]);
        let entries = crate::commands::comments_sidecar::map_ytdlp_comments(raw_comments);

        let listing_root_for_scan = listing_root.clone();
        let mut paths: Vec<PathBuf> = Vec::new();
        for attempt in 0..12_u32 {
            paths = tokio::task::spawn_blocking({
                let listing_root = listing_root_for_scan.clone();
                move || collect_recent_video_paths(&listing_root, since)
            })
            .await
            .unwrap_or_default();
            if !paths.is_empty() {
                break;
            }
            if attempt < 11 {
                tokio::time::sleep(std::time::Duration::from_millis(400)).await;
            }
        }

        let Some(media_path) = paths.into_iter().max_by_key(|p| {
            let stem = p
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("");
            let has_stream_suffix = crate::commands::comments_sidecar::strip_ytdlp_stream_suffix(stem)
                != stem;
            (
                !has_stream_suffix,
                std::fs::metadata(p)
                    .and_then(|m| m.modified())
                    .ok(),
            )
        }) else {
            crate::rf_log!(
                "download.comments",
                log::Level::Warn,
                "comments write skipped: no recent video under {}",
                listing_root.display()
            );
            return;
        };

        let entry_count = entries.len();
        let write_result = tokio::task::spawn_blocking(move || {
            crate::commands::comments_sidecar::write_comments_sidecar(
                &media_path,
                &video_id,
                &entries,
            )
        })
        .await;

        match write_result {
            Ok(Ok(path)) => {
                crate::rf_log!(
                    "download.comments",
                    log::Level::Info,
                    "wrote {} ({} comments)",
                    path.display(),
                    entry_count
                );
            }
            Ok(Err(e)) => {
                crate::rf_log!(
                    "download.comments",
                    log::Level::Warn,
                    "comments sidecar write failed: {}",
                    e
                );
            }
            Err(e) => {
                crate::rf_log!(
                    "download.comments",
                    log::Level::Warn,
                    "comments sidecar write task failed: {:?}",
                    e
                );
            }
        }
    });
}
