use std::path::PathBuf;

use tauri::{AppHandle, Manager};
use tokio::sync::Semaphore;

const DEFAULT_EDGE: u32 = 256;
// Rows and tiles use 256; hero and player surfaces ask for the larger ones. Anything else falls back to 256.
const EDGES: [u32; 3] = [DEFAULT_EDGE, 640, 1024];
const JPEG_QUALITY: u8 = 82;

// Decoding a full cover is the costly part; a cold library scroll must not spawn dozens at once.
static DECODE_SLOTS: Semaphore = Semaphore::const_new(2);

/// Maps a client-supplied `w` onto an allowed edge.
pub fn edge_for(w: Option<u32>) -> u32 {
    w.filter(|w| EDGES.contains(w)).unwrap_or(DEFAULT_EDGE)
}

/// A square JPEG (at most `edge` px, never upscaled) for one cover, built once and kept in the app cache dir.
pub async fn variant(app: &AppHandle, id: &str, version: u64, edge: u32, source: PathBuf) -> Option<Vec<u8>> {
    let dir = app.path().app_cache_dir().ok()?.join("companion-art");
    // 256 keeps the original `-sq` name so covers already cached stay valid.
    let suffix = if edge == DEFAULT_EDGE { "sq".to_string() } else { edge.to_string() };
    let file = dir.join(format!("{id}-{version}-{suffix}.jpg"));
    if let Ok(bytes) = tokio::fs::read(&file).await {
        return Some(bytes);
    }
    let _slot = DECODE_SLOTS.acquire().await.ok()?;
    if let Ok(bytes) = tokio::fs::read(&file).await {
        return Some(bytes);
    }
    let prefix = format!("{id}-");
    tokio::task::spawn_blocking(move || {
        let bytes = encode(&source, edge)?;
        if std::fs::create_dir_all(&dir).is_ok() {
            // Older cover versions of this item are dead weight once a new one exists; other sizes of this version stay.
            if let Ok(entries) = std::fs::read_dir(&dir) {
                for e in entries.flatten() {
                    let name = e.file_name().to_string_lossy().into_owned();
                    let Some(rest) = name.strip_prefix(&prefix) else { continue };
                    let ver = rest.split('-').next().unwrap_or("");
                    // Digits only, so another id that merely starts with this one is never touched.
                    if !ver.is_empty() && ver.bytes().all(|b| b.is_ascii_digit()) && ver != version.to_string() {
                        let _ = std::fs::remove_file(e.path());
                    }
                }
            }
            let tmp = file.with_extension("tmp");
            if std::fs::write(&tmp, &bytes).is_ok() {
                let _ = std::fs::rename(&tmp, &file);
            }
        }
        Some(bytes)
    })
    .await
    .ok()
    .flatten()
}

fn encode(source: &std::path::Path, max_edge: u32) -> Option<Vec<u8>> {
    let mut img = image::open(source).ok()?;
    // The lock screen and Dynamic Island letterbox non-square art, so the cover is cut square here.
    let side = img.width().min(img.height());
    if img.width() != img.height() {
        img = img.crop_imm((img.width() - side) / 2, (img.height() - side) / 2, side, side);
    }
    let small = if side > max_edge {
        img.thumbnail(max_edge, max_edge)
    } else {
        img
    };
    let rgb = small.to_rgb8();
    let mut out = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut out, JPEG_QUALITY)
        .encode_image(&rgb)
        .ok()?;
    Some(out)
}
