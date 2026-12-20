use std::collections::HashMap;
use std::time::Duration;

use serde::Deserialize;

/// `tools.json` stays schema 1 forever: clients before Linux support reject any other schema, so
/// the platform-keyed file lives at its own path and the old one is only a fallback.
const MANIFEST_URLS: [&str; 2] = ["https://ruforge.app/tools-v2.json", "https://ruforge.app/tools.json"];
const EMBEDDED: &str = include_str!("../../../website/public/tools-v2.json");
/// Schema 1 is a single Windows ffmpeg entry; schema 2 keys entries by platform.
const MAX_SCHEMA: u32 = 2;
const LEGACY_PLATFORM: &str = "windows-x86_64";
// Our mirror first: BtbN prunes old autobuild tags, so the pinned URL points at our own release.
const TRUSTED_PATHS: [&str; 2] = [
    "/UnboundAngel/RuForge/releases/download/tools-ffmpeg-",
    "/BtbN/FFmpeg-Builds/releases/download/",
];

/// Manifest key for the running platform, `<os>-<arch>`.
pub const HOST_PLATFORM: &str = if cfg!(all(windows, target_arch = "x86_64")) {
    "windows-x86_64"
} else if cfg!(all(target_os = "linux", target_arch = "x86_64")) {
    "linux-x86_64"
} else {
    "unsupported"
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
pub enum ArchiveKind {
    #[serde(rename = "zip")]
    Zip,
    #[serde(rename = "tar.xz")]
    TarXz,
}

impl ArchiveKind {
    pub fn part_name(self) -> &'static str {
        match self {
            ArchiveKind::Zip => "ffmpeg-archive.zip.part",
            ArchiveKind::TarXz => "ffmpeg-archive.tar.xz.part",
        }
    }
}

/// The ffmpeg entry for the running platform.
#[derive(Debug, Clone)]
pub struct Manifest {
    pub ffmpeg: FfmpegEntry,
    /// Argv that tells whether the system codec package is present (`kind: system-package`).
    pub codec_detect: Option<Vec<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FfmpegEntry {
    pub url: String,
    pub sha256: String,
    pub archive: ArchiveKind,
    pub size: u64,
    pub ffmpeg_path: String,
    pub ffprobe_path: String,
}

#[derive(Deserialize)]
struct Raw {
    schema: u32,
    ffmpeg: serde_json::Value,
    /// Loose on purpose: an entry of a kind this build does not know is skipped, not an error.
    #[serde(default, rename = "gstreamerCodecs")]
    gstreamer_codecs: Option<HashMap<String, serde_json::Value>>,
}

fn codec_detect_for(raw: &Raw, platform: &str) -> Option<Vec<String>> {
    let entry = raw.gstreamer_codecs.as_ref()?.get(platform)?;
    if entry.get("kind")?.as_str()? != "system-package" {
        return None;
    }
    let argv: Vec<String> = entry.get("detect")?.as_str()?.split_whitespace().map(String::from).collect();
    (!argv.is_empty()).then_some(argv)
}

fn pick_entry(raw: Raw, platform: &str) -> Result<FfmpegEntry, String> {
    let bad = |e: serde_json::Error| format!("tools manifest: {e}");
    match raw.schema {
        1 if platform == LEGACY_PLATFORM => serde_json::from_value(raw.ffmpeg).map_err(bad),
        2 => {
            let mut map: HashMap<String, FfmpegEntry> = serde_json::from_value(raw.ffmpeg).map_err(bad)?;
            map.remove(platform)
                .ok_or_else(|| format!("tools manifest: no ffmpeg build for {platform}"))
        }
        1 => Err(format!("tools manifest: no ffmpeg build for {platform}")),
        n => Err(format!("tools manifest: unsupported schema {n} (max {MAX_SCHEMA})")),
    }
}

pub fn parse(text: &str) -> Result<Manifest, String> {
    parse_for(text, HOST_PLATFORM)
}

fn parse_for(text: &str, platform: &str) -> Result<Manifest, String> {
    let raw: Raw = serde_json::from_str(text).map_err(|e| format!("tools manifest: {e}"))?;
    let codec_detect = codec_detect_for(&raw, platform);
    let mut f = pick_entry(raw, platform)?;
    if f.sha256.len() != 64 || !f.sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("tools manifest: bad sha256".into());
    }
    f.sha256.make_ascii_lowercase();
    // Check the URL as reqwest will send it: the parser drops tabs and resolves dot segments,
    // so raw string checks can be walked out of the trusted repos.
    let untrusted = || String::from("tools manifest: untrusted ffmpeg url");
    if f.url.chars().any(|c| c.is_ascii_control() || c.is_whitespace() || c == '\\') {
        return Err(untrusted());
    }
    let u = reqwest::Url::parse(&f.url).map_err(|_| untrusted())?;
    let path = u.path().to_ascii_lowercase();
    if u.scheme() != "https"
        || u.host_str() != Some("github.com")
        || u.port().is_some()
        || !u.username().is_empty()
        || u.password().is_some()
        || !TRUSTED_PATHS.iter().any(|p| u.path().starts_with(p))
        || path.contains("%2e")
        || path.contains("%2f")
        || path.contains("%5c")
    {
        return Err(untrusted());
    }
    f.url = u.to_string();
    Ok(Manifest { ffmpeg: f, codec_detect })
}

/// The pinned manifest compiled into the app; `None` on platforms with no ffmpeg build.
pub fn embedded() -> Option<Manifest> {
    parse(EMBEDDED).ok()
}

