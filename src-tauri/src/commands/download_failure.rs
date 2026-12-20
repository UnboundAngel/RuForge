use super::downloader::{
    humanize_outdated_ytdlp_error, humanize_ytdlp_cookie_error, ytdlp_stderr_is_challenge_failure,
    ytdlp_stderr_is_cookie_export_failure, ytdlp_stderr_is_missing_js_runtime,
    ytdlp_stderr_is_outdated_solver, JS_RUNTIME_MISSING_PREFIX,
};

pub(crate) fn format_download_job_failure(
    error_log: &str,
    code: Option<i32>,
    browser_cookies: Option<&str>,
    deno_present: bool,
) -> String {
    let challenge_failed = ytdlp_stderr_is_challenge_failure(error_log);
    if ytdlp_stderr_is_missing_js_runtime(error_log) || (challenge_failed && !deno_present) {
        return format!("{}Download failed: no JavaScript runtime installed. Open Settings > Downloads to install Deno automatically.", JS_RUNTIME_MISSING_PREFIX);
    }
    if ytdlp_stderr_is_outdated_solver(error_log) {
        return format!(
            "{}\n\nFull yt-dlp log:\n{}",
            humanize_outdated_ytdlp_error(error_log),
            error_log.trim()
        );
    }
    if challenge_failed {
        return format!(
            "Download failed: YouTube's playback check could not be solved, so only thumbnails were available. Check for yt-dlp and Deno updates in Settings > Downloads, then retry.\n\nFull yt-dlp log:\n{}",
            error_log.trim()
        );
    }
    if ytdlp_stderr_is_cookie_export_failure(error_log) {
        let humanized = humanize_ytdlp_cookie_error(error_log, browser_cookies);
        let trimmed = error_log.trim();
        if trimmed.is_empty() || humanized.contains(trimmed) {
            return humanized;
        }
        return format!("{}\n\nFull yt-dlp log:\n{}", humanized, trimmed);
    }
    if error_log.contains("HTTP Error 403") || error_log.contains("403: Forbidden") {
        return format!(
            "Download failed (HTTP 403): signed stream URL may have expired. Retry the job to resume with fresh cookies, or refresh cookies in Settings then retry. Full log:\n{}",
            error_log.trim()
        );
    }
    let trimmed = error_log.trim();
    let code_label = code.map_or_else(|| "no exit code".to_string(), |c| format!("exit code {c}"));
    if trimmed.is_empty() {
        return format!("Download failed ({code_label})");
    }
    if let Some(reason) = media_engine::error::ytdlp_filesystem_failure_headline(trimmed) {
        return format!("{reason}\n\nFull yt-dlp log ({code_label}):\n{trimmed}");
    }
    let headline = trimmed
        .lines()
        .rev()
        .find_map(|l| l.trim().strip_prefix("ERROR:").map(str::trim))
        .filter(|l| !l.is_empty());
    match headline {
        Some(line) => format!("Download failed: {line}\n\nFull yt-dlp log ({code_label}):\n{trimmed}"),
        None => format!("Download failed ({code_label}): {trimmed}"),
    }
}
