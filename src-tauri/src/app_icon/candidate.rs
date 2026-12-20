//! Dev builds only: the candidate app icon under trial (Settings > Debugging). The raw glyph in
//! `icons/dev/candidate.png` is read from disk and drawn onto the house tile here, so dropping in
//! a new file under the same name shows everywhere the next time the toggle turns on, with no
//! rebuild and no hand-made tiles.

use std::collections::HashMap;
use std::io::Cursor;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use base64::Engine;
use image::imageops::{self, FilterType};
use image::{ImageFormat, Rgba, RgbaImage};
use tauri::image::Image;
use tauri::{AppHandle, Theme};

const SOURCE: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/icons/dev/candidate.png");
/// The in-app logo is shown up to ~124px on HiDPI, so it gets more pixels than the window icon.
const IN_APP_SIZE: u32 = 512;

static ENABLED: AtomicBool = AtomicBool::new(false);
static TILES: Mutex<Option<HashMap<(bool, u32), RgbaImage>>> = Mutex::new(None);

struct Palette {
    top: [f32; 3],
    bottom: [f32; 3],
    rim: [f32; 4],
    glow: [f32; 4],
}

const DARK: Palette = Palette {
    top: [34.0, 34.0, 40.0],
    bottom: [12.0, 12.0, 15.0],
    rim: [255.0, 255.0, 255.0, 0.10],
    glow: [240.0, 30.0, 50.0, 0.18],
};

const LIGHT: Palette = Palette {
    top: [252.0, 252.0, 253.0],
    bottom: [232.0, 232.0, 236.0],
    rim: [0.0, 0.0, 0.0, 0.12],
    glow: [240.0, 30.0, 50.0, 0.09],
};

fn enabled() -> bool {
    cfg!(debug_assertions) && ENABLED.load(Ordering::Relaxed)
}

/// The candidate tile for the window, taskbar and tray, or `None` when the toggle is off or the
/// source cannot be read (the normal icon stays).
pub(super) fn window_icon(theme: Theme) -> Option<Image<'static>> {
    if !enabled() {
        return None;
    }
    match tile(theme == Theme::Light, super::WINDOW_ICON_MAX) {
        Ok(t) => {
            let (w, h) = t.dimensions();
            Some(Image::new_owned(t.into_raw(), w, h))
        }
        Err(e) => {
            log::warn!("[ruforge] candidate app icon: {e}");
            None
        }
    }
}

fn tile(light: bool, size: u32) -> Result<RgbaImage, String> {
    let mut cache = TILES.lock().map_err(|_| "candidate icon cache poisoned".to_string())?;
    let cache = cache.get_or_insert_with(HashMap::new);
    if let Some(t) = cache.get(&(light, size)) {
        return Ok(t.clone());
    }
    let source = image::open(SOURCE).map_err(|e| format!("cannot read {SOURCE}: {e}"))?.to_rgba8();
    let t = compose(&source, if light { &LIGHT } else { &DARK }, size);
    cache.insert((light, size), t.clone());
    Ok(t)
}

