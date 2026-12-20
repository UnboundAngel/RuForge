use std::path::Path;

use serde_json::Value;

use crate::error::{EngineError, EngineErrorCode};
use crate::types::{AuthConfig, ValidatedDownloadChoices};
use crate::url::validate_format_selector;
use crate::ytdlp_json::{ytdlp_usable_playlist_entries, DEFAULT_AUDIO_FORMAT};

#[derive(Debug, Clone)]
pub struct DownloadPaths {
    pub output_dir: String,
    pub filename_template: String,
    pub playlist_output_folder: Option<String>,
    pub playlist_index: Option<u32>,
    pub playlist_index_width: Option<u32>,
}

pub fn normalize_ytdlp_audio_format(raw: &str) -> String {
    match raw.trim().to_lowercase().as_str() {
        "mp3" => "mp3".into(),
        "opus" => "opus".into(),
        _ => DEFAULT_AUDIO_FORMAT.into(),
    }
}

pub fn sanitize_playlist_folder_name(raw: &str) -> String {
    let trimmed = raw.trim();
    let mut out: String = trimmed
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => ' ',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    while out.ends_with('.') || out.ends_with(char::is_whitespace) {
        if out.is_empty() {
            break;
        }
        out.pop();
    }
    let out = out.trim().to_string();
    if out.is_empty() {
        "playlist".to_string()
    } else {
        out.chars().take(200).collect()
    }
}

pub fn effective_filename_template(
    metadata_probe: &Value,
    user_template: &str,
    choices: &ValidatedDownloadChoices,
    paths: &DownloadPaths,
) -> String {
    let stem = user_template
        .strip_suffix(".%(ext)s")
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("%(title)s");

    if let Some(folder) = paths
        .playlist_output_folder
        .as_ref()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
    {
        let idx = paths.playlist_index.unwrap_or(0);
        let item_name = if idx > 0 {
            let width = paths.playlist_index_width.unwrap_or(2).max(2) as usize;
            format!("{:0width$} - {}", idx, stem)
        } else {
            stem.to_string()
        };
        return format!("Playlists/{}/{}/{}.%(ext)s", folder, item_name, item_name);
    }

    if ytdlp_usable_playlist_entries(metadata_probe).is_some() {
        let raw = metadata_probe
            .get("playlist_title")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .or_else(|| {
                metadata_probe
                    .get("title")
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
            })
            .unwrap_or("playlist");
        let folder = sanitize_playlist_folder_name(raw);
        return format!("Playlists/{}/{}/{}.%(ext)s", folder, stem, stem);
    }

    let bucket = if choices.audio_only { "Music" } else { "Videos" };
    format!("{}/{}/{}.%(ext)s", bucket, stem, stem)
}

pub fn destination_summary(output_dir: &str, filename_template_eff: &str) -> String {
    format!("{}/{}", output_dir.trim_end_matches(['/', '\\']), filename_template_eff)
}

/// A user or portable yt-dlp config (`-o`, `-f`, `--exec`) would silently override RuForge's own
/// arguments and break artifact tracking, so every invocation opts out of config files.
pub const IGNORE_CONFIG: &str = "--ignore-config";

/// URLs go after `--` so a value starting with `-` (`--exec=...`) can never parse as an option.
pub fn push_url_positionals<I, S>(args: &mut Vec<String>, urls: I)
where
    I: IntoIterator<Item = S>,
    S: Into<String>,
{
    args.push("--".into());
    args.extend(urls.into_iter().map(Into::into));
}

/// Options added after a builder ran must land before the `--` that guards the URLs.
pub fn insert_options_before_urls<I>(args: &mut Vec<String>, options: I)
where
    I: IntoIterator<Item = String>,
{
    let at = args.iter().rposition(|a| a == "--").unwrap_or(args.len());
    args.splice(at..at, options);
}

pub fn build_inspect_args(url: &str, format: Option<&str>, auth: Option<&AuthConfig>) -> Vec<String> {
    let mut args = vec![IGNORE_CONFIG.into(), "-J".into(), "-s".into()];
    if let Some(f) = format.filter(|s| !s.is_empty()) {
        args.push("-f".into());
        args.push(f.to_string());
    }
    push_auth_args(&mut args, auth);
    push_politeness_args(&mut args);
    push_url_positionals(&mut args, [url]);
    args
}

/// One listing pass: entries carry title, duration, and thumbnails but no formats, so no per-video lookups.
pub fn build_flat_playlist_args(url: &str, auth: Option<&AuthConfig>) -> Vec<String> {
    let mut args = vec![
        IGNORE_CONFIG.into(),
        "--flat-playlist".into(),
        "-J".into(),
        "--no-warnings".into(),
    ];
    push_auth_args(&mut args, auth);
    push_url_positionals(&mut args, [url]);
    args
}

