//! 512px JPEG grid thumbnails in `.thumbs/`, so the grid never decodes a 4K PNG per tile.

use std::fs;
use std::path::{Path, PathBuf};

use image::imageops::FilterType;
use image::ImageEncoder;

use super::store::{modified_ms, THUMBS_DIR};

const THUMB_WIDTH: u32 = 512;
const JPEG_QUALITY: u8 = 82;

/// Drops older thumbs of the same capture. The part after `<stem>.` must be digits so `a.b` never eats `a`'s.
fn prune_stale(thumbs: &Path, stem: &str, keep: &str) {
    let Ok(read) = fs::read_dir(thumbs) else { return };
    let prefix = format!("{stem}.");
    for entry in read.flatten() {
        let file = entry.file_name();
        let Some(file) = file.to_str() else { continue };
        let Some(mid) = file.strip_prefix(&prefix).and_then(|r| r.strip_suffix(".jpg")) else {
            continue;
        };
        if file != keep && !mid.is_empty() && mid.bytes().all(|b| b.is_ascii_digit()) {
            let _ = fs::remove_file(entry.path());
        }
    }
}

/// Returns the thumb path, building it when no fresh one exists for this name and mtime.
pub fn ensure(dir: &Path, name: &str, source: &Path) -> Result<PathBuf, String> {
    let stem = name.rsplit_once('.').map_or(name, |(s, _)| s);
    let thumbs = dir.join(THUMBS_DIR);
    let file = format!("{stem}.{}.jpg", modified_ms(source));
    let out = thumbs.join(&file);
    if out.is_file() {
        return Ok(out);
    }
    fs::create_dir_all(&thumbs).map_err(|e| e.to_string())?;

    let rgb = image::open(source).map_err(|e| e.to_string())?.to_rgb8();
    let (w, h) = rgb.dimensions();
    let rgb = if w > THUMB_WIDTH {
        let nh = (u64::from(h) * u64::from(THUMB_WIDTH) / u64::from(w)).max(1) as u32;
        image::imageops::resize(&rgb, THUMB_WIDTH, nh, FilterType::Triangle)
    } else {
        rgb
    };

    let tmp = thumbs.join(format!("{file}.tmp"));
    let written = fs::File::create(&tmp).map_err(|e| e.to_string()).and_then(|f| {
        image::codecs::jpeg::JpegEncoder::new_with_quality(f, JPEG_QUALITY)
            .write_image(rgb.as_raw(), rgb.width(), rgb.height(), image::ExtendedColorType::Rgb8)
            .map_err(|e| e.to_string())
    });
    if let Err(e) = written.and_then(|()| fs::rename(&tmp, &out).map_err(|e| e.to_string())) {
        let _ = fs::remove_file(&tmp);
        return Err(e);
    }
    prune_stale(&thumbs, stem, &file);
    Ok(out)
}
