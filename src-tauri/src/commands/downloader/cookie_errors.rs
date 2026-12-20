//! Turns yt-dlp's cookie reading failures into a message that names the source and the fix.

pub(super) fn cookie_browser_label(browser: &str) -> &'static str {
    match browser {
        "ruforge" => "RuForge Internal browser (Explorer)",
        "firefox" => "Firefox",
        "zen" => "Zen",
        "edge" => "Microsoft Edge",
        "chrome" | "google-chrome" => "Google Chrome",
        "chromium" => "Chromium",
        "brave" => "Brave",
        "vivaldi" => "Vivaldi",
        "opera" => "Opera",
        "librewolf" => "LibreWolf",
        "safari" => "Safari",
        _ => "browser",
    }
}

/// yt-dlp only warns when the Linux keyring is locked or missing, then reads no cookies, so
/// these lines are the real cause behind a later sign-in failure.
fn ytdlp_stderr_is_linux_keyring_failure(err: &str) -> bool {
    if !cfg!(target_os = "linux") {
        return false;
    }
    let lower = err.to_ascii_lowercase();
    [
        "failed to read from keyring",
        "cannot decrypt v11 cookies",
        "could not be decrypted",
        "secretstorage not available",
        "kwallet-query command not found",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

pub(crate) fn ytdlp_stderr_is_cookie_export_failure(err: &str) -> bool {
    let lower = err.to_ascii_lowercase();
    ytdlp_stderr_is_linux_keyring_failure(err)
        || lower.contains("cookie database")
        || lower.contains("cookies database")
        || lower.contains("export cookies")
        || lower.contains("failed to decrypt with dpapi")
        || lower.contains("could not copy chrome")
        || lower.contains("could not read cookies")
        || lower.contains("error reading cookies")
        || (lower.contains("permission denied") && lower.contains("cookie"))
}

pub(crate) fn humanize_ytdlp_cookie_error(err: &str, browser: Option<&str>) -> String {
    let source = browser.map(cookie_browser_label).unwrap_or("browser");
    let hint = if ytdlp_stderr_is_linux_keyring_failure(err) {
        "Unlock your keyring (GNOME Keyring or KWallet) and try again, or pick Firefox."
    } else {
        "For signed-in content try Firefox or Zen, export a cookies.txt file, or restart RuForge before using Internal."
    };
    let raw = err.trim();
    if raw.is_empty() {
        format!("Could not read cookies from {}. {}", source, hint)
    } else {
        format!("Could not read cookies from {}.\n\nyt-dlp: {}\n\n{}", source, raw, hint)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_chrome_cookie_database_errors() {
        assert!(ytdlp_stderr_is_cookie_export_failure(
            "ERROR: Could not copy Chrome cookie database."
        ));
        assert!(ytdlp_stderr_is_cookie_export_failure(
            "ERROR: Failed to decrypt with DPAPI. See https://github.com/yt-dlp/yt-dlp/issues/10927"
        ));
        assert!(ytdlp_stderr_is_cookie_export_failure(
            "ERROR: Could not read cookies from chrome profile"
        ));
        assert!(!ytdlp_stderr_is_cookie_export_failure(
            "ERROR: Video unavailable"
        ));
    }

    #[test]
    fn humanizes_ruforge_cookie_source() {
        let msg = humanize_ytdlp_cookie_error("cookie database", Some("ruforge"));
        assert!(msg.contains("RuForge Internal browser"));
        assert!(msg.contains("Firefox"));
    }

    #[test]
    fn humanized_cookie_error_includes_raw_stderr() {
        let raw = "ERROR: Could not copy Chrome cookie database.";
        let msg = humanize_ytdlp_cookie_error(raw, Some("ruforge"));
        assert!(msg.contains(raw));
    }

    #[test]
    fn detects_missing_firefox_cookies_database() {
        assert!(ytdlp_stderr_is_cookie_export_failure(
            "ERROR: could not find firefox cookies database in /home/me/.mozilla/firefox"
        ));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn linux_keyring_failures_ask_to_unlock_the_keyring() {
        for line in [
            "WARNING: failed to read from keyring",
            "WARNING: cannot decrypt v11 cookies: no key found",
            "Extracted 12 cookies from chrome (12 could not be decrypted)",
            "ERROR: secretstorage not available No module named 'secretstorage'",
            "ERROR: kwallet-query command not found. KWallet and kwallet-query must be installed",
        ] {
            assert!(ytdlp_stderr_is_cookie_export_failure(line), "{line}");
        }
        let msg = humanize_ytdlp_cookie_error("WARNING: cannot decrypt v11 cookies: no key found", Some("brave"));
        assert!(msg.starts_with("Could not read cookies from Brave."));
        assert!(msg.ends_with("Unlock your keyring (GNOME Keyring or KWallet) and try again, or pick Firefox."));
        assert!(humanize_ytdlp_cookie_error("cookie database", Some("google-chrome")).contains("try Firefox or Zen"));
    }
}