/// Streaming listing: one JSON line per video, printed as yt-dlp pages through the playlist.
pub fn build_flat_playlist_stream_args(url: &str, auth: Option<&AuthConfig>) -> Vec<String> {
    let mut args = vec![
        IGNORE_CONFIG.into(),
        "--flat-playlist".into(),
        "-j".into(),
        "--no-warnings".into(),
    ];
    push_auth_args(&mut args, auth);
    push_url_positionals(&mut args, [url]);
    args
}

/// One JSON line per video. `--ignore-errors` keeps one private or removed video from dropping the batch.
pub fn build_row_sizes_args(urls: &[String], auth: Option<&AuthConfig>) -> Vec<String> {
    let mut args = vec![
        IGNORE_CONFIG.into(),
        "-j".into(),
        "-s".into(),
        "--no-warnings".into(),
        "--ignore-errors".into(),
        "--no-playlist".into(),
    ];
    push_auth_args(&mut args, auth);
    push_url_positionals(&mut args, urls.iter().cloned());
    args
}

pub fn build_download_args(
    url: &str,
    choices: &ValidatedDownloadChoices,
    output_dir: &str,
    filename_template_eff: &str,
    resume: bool,
    auth: Option<&AuthConfig>,
    js_runtime_path: Option<&Path>,
) -> Result<Vec<String>, EngineError> {
    let url = crate::url::validate_http_url(url)?;
    let mut args = vec![
        IGNORE_CONFIG.to_string(),
        "-P".to_string(),
        output_dir.to_string(),
        "-o".to_string(),
        filename_template_eff.to_string(),
        "--windows-filenames".to_string(),
        "--no-restrict-filenames".to_string(),
        "--trim-filenames".to_string(),
        "200".to_string(),
        "--newline".to_string(),
        "--write-info-json".to_string(),
        "--write-thumbnail".to_string(),
        "--convert-thumbnails".to_string(),
        "jpg".to_string(),
    ];

    if choices.audio_only {
        let audio_fmt = normalize_ytdlp_audio_format(&choices.audio_format);
        args.push("-f".to_string());
        args.push("bestaudio[ext=m4a]/bestaudio".to_string());
        args.push("-x".to_string());
        args.push("--audio-format".to_string());
        args.push(audio_fmt);
        args.push("--no-keep-video".to_string());
    } else {
        let fmt = validate_format_selector(&choices.video_format)?;
        args.push("-f".to_string());
        args.push(fmt);
    }

    if resume {
        args.push("--continue".to_string());
    }

    let sub_langs = choices.sub_langs.trim();
    if !choices.audio_only && !sub_langs.is_empty() {
        args.push("--write-subs".to_string());
        args.push("--write-auto-subs".to_string());
        args.push("--sub-langs".to_string());
        args.push(sub_langs.to_string());
        args.push("--convert-subs".to_string());
        args.push("vtt".to_string());
        // Captions are rate limited separately (HTTP 429). yt-dlp aborts the whole video on a caption
        // failure unless errors are ignored; a real media failure still exits non-zero.
        args.push("--ignore-errors".to_string());
        args.push("--sleep-subtitles".to_string());
        args.push("1".to_string());
    }

    push_auth_args(&mut args, auth);
    if let Some(deno) = js_runtime_path {
        args.push("--js-runtimes".into());
        args.push(format!("deno:{}", deno.display()));
    }
    push_politeness_args(&mut args);
    args.push("--retries".to_string());
    args.push("10".to_string());
    args.push("--fragment-retries".to_string());
    args.push("10".to_string());
    push_url_positionals(&mut args, [url]);
    Ok(args)
}

pub fn push_auth_args(args: &mut Vec<String>, auth: Option<&AuthConfig>) {
    let Some(auth) = auth else { return };
    if let Some(file) = auth
        .cookie_file
        .as_deref()
        .filter(|s| !s.is_empty())
    {
        // Callers validate (and surface the error); this keeps a bad path off yt-dlp regardless.
        if crate::cookie_file::check_cookie_file_path(file).is_ok() {
            args.push("--cookies".into());
            args.push(file.to_string());
        }
        return;
    }
    if let Some(browser) = auth
        .browser_label
        .as_deref()
        .filter(|s| !s.is_empty() && *s != "chrome")
    {
        args.push("--cookies-from-browser".into());
        args.push(browser.to_string());
    }
}

pub fn push_politeness_args(args: &mut Vec<String>) {
    if args.iter().any(|a| a == "--sleep-interval") {
        return;
    }
    args.push("--sleep-interval".into());
    args.push("1".into());
    args.push("--max-sleep-interval".into());
    args.push("3".into());
}