/// Shown when ffmpeg is missing on a platform that has no download for it (e.g. Linux aarch64).
/// A system ffmpeg and ffprobe on PATH already count as installed, so this only reaches the user
/// when neither is there.
const UNSUPPORTED_MESSAGE: &str = "RuForge has no ffmpeg download for this system. Install ffmpeg from your distro, for example `sudo apt install ffmpeg`, then restart RuForge.";

fn host_message(platform: &str) -> Option<&'static str> {
    (platform == "unsupported").then_some(UNSUPPORTED_MESSAGE)
}

/// Remote manifest with a 10 s timeout; the embedded copy covers any failure.
pub async fn load() -> Result<Manifest, String> {
    if let Some(msg) = host_message(HOST_PLATFORM) {
        return Err(msg.to_string());
    }
    match fetch_remote().await {
        Ok(m) => Ok(m),
        Err(e) => {
            crate::rf_log!("tools.install", log::Level::Warn, "tools manifest fallback: {}", e);
            parse(EMBEDDED)
        }
    }
}

async fn fetch_remote() -> Result<Manifest, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;
    let mut last = String::new();
    for url in MANIFEST_URLS {
        match fetch_one(&client, url).await.and_then(|t| parse(&t)) {
            Ok(m) => return Ok(m),
            Err(e) => last = format!("{url}: {e}"),
        }
    }
    Err(last)
}

async fn fetch_one(client: &reqwest::Client, url: &str) -> Result<String, String> {
    let resp = client.get(url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status()));
    }
    resp.text().await.map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    const WIN: &str = "windows-x86_64";
    const LINUX: &str = "linux-x86_64";

    fn embedded_for(platform: &str) -> Manifest {
        parse_for(EMBEDDED, platform).expect("embedded tools.json is valid")
    }

    #[test]
    fn embedded_parses_for_both_platforms() {
        let w = embedded_for(WIN).ffmpeg;
        assert!(w.size > 100_000_000);
        assert_eq!(w.archive, ArchiveKind::Zip);
        assert!(w.ffmpeg_path.ends_with("ffmpeg.exe"));
        let l = embedded_for(LINUX).ffmpeg;
        assert_eq!(l.archive, ArchiveKind::TarXz);
        assert!(l.ffmpeg_path.ends_with("bin/ffmpeg"));
        assert!(l.ffprobe_path.ends_with("bin/ffprobe"));
        assert_ne!(l.sha256, w.sha256);
    }

    /// Clients from before Linux support only accept schema 1 with a flat ffmpeg entry.
    #[test]
    fn served_legacy_file_keeps_the_old_shape() {
        let legacy = include_str!("../../../website/public/tools.json");
        let v: serde_json::Value = serde_json::from_str(legacy).unwrap();
        assert_eq!(v["schema"], 1);
        assert_eq!(v["ffmpeg"]["archive"], "zip");
        assert!(v["ffmpeg"]["url"].is_string() && v.get("gstreamerCodecs").is_none());
        let m = parse_for(legacy, WIN).unwrap();
        assert_eq!(m.ffmpeg.sha256, embedded_for(WIN).ffmpeg.sha256);
        assert!(m.codec_detect.is_none());
    }

    #[test]
    fn codec_detect_comes_from_system_package_entries_only() {
        assert_eq!(embedded_for(LINUX).codec_detect, Some(vec!["gst-inspect-1.0".into(), "avdec_h264".into()]));
        assert!(embedded_for(WIN).codec_detect.is_none());
        let other_kind = EMBEDDED.replace("\"system-package\"", "\"future-kind\"");
        assert!(parse_for(&other_kind, LINUX).unwrap().codec_detect.is_none());
    }

    #[test]
    fn unknown_platform_is_an_error() {
        assert!(parse_for(EMBEDDED, "macos-aarch64").is_err());
    }

    #[test]
    fn unsupported_host_gets_the_distro_hint() {
        let msg = host_message("unsupported").unwrap();
        assert!(msg.contains("sudo apt install ffmpeg"));
        assert!(host_message(LINUX).is_none() && host_message(WIN).is_none());
    }

    #[test]
    fn schema_one_still_reads_as_windows() {
        let v1 = r#"{"schema":1,"ffmpeg":{"url":"https://github.com/UnboundAngel/RuForge/releases/download/tools-ffmpeg-x/ffmpeg.zip",
            "sha256":"186cb8509a86ca2eb6146870661b69a224ccd486f384f6a5f441fa775f79cc04","archive":"zip","size":1,
            "ffmpegPath":"a/ffmpeg.exe","ffprobePath":"a/ffprobe.exe"}}"#;
        assert_eq!(parse_for(v1, WIN).unwrap().ffmpeg.archive, ArchiveKind::Zip);
        assert!(parse_for(v1, LINUX).is_err());
    }

    #[test]
    fn rejects_bad_schema_hash_and_host() {
        assert!(parse_for(&EMBEDDED.replace("\"schema\": 2", "\"schema\": 3"), WIN).is_err());
        assert!(parse_for(&EMBEDDED.replace("186cb850", "zzzzzzzz"), WIN).is_err());
        assert!(parse_for(&EMBEDDED.replace("github.com/UnboundAngel", "evil.example/UnboundAngel"), WIN).is_err());
        assert!(parse_for(&EMBEDDED.replace("releases/download/tools-ffmpeg-", "releases/download/v"), WIN).is_err());
        assert!(parse_for(&EMBEDDED.replace("\"tar.xz\"", "\"rar\""), LINUX).is_err());
        assert!(parse_for("{}", WIN).is_err());
    }
}
