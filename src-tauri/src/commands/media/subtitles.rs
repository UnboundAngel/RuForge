use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::library::path_access::allow_path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubtitleTrack {
    pub label: String,
    pub lang: String,
    pub src: String,
}

fn subtitle_display_label(lang_tag: &str) -> String {
    let key = lang_tag.to_ascii_lowercase();
    if key == "und" {
        return "Default".to_string();
    }
    if key == "en-orig" || key.starts_with("en-orig") {
        return format!("English (original) · {lang_tag}");
    }
    if key == "live_chat" {
        return format!("Live chat · {lang_tag}");
    }

    let base = key.split('-').next().unwrap_or(key.as_str());
    let label = match base {
        "en" | "eng" => "English",
        "ja" | "jp" | "jpn" => "Japanese",
        "ko" | "kor" => "Korean",
        "zh" | "zho" | "cmn" => "Chinese",
        "es" | "spa" => "Spanish",
        "fr" | "fra" | "fre" => "French",
        "de" | "deu" | "ger" => "German",
        "it" | "ita" => "Italian",
        "pt" | "por" => "Portuguese",
        "ru" | "rus" => "Russian",
        "ar" | "ara" => "Arabic",
        "hi" | "hin" => "Hindi",
        "th" | "tha" => "Thai",
        "vi" | "vie" => "Vietnamese",
        "tr" | "tur" => "Turkish",
        "pl" | "pol" => "Polish",
        "nl" | "nld" | "dut" => "Dutch",
        "sv" | "swe" => "Swedish",
        "no" | "nor" => "Norwegian",
        "da" | "dan" => "Danish",
        "fi" | "fin" => "Finnish",
        "uk" | "ukr" => "Ukrainian",
        _ => "",
    };

    let human = if label.is_empty() {
        return lang_tag.to_string();
    } else if key == base {
        label.to_string()
    } else {
        match key.as_str() {
            "zh-cn" | "zh-hans" => "Chinese (Simplified)".to_string(),
            "zh-tw" | "zh-hant" => "Chinese (Traditional)".to_string(),
            _ => label.to_string(),
        }
    };
    format!("{human} · {lang_tag}")
}

/// Discover sidecar WebVTT files next to the video: `{stem}.vtt`, `{stem}.{lang}.vtt`.
#[tauri::command]
pub fn get_subtitle_tracks(app: AppHandle, video_path: String) -> Result<Vec<SubtitleTrack>, String> {
    let path = allow_path(&app, &video_path)?;
    let parent = path
        .parent()
        .ok_or_else(|| "Video path has no parent directory".to_string())?;
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or_else(|| "Video file name is not valid UTF-8".to_string())?;

    let mut pairs = crate::utils::vtt_sidecars_for_stem(parent, stem).map_err(|e| e.to_string())?;
    crate::utils::drop_youtube_rewritten_vtt_sidecars(&mut pairs);
    crate::utils::sort_vtt_sidecars_lang_first(&mut pairs);

    let tracks = pairs
        .into_iter()
        .map(|(p, lang)| SubtitleTrack {
            label: subtitle_display_label(&lang),
            lang,
            src: p.to_string_lossy().to_string(),
        })
        .collect();

    Ok(tracks)
}

const MAX_SUBTITLE_VTT_BYTES: u64 = 6 * 1024 * 1024;

/// Read a local `.vtt` for `<track>` blob URLs (avoids cross-origin load from `asset.localhost` vs dev UI origin).
#[tauri::command]
pub fn read_local_subtitle_vtt(app: AppHandle, path: String) -> Result<String, String> {
    let p = allow_path(&app, &path)?;
    let is_vtt = p
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("vtt"));
    if !is_vtt {
        return Err("Path must be a .vtt file".to_string());
    }
    let meta = std::fs::metadata(&p).map_err(|e| e.to_string())?;
    if !meta.is_file() {
        return Err("Subtitle path is not a file".to_string());
    }
    let len = meta.len();
    if len > MAX_SUBTITLE_VTT_BYTES {
        return Err(format!(
            "Subtitle file too large ({} bytes; max {})",
            len, MAX_SUBTITLE_VTT_BYTES
        ));
    }
    std::fs::read_to_string(&p).map_err(|e| e.to_string())
}
