use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::cover_bars::unbarred_thumbnail_url;
use crate::download_job_manager::{kill_ytdlp_tree, DownloadJobManager};
use crate::media_engine_adapter::{auth_from_download_options, MediaEngineState};
use media_engine::{
    InspectRequest, MediaInspection, PlaylistItemPreview as EnginePlaylistItemPreview,
};

use crate::commands::explorer_cookies::{export_ruforge_cookies_for_ytdlp, RuforgeCookieExport};

mod comments;
mod cookie_errors;
mod job;
#[cfg(target_os = "linux")]
mod linux_browsers;
mod music_browse;
mod music_entries;
mod post_download;
mod zen_profiles;

pub(crate) use comments::fetch_ytdlp_comments_json;
use cookie_errors::cookie_browser_label;
pub(crate) use cookie_errors::{humanize_ytdlp_cookie_error, ytdlp_stderr_is_cookie_export_failure};
pub use job::start_download_job;
pub use music_browse::{get_music_browse_info, get_playlist_items_page};
pub(crate) use music_browse::{
    run_ytdlp_json, run_ytdlp_json_validated_with_cookie_fallback,
    run_ytdlp_json_with_cookie_fallback,
};
pub(crate) use music_entries::best_thumbnail_url;
use music_entries::humanize_music_ytdlp_error;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PlaylistItemPreview {
    pub title: String,
    pub thumbnail: String,
    pub duration: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub webpage_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_size_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_size_bytes_audio: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_size_bytes_video: Option<u64>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoInfo {
    pub title: String,
    pub thumbnail: String,
    pub duration: f64,
    pub formats: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_size_bytes: Option<u64>,
    /// Best-effort audio-only estimate from one `-J` formats pass (`bestaudio/best`-class).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_size_bytes_audio: Option<u64>,
    /// Best-effort muxed video estimate (`bestvideo+bestaudio`-class for the height cap).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file_size_bytes_video: Option<u64>,
    #[serde(default)]
    pub is_playlist: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub playlist_items: Option<Vec<PlaylistItemPreview>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub uploader: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub channel: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub channel_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
}

/// Returns true when yt-dlp stderr indicates no JS runtime is available for YouTube's n-challenge.
pub(crate) fn ytdlp_stderr_is_missing_js_runtime(err: &str) -> bool {
    let lower = err.to_ascii_lowercase();
    lower.contains("no supported javascript runtime")
        || lower.contains("javascript interpreter")
        || lower.contains("install node, deno")
}

/// Marker prefix on errors caused by a missing JS runtime so the frontend can distinguish them.
pub(crate) const JS_RUNTIME_MISSING_PREFIX: &str = "JS_RUNTIME_MISSING: ";

/// Only thumbnails come back when YouTube's n-challenge goes unsolved.
pub(crate) fn ytdlp_stderr_is_challenge_failure(err: &str) -> bool {
    let lower = err.to_ascii_lowercase();
    lower.contains("n challenge solving failed")
        || lower.contains("requested format is not available")
            && lower.contains("only images are available")
}

/// A challenge failure only blames the yt-dlp build when yt-dlp itself says it is stale;
/// a current build fails the same way when no JS runtime is available.
pub(crate) fn ytdlp_stderr_is_outdated_solver(err: &str) -> bool {
    err.to_ascii_lowercase().contains("older than 90 days") && ytdlp_stderr_is_challenge_failure(err)
}

fn ytdlp_stale_version_from_stderr(err: &str) -> Option<&str> {
    let start = err.find("Your yt-dlp version (")? + "Your yt-dlp version (".len();
    let len = err[start..].find(')')?;
    Some(err[start..start + len].trim()).filter(|v| !v.is_empty())
}

pub(crate) fn humanize_outdated_ytdlp_error(err: &str) -> String {
    let which = ytdlp_stale_version_from_stderr(err)
        .map(|v| format!("yt-dlp {}", v))
        .unwrap_or_else(|| "yt-dlp".to_string());
    format!(
        "Download failed: {} is out of date and can no longer read this video from YouTube. Update yt-dlp in Settings > Downloads, then retry.",
        which
    )
}

/// Only known sources reach `--cookies-from-browser`, so a crafted value cannot point yt-dlp
/// at an arbitrary profile path.
fn ytdlp_browser_cookie_arg(app: &AppHandle, browser: &str) -> Result<String, String> {
    match browser {
        // WebKitGTK keeps Internal cookies in a cookies.txt-style file yt-dlp cannot read as a
        // browser profile; every caller exports them through the CookieManager first instead.
        #[cfg(target_os = "linux")]
        "ruforge" => Err("Internal cookies must be exported before yt-dlp runs.".to_string()),
        #[cfg(not(target_os = "linux"))]
        "ruforge" => {
            let data_dir = tauri::Manager::path(app)
                .app_data_dir()
                .map_err(|e| e.to_string())?
                .join("explorer-data");
            let profile_dir = data_dir.join("EBWebView").join("Default");
            Ok(format!("chrome:{}", profile_dir.to_string_lossy()))
        }
        "firefox" => Ok("firefox".to_string()),
        // Zen is a Firefox fork; yt-dlp reads it through its Firefox reader given the profiles
        // root and picks the most recently used cookies.sqlite under it.
        "zen" => {
            let profiles = zen_profiles::profiles_root(app)?;
            if !zen_profiles::has_cookies(&profiles) {
                return Err(
                    "Could not find a Zen profile. Open Zen and sign in once, or pick another cookie source."
                        .to_string(),
                );
            }
            Ok(format!("firefox:{}", profiles.to_string_lossy()))
        }
        other => {
            #[cfg(target_os = "linux")]
            if let Some(arg) = linux_browsers::cookie_arg(app, other) {
                return arg;
            }
            Err(format!("Unsupported cookie source: {}", other))
        }
    }
}

pub(crate) fn browser_cookie_arg_for_auth(
    app: &AppHandle,
    browser_cookies: Option<&str>,
    cookie_file: Option<&str>,
) -> Result<Option<String>, String> {
    if cookie_file.is_some_and(|f| !f.is_empty()) {
        return Ok(None);
    }
    match browser_cookies {
        Some(b) if !b.is_empty() && b != "chrome" && b != "custom" => {
            ytdlp_browser_cookie_arg(app, b).map(Some)
        }
        _ => Ok(None),
    }
}

pub(crate) fn ytdlp_push_cookie_cli_args(
    app: &AppHandle,
    args: &mut Vec<String>,
    cookie_file: Option<&str>,
    browser_cookies: Option<&str>,
) -> Result<(), String> {
    if let Some(file) = cookie_file.filter(|s| !s.is_empty()) {
        media_engine::cookie_file::validate_cookie_file(file)?;
        crate::rf_log!(
            "download.ytdlp",
            log::Level::Warn,
            "yt-dlp cookie arg: --cookies {}",
            file
        );
        args.push("--cookies".into());
        args.push(file.to_string());
        return Ok(());
    }
    if let Some(browser) = browser_cookies.filter(|s| !s.is_empty() && *s != "chrome" && *s != "custom") {
        let browser_arg = ytdlp_browser_cookie_arg(app, browser)?;
        crate::rf_log!(
            "download.ytdlp",
            log::Level::Warn,
            "yt-dlp cookie arg: --cookies-from-browser {}",
            browser_arg
        );
        args.push("--cookies-from-browser".into());
        args.push(browser_arg);
    }
    Ok(())
}

fn ytdlp_has_configured_cookie_source(
    browser_cookies: Option<&str>,
    cookie_file: Option<&str>,
) -> bool {
    cookie_file.filter(|s| !s.is_empty()).is_some()
        || browser_cookies
            .filter(|s| !s.is_empty() && *s != "chrome")
            .is_some()
}

fn download_options_without_cookies(options: &DownloadOptions) -> DownloadOptions {
    DownloadOptions {
        browser_cookies: None,
        cookie_file: None,
        ..options.clone()
    }
}

async fn ytdlp_download_options_with_ruforge_export(
    app: &AppHandle,
    fallback: &DownloadOptions,
) -> Result<(DownloadOptions, Option<RuforgeCookieExport>), String> {
    if fallback.browser_cookies.as_deref() != Some("ruforge") {
        return Ok((fallback.clone(), None));
    }
    let export = export_ruforge_cookies_for_ytdlp(app).await?;
    let path = export.path().display().to_string();
    crate::rf_log!(
        "download.ytdlp",
        log::Level::Warn,
        "Internal cookie export OK; yt-dlp will use --cookies (not --cookies-from-browser). {}",
        export.report.summary_line()
    );
    Ok((
        DownloadOptions {
            browser_cookies: None,
            cookie_file: Some(path),
            ..fallback.clone()
        },
        Some(export),
    ))
}

pub(crate) async fn ytdlp_music_cookie_retry_args(
    app: &AppHandle,
    browser_cookies: Option<&str>,
    cookie_file: Option<&str>,
) -> Result<(Option<String>, Option<String>, Option<RuforgeCookieExport>), String> {
    if browser_cookies != Some("ruforge") {
        return Ok((
            browser_cookies.map(str::to_string),
            cookie_file.map(str::to_string),
            None,
        ));
    }
    let export = export_ruforge_cookies_for_ytdlp(app).await?;
    let path = export.path().display().to_string();
    crate::rf_log!(
        "download.ytdlp",
        log::Level::Warn,
        "Internal cookie export OK; yt-dlp will use --cookies (not --cookies-from-browser). {}",
        export.report.summary_line()
    );
    Ok((None, Some(path), Some(export)))
}

fn format_music_ytdlp_cookie_fallback_failure(
    without_err: &str,
    with_err: &str,
    browser: Option<&str>,
) -> String {
    if ytdlp_stderr_is_cookie_export_failure(with_err) {
        format!(
            "{}\nWithout cookies: {}",
            humanize_ytdlp_cookie_error(with_err, browser),
            humanize_music_ytdlp_error(without_err)
        )
    } else {
        format!(
            "yt-dlp failed without cookies ({}); with cookies ({})",
            humanize_music_ytdlp_error(without_err),
            humanize_music_ytdlp_error(with_err)
        )
    }
}

fn get_video_info_simulate_failure_message(err: &str) -> String {
    let trimmed = err.trim();
    if trimmed.is_empty() {
        "yt-dlp metadata simulate failed".to_string()
    } else {
        trimmed.to_string()
    }
}

fn default_audio_format() -> String {
    "m4a".to_string()
}

fn default_auto_scrub_previews() -> bool {
    true
}

fn default_stamp_artist_tags() -> bool {
    true
}

fn default_download_comments() -> bool {
    false
}

/// Scrubber sprites are for video files only (not audio-only library entries).
fn is_video_scrub_ext(ext: &str) -> bool {
    matches!(ext, "mp4" | "mkv" | "webm")
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadOptions {
    pub format: String,
    pub output_dir: String,
    pub filename_template: String,
    pub browser_cookies: Option<String>,
    pub cookie_file: Option<String>,
    /// yt-dlp `--sub-langs` (e.g. `en.*`). Empty skips subtitle download flags.
    #[serde(default)]
    pub sub_langs: String,
    /// When true, download audio only (`-x` / `--extract-audio`).
    #[serde(default)]
    pub audio_only: bool,
    /// yt-dlp `--audio-format` (e.g. m4a, mp3, opus).
    #[serde(default = "default_audio_format")]
    pub audio_format: String,
    /// When true, build ffmpeg scrubber sprite sheets after a successful video download.
    #[serde(default = "default_auto_scrub_previews")]
    pub auto_scrub_previews: bool,
    /// Sanitized subfolder under `output_dir` for per-video playlist batch jobs.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playlist_output_folder: Option<String>,
    /// 1-based index in the playlist for filename ordering (`01 - title.ext`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playlist_index: Option<u32>,
    /// Zero-pad width for `playlist_index`; absent means 2.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub playlist_index_width: Option<u32>,
    /// When true, post-download enrich copies artist MB genres onto the track sidecar.
    #[serde(default = "default_stamp_artist_tags")]
    pub stamp_artist_tags: bool,
    /// When true, fetch YouTube comments after a single-video download and write `{stem}.comments.json`.
    #[serde(default = "default_download_comments")]
    pub download_comments: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProgressPayload {
    job_id: String,
    percentage: f32,
    speed: String,
    eta: String,
    status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    current_index: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    total_items: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    current_item_title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    downloaded_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    total_bytes: Option<u64>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DownloadJobFinishedPayload {
    job_id: String,
    url: String,
    success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    output_path: Option<String>,
}

pub(crate) fn video_info_cookie_probe(
    browser_cookies: Option<String>,
    cookie_file: Option<String>,
) -> Option<DownloadOptions> {
    let browser = browser_cookies
        .filter(|s| !s.is_empty() && s != "chrome");
    let file = cookie_file.filter(|s| !s.is_empty());
    if browser.is_none() && file.is_none() {
        return None;
    }
    Some(DownloadOptions {
        format: String::new(),
        output_dir: String::new(),
        filename_template: String::new(),
        browser_cookies: browser,
        cookie_file: file,
        sub_langs: String::new(),
        audio_only: false,
        audio_format: default_audio_format(),
        auto_scrub_previews: true,
        playlist_output_folder: None,
        playlist_index: None,
        playlist_index_width: None,
        stamp_artist_tags: true,
        download_comments: false,
    })
}

pub fn media_inspection_to_video_info(inspection: MediaInspection) -> VideoInfo {
    VideoInfo {
        title: inspection.title,
        thumbnail: unbarred_thumbnail_url(inspection.thumbnail),
        duration: inspection.duration,
        formats: inspection.formats,
        file_size_bytes: inspection.file_size_bytes,
        file_size_bytes_audio: inspection.file_size_bytes_audio,
        file_size_bytes_video: inspection.file_size_bytes_video,
        is_playlist: inspection.is_playlist,
        playlist_items: inspection.playlist_items.map(|items| {
            items
                .into_iter()
                .map(|p: EnginePlaylistItemPreview| PlaylistItemPreview {
                    title: p.title,
                    thumbnail: unbarred_thumbnail_url(p.thumbnail),
                    duration: p.duration,
                    id: p.id,
                    webpage_url: p.webpage_url,
                    file_size_bytes: p.file_size_bytes,
                    file_size_bytes_audio: p.file_size_bytes_audio,
                    file_size_bytes_video: p.file_size_bytes_video,
                })
                .collect()
        }),
        uploader: inspection.uploader,
        channel: inspection.channel,
        channel_id: inspection.channel_id,
        height: inspection.height,
    }
}

#[tauri::command]
pub async fn get_video_info(
    app: AppHandle,
    engine_state: State<'_, MediaEngineState>,
    url: String,
    format: Option<String>,
    audio_only: Option<bool>,
    browser_cookies: Option<String>,
    cookie_file: Option<String>,
    display_only: Option<bool>,
) -> Result<VideoInfo, String> {
    // Internal: always CookieManager export. Never --cookies-from-browser on the live WebView2 profile.
    if browser_cookies.as_deref() == Some("ruforge") {
        let export = export_ruforge_cookies_for_ytdlp(&app).await?;
        let path = export.path().display().to_string();
        let _export_guard = export;
        let auth = auth_from_download_options(None, Some(&path), None)?;
        let request = InspectRequest {
            url,
            video_format: format,
            audio_only: audio_only.unwrap_or(false),
            display_only: display_only.unwrap_or(false),
            auth,
        };
        let result = engine_state
            .engine
            .inspect(request)
            .await
            .map_err(|e| e.message)?;
        return Ok(media_inspection_to_video_info(result.inspection));
    }

    let browser_arg =
        browser_cookie_arg_for_auth(&app, browser_cookies.as_deref(), cookie_file.as_deref())?;
    let auth = auth_from_download_options(
        browser_cookies.as_deref(),
        cookie_file.as_deref(),
        browser_arg,
    )?;

    let request = InspectRequest {
        url,
        video_format: format,
        audio_only: audio_only.unwrap_or(false),
        display_only: display_only.unwrap_or(false),
        auth,
    };
    engine_state
        .engine
        .inspect(request)
        .await
        .map(|r| media_inspection_to_video_info(r.inspection))
        .map_err(|e| get_video_info_simulate_failure_message(&e.message))
}

#[tauri::command]
pub async fn get_playlist_row_sizes(
    app: AppHandle,
    engine_state: State<'_, MediaEngineState>,
    urls: Vec<String>,
    format: Option<String>,
    browser_cookies: Option<String>,
    cookie_file: Option<String>,
) -> Result<Vec<media_engine::PlaylistRowSize>, String> {
    if browser_cookies.as_deref() == Some("ruforge") {
        let export = export_ruforge_cookies_for_ytdlp(&app).await?;
        let path = export.path().display().to_string();
        let _export_guard = export;
        let auth = auth_from_download_options(None, Some(&path), None)?;
        return engine_state
            .engine
            .playlist_row_sizes(&urls, format.as_deref(), auth.as_ref())
            .await
            .map_err(|e| e.message);
    }

    let browser_arg =
        browser_cookie_arg_for_auth(&app, browser_cookies.as_deref(), cookie_file.as_deref())?;
    let auth = auth_from_download_options(
        browser_cookies.as_deref(),
        cookie_file.as_deref(),
        browser_arg,
    )?;
    engine_state
        .engine
        .playlist_row_sizes(&urls, format.as_deref(), auth.as_ref())
        .await
        .map_err(|e| e.message)
}

#[tauri::command]
pub async fn pause_download_job(
    manager: State<'_, DownloadJobManager>,
    job_id: String,
) -> Result<(), String> {
    if let Some(child) = manager.pause_job(&job_id)? {
        kill_ytdlp_tree(child);
    }
    Ok(())
}

/// After a webview reload the UI may show "paused" while yt-dlp still runs in-process.
#[tauri::command]
pub async fn stop_all_active_download_jobs(
    manager: State<'_, DownloadJobManager>,
) -> Result<u32, String> {
    manager.stop_all_active_downloads()
}

#[cfg(test)]
mod outdated_solver_tests {
    use super::*;
    use crate::commands::download_failure::format_download_job_failure;

    const STALE_LOG: &str = "WARNING: Your yt-dlp version (2026.06.09) is older than 90 days!\n\
WARNING: [youtube] 3D7tcrMYo5M: n challenge solving failed: Some formats may be missing.\n\
WARNING: Only images are available for download. use --list-formats to see them\n\
ERROR: [youtube] 3D7tcrMYo5M: Requested format is not available. Use --list-formats for a list of available formats";

    #[test]
    fn detects_stale_solver() {
        assert!(ytdlp_stderr_is_outdated_solver(STALE_LOG));
        assert!(!ytdlp_stderr_is_outdated_solver("ERROR: Video unavailable"));
        assert!(!ytdlp_stderr_is_outdated_solver(
            "WARNING: Your yt-dlp version (2026.06.09) is older than 90 days!\nERROR: Video unavailable"
        ));
    }

    const FRESH_LOG: &str = "WARNING: [youtube] 6niBKNW_IO0: n challenge solving failed: Some formats may be missing.\n\
WARNING: Only images are available for download. use --list-formats to see them\n\
ERROR: [youtube] 6niBKNW_IO0: Requested format is not available. Use --list-formats for a list of available formats";

    #[test]
    fn job_failure_says_update_with_version() {
        let msg = format_download_job_failure(STALE_LOG, Some(1), None, true);
        assert!(msg.starts_with("Download failed: yt-dlp 2026.06.09 is out of date"));
        assert!(msg.contains("Settings > Downloads"));
        assert!(msg.contains("Full yt-dlp log:"));
    }

    #[test]
    fn missing_runtime_wins_over_stale_solver() {
        let log = format!("{}\nWARNING: No supported JavaScript runtime could be found", STALE_LOG);
        let msg = format_download_job_failure(&log, Some(1), None, true);
        assert!(msg.starts_with(JS_RUNTIME_MISSING_PREFIX));
    }

    #[test]
    fn fresh_build_without_deno_asks_for_runtime() {
        assert!(!ytdlp_stderr_is_outdated_solver(FRESH_LOG));
        let msg = format_download_job_failure(FRESH_LOG, Some(1), None, false);
        assert!(msg.starts_with(JS_RUNTIME_MISSING_PREFIX));
        let stale = format_download_job_failure(STALE_LOG, Some(1), None, false);
        assert!(stale.starts_with(JS_RUNTIME_MISSING_PREFIX));
    }

    #[test]
    fn fresh_build_with_deno_does_not_blame_version() {
        let msg = format_download_job_failure(FRESH_LOG, Some(1), None, true);
        assert!(msg.starts_with("Download failed: YouTube's playback check"));
    }
}
