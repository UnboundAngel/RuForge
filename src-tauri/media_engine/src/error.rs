use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EngineErrorCode {
    UnsupportedUrl,
    InspectionExpired,
    FormatUnavailable,
    AuthenticationRequired,
    RuntimeMissing,
    RuntimeIncompatible,
    RuntimeExecutionFailed,
    NetworkFailure,
    DiskFull,
    PermissionDenied,
    Cancelled,
    PostProcessingFailure,
    OutputCollision,
    ProcessLaunchFailure,
    RateLimited,
    InvalidRequest,
    JobNotFound,
    QueueFull,
    Interrupted,
}

#[derive(Debug, Error, Clone)]
pub struct EngineError {
    pub code: EngineErrorCode,
    pub message: String,
    pub detail: Option<String>,
}

impl EngineError {
    pub fn new(code: EngineErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            detail: None,
        }
    }

    pub fn with_detail(mut self, detail: impl Into<String>) -> Self {
        self.detail = Some(detail.into());
        self
    }
}

impl std::fmt::Display for EngineError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        if let Some(d) = &self.detail {
            write!(f, "{} ({})", self.message, d)
        } else {
            write!(f, "{}", self.message)
        }
    }
}

impl From<EngineError> for String {
    fn from(e: EngineError) -> Self {
        e.message
    }
}

pub fn classify_ytdlp_stderr(stderr: &str, exit_code: Option<i32>) -> EngineError {
    let lower = stderr.to_ascii_lowercase();
    if lower.contains("no supported javascript runtime") || lower.contains("install node, deno") {
        return EngineError::new(
            EngineErrorCode::RuntimeMissing,
            "No JavaScript runtime available for YouTube n-challenge",
        )
        .with_detail("install Deno or Node");
    }
    if lower.contains("n challenge solving failed") {
        return EngineError::new(
            EngineErrorCode::RuntimeIncompatible,
            "YouTube's playback check could not be solved. Check for yt-dlp and Deno updates in Settings > Downloads, then retry.",
        );
    }
    if lower.contains("rate-limited") || lower.contains("rate limited") {
        return EngineError::new(
            EngineErrorCode::RateLimited,
            "Extractor rate-limited this session",
        );
    }
    if lower.contains("sign in") || lower.contains("login") && lower.contains("required") {
        return EngineError::new(
            EngineErrorCode::AuthenticationRequired,
            "Authentication required for this URL",
        );
    }
    if lower.contains("no space left") || lower.contains("disk full") {
        return EngineError::new(EngineErrorCode::DiskFull, "Insufficient disk space");
    }
    if lower.contains("permission denied") {
        return EngineError::new(EngineErrorCode::PermissionDenied, "Permission denied");
    }
    if lower.contains("http error 403") || lower.contains("403: forbidden") {
        return EngineError::new(
            EngineErrorCode::NetworkFailure,
            "HTTP 403: signed stream URL may have expired",
        );
    }
    if stderr.trim().is_empty() {
        return EngineError::new(
            EngineErrorCode::RuntimeExecutionFailed,
            format!("yt-dlp failed (exit code {:?})", exit_code),
        );
    }
    EngineError::new(
        EngineErrorCode::RuntimeExecutionFailed,
        stderr.trim().to_string(),
    )
}

/// Plain-language reason for file system failures, matching both Python errno text and the
/// Windows messages yt-dlp and ffmpeg print.
pub fn ytdlp_filesystem_failure_headline(stderr: &str) -> Option<&'static str> {
    let lower = stderr.to_ascii_lowercase();
    let has = |needles: &[&str]| needles.iter().any(|n| lower.contains(n));
    if has(&["no space left", "errno 28", "winerror 112", "not enough space on the disk", "disk full"]) {
        return Some("Download failed: the drive is full. Free up space or choose another download folder, then resume.");
    }
    if has(&["winerror 206", "filename or extension is too long", "file name too long"]) {
        return Some("Download failed: the file path is longer than Windows allows. Choose a shorter download folder, then retry.");
    }
    if has(&["winerror 32", "being used by another process"]) {
        return Some("Download failed: another program has the file open. Close it, then resume.");
    }
    if has(&["errno 13", "permission denied", "winerror 5]", "access is denied"]) {
        return Some("Download failed: RuForge is not allowed to write to the download folder. Choose another folder, then retry.");
    }
    if has(&["errno 2]", "winerror 3]", "no such file or directory", "cannot find the path specified"]) {
        return Some("Download failed: the download folder could not be found. It may have been moved, deleted, or on a drive that was unplugged.");
    }
    None
}

#[cfg(test)]
mod failure_headline_tests {
    use super::*;

    #[test]
    fn filesystem_headlines() {
        let cases = [
            ("ERROR: unable to write data: [Errno 28] No space left on device", "drive is full"),
            ("ERROR: [WinError 112] There is not enough space on the disk", "drive is full"),
            ("ERROR: [WinError 206] The filename or extension is too long", "longer than Windows"),
            ("ERROR: Unable to rename file: [WinError 32] The process cannot access the file because it is being used by another process", "another program"),
            ("ERROR: [Errno 13] Permission denied: 'D:\\\\x.part'", "not allowed"),
            ("ERROR: unable to open for writing: [Errno 2] No such file or directory: 'E:\\\\gone\\\\a.part'", "could not be found"),
        ];
        for (log, want) in cases {
            let got = ytdlp_filesystem_failure_headline(log).unwrap_or("");
            assert!(got.contains(want), "{log} -> {got}");
        }
        assert_eq!(ytdlp_filesystem_failure_headline("ERROR: Video unavailable"), None);
    }
}