/// Rounded tile with a vertical gradient, a soft glow behind the glyph and a hairline rim, the
/// glyph centered at 64% of the width. Matches the trial mockups at every size.
fn compose(source: &RgbaImage, p: &Palette, size: u32) -> RgbaImage {
    let n = size as f32;
    let unit = n / 2048.0;
    let inset = 56.0 * unit;
    let half = (n - 2.0 * inset) / 2.0;
    let radius = half * 2.0 * 0.225;
    let rim_width = (4.5 * unit).max(1.0);
    let glow_center = (0.5 * n, 0.54 * n);
    let glow_radius = 0.28 * n;
    let glow_sigma = 170.0 * unit;

    let mut out = RgbaImage::new(size, size);
    for (x, y, px) in out.enumerate_pixels_mut() {
        let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5);
        let sd = rounded_rect_sd(fx - n / 2.0, fy - n / 2.0, half, radius);
        let coverage = (0.5 - sd).clamp(0.0, 1.0);
        if coverage <= 0.0 {
            continue;
        }
        let t = fy / n;
        let mut c = [0.0f32; 3];
        for i in 0..3 {
            c[i] = p.top[i] + (p.bottom[i] - p.top[i]) * t;
        }
        let glow_d = ((fx - glow_center.0).powi(2) + (fy - glow_center.1).powi(2)).sqrt() - glow_radius;
        let glow = p.glow[3] / (1.0 + (1.702 * glow_d / glow_sigma).exp());
        blend(&mut c, &p.glow, glow);
        let rim = p.rim[3] * (rim_width + sd + 0.5).clamp(0.0, 1.0);
        blend(&mut c, &p.rim, rim);
        *px = Rgba([c[0] as u8, c[1] as u8, c[2] as u8, (coverage * 255.0).round() as u8]);
    }

    let glyph = fit_glyph(source, (n * 0.64).round() as u32);
    let gx = (size.saturating_sub(glyph.width()) / 2) as i64;
    let gy = (size.saturating_sub(glyph.height()) / 2) as i64 + (10.0 * unit).round() as i64;
    let mut layer = RgbaImage::new(size, size);
    imageops::overlay(&mut layer, &glyph, gx, gy);
    for (tile_px, g) in out.pixels_mut().zip(layer.pixels()) {
        let a = g[3] as f32 / 255.0;
        if a <= 0.0 || tile_px[3] == 0 {
            continue;
        }
        let mut c = [tile_px[0] as f32, tile_px[1] as f32, tile_px[2] as f32];
        blend(&mut c, &[g[0] as f32, g[1] as f32, g[2] as f32, 1.0], a);
        *tile_px = Rgba([c[0] as u8, c[1] as u8, c[2] as u8, tile_px[3]]);
    }
    out
}

/// Signed distance to a centered rounded square (negative inside).
fn rounded_rect_sd(x: f32, y: f32, half: f32, radius: f32) -> f32 {
    let qx = x.abs() - half + radius;
    let qy = y.abs() - half + radius;
    let outside = (qx.max(0.0).powi(2) + qy.max(0.0).powi(2)).sqrt();
    outside + qx.max(qy).min(0.0) - radius
}

fn blend(c: &mut [f32; 3], src: &[f32; 4], alpha: f32) {
    for i in 0..3 {
        c[i] = c[i] * (1.0 - alpha) + src[i] * alpha;
    }
}

/// Drops the source's faint speckle, crops to the glyph and scales it to `width`.
fn fit_glyph(source: &RgbaImage, width: u32) -> RgbaImage {
    let mut clean = source.clone();
    let (mut x0, mut y0, mut x1, mut y1) = (u32::MAX, u32::MAX, 0, 0);
    for (x, y, px) in clean.enumerate_pixels_mut() {
        if px[3] < 10 {
            px[3] = 0;
            continue;
        }
        x0 = x0.min(x);
        y0 = y0.min(y);
        x1 = x1.max(x);
        y1 = y1.max(y);
    }
    if x0 > x1 {
        return RgbaImage::new(1, 1);
    }
    let crop = imageops::crop_imm(&clean, x0, y0, x1 - x0 + 1, y1 - y0 + 1).to_image();
    let height = ((crop.height() as f32) * width as f32 / crop.width() as f32).round().max(1.0) as u32;
    imageops::resize(&crop, width.max(1), height, FilterType::Lanczos3)
}

/// Turns the candidate on or off for the window, taskbar and tray. Turning it on rereads the
/// source file. No-op in release builds.
#[tauri::command]
pub async fn set_candidate_app_icon(app: AppHandle, enabled: bool) {
    if !cfg!(debug_assertions) {
        return;
    }
    ENABLED.store(enabled, Ordering::Relaxed);
    if enabled {
        if let Ok(mut cache) = TILES.lock() {
            *cache = None;
        }
    }
    let theme = super::os_theme(&app);
    let _ = tauri::async_runtime::spawn_blocking(move || super::apply_brand_icons(&app, theme)).await;
}

/// The in-app logo for the candidate: the dark tile as a PNG data URL. Dev builds only.
#[tauri::command]
pub async fn candidate_app_icon_png() -> Result<String, String> {
    if !cfg!(debug_assertions) {
        return Err("The candidate app icon is only available in dev builds.".into());
    }
    tauri::async_runtime::spawn_blocking(|| {
        let t = tile(false, IN_APP_SIZE)?;
        let mut png = Vec::new();
        t.write_to(&mut Cursor::new(&mut png), ImageFormat::Png).map_err(|e| e.to_string())?;
        Ok(format!(
            "data:image/png;base64,{}",
            base64::engine::general_purpose::STANDARD.encode(png)
        ))
    })
    .await
    .map_err(|e| e.to_string())?
}