pub fn validate_choices_against_inspection(
    choices: &ValidatedDownloadChoices,
    allowed_video_formats: &[String],
    allowed_audio_formats: &[String],
) -> Result<(), EngineError> {
    validate_format_selector(if choices.audio_only {
        "bestaudio[ext=m4a]/bestaudio"
    } else {
        &choices.video_format
    })?;
    if !choices.audio_only
        && !allowed_video_formats
            .iter()
            .any(|f| f == &choices.video_format)
    {
        return Err(EngineError::new(
            EngineErrorCode::FormatUnavailable,
            "Selected video format is not allowed for this inspection",
        ));
    }
    let audio_fmt = normalize_ytdlp_audio_format(&choices.audio_format);
    if !allowed_audio_formats.iter().any(|f| f == &audio_fmt) {
        return Err(EngineError::new(
            EngineErrorCode::FormatUnavailable,
            "Selected audio format is not allowed for this inspection",
        ));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn single_video_template_uses_bucket() {
        let probe = json!({"title": "Test"});
        let choices = ValidatedDownloadChoices {
            video_format: "best".into(),
            audio_only: false,
            audio_format: "m4a".into(),
            sub_langs: String::new(),
        };
        let paths = DownloadPaths {
            output_dir: "/out".into(),
            filename_template: "%(title)s.%(ext)s".into(),
            playlist_output_folder: None,
            playlist_index: None,
            playlist_index_width: None,
        };
        let tpl = effective_filename_template(&probe, "%(title)s.%(ext)s", &choices, &paths);
        assert!(tpl.starts_with("Videos/"));
    }

    #[test]
    fn push_auth_prefers_cookie_file_over_browser() {
        // The path must be absolute on the host running the test, or the cookie file check drops it.
        let cookie_file = if cfg!(windows) { "C:/tmp/cookies.txt" } else { "/tmp/cookies.txt" };
        let mut args = Vec::new();
        push_auth_args(
            &mut args,
            Some(&AuthConfig {
                cookie_file: Some(cookie_file.into()),
                browser_label: Some("chrome:C:/locked/profile".into()),
            }),
        );
        assert_eq!(args, vec!["--cookies".to_string(), cookie_file.to_string()]);
        assert!(!args.iter().any(|a| a == "--cookies-from-browser"));
    }

    #[test]
    fn push_auth_browser_label_uses_cookies_from_browser() {
        let mut args = Vec::new();
        push_auth_args(
            &mut args,
            Some(&AuthConfig {
                cookie_file: None,
                browser_label: Some("firefox".into()),
            }),
        );
        assert_eq!(
            args,
            vec!["--cookies-from-browser".to_string(), "firefox".to_string()]
        );
    }

    fn video_choices() -> ValidatedDownloadChoices {
        ValidatedDownloadChoices {
            video_format: "best".into(),
            audio_only: false,
            audio_format: "m4a".into(),
            sub_langs: String::new(),
        }
    }

    #[test]
    fn download_args_end_with_guarded_url_and_ignore_config() {
        let url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
        let args = build_download_args(url, &video_choices(), "C:/out", "%(title)s.%(ext)s", false, None, None)
            .unwrap();
        assert_eq!(&args[args.len() - 2..], &["--".to_string(), url.to_string()]);
        assert_eq!(args.iter().filter(|a| *a == "--").count(), 1);
        assert!(args.iter().any(|a| a == IGNORE_CONFIG));
    }

    #[test]
    fn download_args_reject_option_shaped_and_non_http_urls() {
        for url in [r"--config-locations=\\192.0.2.10\s\c.conf", "--exec=calc", "file:///C:/x", ""] {
            assert!(
                build_download_args(url, &video_choices(), "C:/out", "%(title)s.%(ext)s", false, None, None)
                    .is_err(),
                "{url}"
            );
        }
    }

    #[test]
    fn builders_guard_every_url_positional() {
        let url = "https://www.youtube.com/playlist?list=PL1";
        for args in [build_inspect_args(url, Some("best"), None), build_flat_playlist_args(url, None)] {
            assert_eq!(&args[args.len() - 2..], &["--".to_string(), url.to_string()]);
            assert_eq!(args[0], IGNORE_CONFIG);
        }
        let urls = vec!["https://a.test/1".to_string(), "https://a.test/2".to_string()];
        let args = build_row_sizes_args(&urls, None);
        assert_eq!(&args[args.len() - 3..], &["--".to_string(), urls[0].clone(), urls[1].clone()]);
    }

    #[test]
    fn late_options_are_inserted_before_the_url_guard() {
        let mut args = vec!["-J".to_string()];
        push_url_positionals(&mut args, ["https://a.test/v"]);
        insert_options_before_urls(&mut args, ["--encoding".to_string(), "utf-8".to_string()]);
        assert_eq!(args, vec!["-J", "--encoding", "utf-8", "--", "https://a.test/v"]);

        let mut bare = vec!["-J".to_string(), "https://a.test/v".to_string()];
        insert_options_before_urls(&mut bare, ["--no-warnings".to_string()]);
        assert_eq!(bare, vec!["-J", "https://a.test/v", "--no-warnings"]);
    }
}
