//! Game icons pulled from local files (the exe through the Windows shell, or an Xbox install's logo),
//! so they work offline and nothing about the user's games leaves the machine. Cached as
//! `app_cache_dir/game-icons-2/<game id>.png`.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use base64::Engine;
use tauri::{AppHandle, Manager};

/// Empty ping to the main window after the poller cached an icon, so cards pick it up without
/// polling for it on every game state change.
pub const ICON_CACHED_EVENT: &str = "game-icon-cached";

/// How long a failed drive scan for a built-in's local art is trusted. Installing the game while
/// RuForge runs shows up after this at the latest.
const MISS_TTL: Duration = Duration::from_secs(5 * 60);

fn misses() -> &'static Mutex<HashMap<String, Instant>> {
    static MISSES: OnceLock<Mutex<HashMap<String, Instant>>> = OnceLock::new();
    MISSES.get_or_init(Default::default)
}

pub(crate) fn recently_missed(key: &str) -> bool {
    misses()
        .lock()
        .ok()
        .and_then(|m| m.get(key).copied())
        .is_some_and(|at| at.elapsed() < MISS_TTL)
}

pub(crate) fn note_miss(key: &str) {
    if let Ok(mut m) = misses().lock() {
        m.insert(key.to_string(), Instant::now());
    }
}

/// Cache files are replaced whole, so a crash or a second writer never leaves a half-written image.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    static SEQ: AtomicU64 = AtomicU64::new(0);
    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let tmp = path.with_file_name(format!(
        "{name}.{}.tmp",
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    std::fs::write(&tmp, bytes)?;
    std::fs::rename(&tmp, path).inspect_err(|_| {
        let _ = std::fs::remove_file(&tmp);
    })
}

/// Versioned so a change to how icons are picked replaces icons cached the old way.
const ICON_DIR: &str = "game-icons-2";
pub const CACHE_ICON_PX: u32 = 128;
pub const PICKER_ICON_PX: u32 = 64;

/// Ids name cache files, so anything that could walk out of the folder is refused.
fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 80
        && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn icon_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_cache_dir().ok().map(|d| d.join(ICON_DIR))
}

fn icon_path(app: &AppHandle, id: &str) -> Option<PathBuf> {
    if !valid_id(id) {
        return None;
    }
    icon_dir(app).map(|d| d.join(format!("{id}.png")))
}

pub fn has_icon(app: &AppHandle, id: &str) -> bool {
    icon_path(app, id).is_some_and(|p| p.is_file())
}

pub fn png_data_url(png: &[u8]) -> String {
    format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(png)
    )
}

/// Xbox app install folders (under `<drive>:\XboxGames`) that hold a built-in game's logo.
/// Minecraft Java runs as `javaw.exe`, whose icon is Java's, so its logo has to come from here.
fn builtin_package_dirs(id: &str) -> &'static [&'static str] {
    match id {
        "minecraft-bedrock" => &["Minecraft for Windows"],
        "minecraft-java" => &["Minecraft- Java Edition", "Minecraft Launcher"],
        _ => &[],
    }
}

fn xbox_game_roots() -> impl Iterator<Item = PathBuf> {
    (b'C'..=b'Z')
        .map(|drive| PathBuf::from(format!("{}:\\XboxGames", drive as char)))
        .filter(|root| root.is_dir())
}

fn builtin_logo_png(id: &str, px: u32) -> Option<Vec<u8>> {
    let names = builtin_package_dirs(id);
    if names.is_empty() {
        return None;
    }
    xbox_game_roots().find_map(|root| {
        names
            .iter()
            .find_map(|name| package_logo_in(&root.join(name).join("Content"), px))
    })
}

/// Splash art inside an Xbox install. Bedrock's own splash is the Mojang logo, so both editions
/// use the Java package's Minecraft splash.
struct BuiltinSplash {
    dir: &'static str,
    file: &'static str,
    /// 2:3 window (x, y, w, h as fractions of the splash) that sits fully inside the art, so the
    /// poster is full-bleed instead of art floating on the splash background.
    cover: (f32, f32, f32, f32),
}

fn builtin_splash(id: &str) -> Option<BuiltinSplash> {
    match id {
        "minecraft-bedrock" | "minecraft-java" => Some(BuiltinSplash {
            dir: "Minecraft- Java Edition",
            file: "SplashScreen.png",
            cover: (0.137, 0.264, 0.189, 0.507),
        }),
        _ => None,
    }
}

const HERO_WIDTH_PX: u32 = 1280;
const COVER_WIDTH_PX: u32 = 360;

fn jpeg_bytes(img: &image::DynamicImage) -> Option<Vec<u8>> {
    let mut out = std::io::Cursor::new(Vec::new());
    img.to_rgb8()
        .write_to(&mut out, image::ImageFormat::Jpeg)
        .ok()?;
    Some(out.into_inner())
}

fn builtin_art_jpegs(id: &str) -> Option<(Vec<u8>, Vec<u8>)> {
    let splash = builtin_splash(id)?;
    let path = xbox_game_roots()
        .map(|root| root.join(splash.dir).join("Content").join(splash.file))
        .find(|p| p.is_file())?;
    let img = image::open(path).ok()?;
    let (w, h) = (img.width() as f32, img.height() as f32);
    let (cx, cy, cw, ch) = splash.cover;
    let cover = img
        .crop_imm((cx * w) as u32, (cy * h) as u32, (cw * w) as u32, (ch * h) as u32)
        .resize_exact(COVER_WIDTH_PX, COVER_WIDTH_PX * 3 / 2, image::imageops::FilterType::Triangle);
    let hero = if img.width() > HERO_WIDTH_PX {
        img.resize(HERO_WIDTH_PX, u32::MAX, image::imageops::FilterType::Triangle)
    } else {
        img
    };
    Some((jpeg_bytes(&hero)?, jpeg_bytes(&cover)?))
}

#[derive(serde::Serialize)]
pub struct BuiltinArt {
    hero: String,
    cover: String,
}

fn jpeg_data_url(bytes: &[u8]) -> String {
    format!(
        "data:image/jpeg;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    )
}

/// Banner and poster art for built-ins installed through the Xbox app, cached beside the icon.
#[tauri::command]
pub async fn game_art_get(app: AppHandle, id: String) -> Option<BuiltinArt> {
    if builtin_splash(&id).is_none() || !valid_id(&id) {
        return None;
    }
    tauri::async_runtime::spawn_blocking(move || {
        let dir = icon_dir(&app)?;
        let hero_path = dir.join(format!("{id}-hero.jpg"));
        let cover_path = dir.join(format!("{id}-cover.jpg"));
        let miss_key = format!("art:{id}");
        let (hero, cover) = match (std::fs::read(&hero_path), std::fs::read(&cover_path)) {
            (Ok(h), Ok(c)) => (h, c),
            _ => {
                if recently_missed(&miss_key) {
                    return None;
                }
                let Some((h, c)) = builtin_art_jpegs(&id) else {
                    note_miss(&miss_key);
                    return None;
                };
                let _ = std::fs::create_dir_all(&dir);
                let _ = write_atomic(&hero_path, &h);
                let _ = write_atomic(&cover_path, &c);
                (h, c)
            }
        };
        Some(BuiltinArt {
            hero: jpeg_data_url(&hero),
            cover: jpeg_data_url(&cover),
        })
    })
    .await
    .ok()
    .flatten()
}

/// `exe_path` is None when the game has not been seen running yet.
pub fn save_icon(app: &AppHandle, id: &str, exe_path: Option<&str>) -> Result<(), String> {
    let path = icon_path(app, id).ok_or("invalid game id")?;
    let png = if builtin_package_dirs(id).is_empty() {
        exe_path.and_then(|p| extract_png(p, CACHE_ICON_PX))
    } else {
        builtin_logo_png(id, CACHE_ICON_PX)
            .or_else(|| exe_path.and_then(|p| package_logo_png(p, CACHE_ICON_PX)))
    }
    .ok_or("no icon in that program")?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    write_atomic(&path, &png).map_err(|e| e.to_string())
}

/// Caches the icon of a game's first run without blocking the caller: the drive scan and shell
/// call behind it have no time limit.
pub fn save_icon_in_background(app: AppHandle, id: String, exe_path: String) {
    std::thread::Builder::new()
        .name("game-icon".into())
        .spawn(move || {
            match save_icon(&app, &id, Some(&exe_path)) {
                Ok(()) => announce_icon_cached(&app),
                Err(e) => log::warn!("[games] icon for {id} not saved: {e}"),
            }
        })
        .ok();
}

/// Empty ping: the Explorer webview can hear default-target emits, so the page pulls icons itself.
pub(crate) fn announce_icon_cached(app: &AppHandle) {
    use tauri::{Emitter, EventTarget};
    let _ = app.emit_to(EventTarget::webview_window("main"), ICON_CACHED_EVENT, ());
}

pub fn extract_png(exe_path: &str, px: u32) -> Option<Vec<u8>> {
    package_logo_png(exe_path, px).or_else(|| imp::extract_png(exe_path, px))
}

/// Xbox PC (GDK) games ship a placeholder exe icon; their real art is the logo named in
/// `MicrosoftGame.config` beside the exe.
fn package_logo_png(exe_path: &str, px: u32) -> Option<Vec<u8>> {
    package_logo_in(std::path::Path::new(exe_path).parent()?, px)
}

fn package_logo_in(dir: &std::path::Path, px: u32) -> Option<Vec<u8>> {
    let config = std::fs::read_to_string(dir.join("MicrosoftGame.config")).ok()?;
    let logo = ["Square150x150Logo", "Square480x480Logo", "StoreLogo"]
        .iter()
        .find_map(|attr| xml_attr(&config, attr))?;
    let rel = std::path::Path::new(&logo);
    if rel.is_absolute()
        || rel
            .components()
            .any(|c| !matches!(c, std::path::Component::Normal(_)))
    {
        return None;
    }
    let img = image::open(dir.join(rel)).ok()?;
    let img = img.resize(px, px, image::imageops::FilterType::Lanczos3);
    let mut out = std::io::Cursor::new(Vec::new());
    img.write_to(&mut out, image::ImageFormat::Png).ok()?;
    Some(out.into_inner())
}

fn xml_attr(xml: &str, name: &str) -> Option<String> {
    let key = format!("{name}=\"");
    let start = xml.find(&key)? + key.len();
    let len = xml[start..].find('"')?;
    let value = xml[start..start + len].trim();
    (!value.is_empty()).then(|| value.to_string())
}

#[tauri::command]
pub async fn game_icon_save(app: AppHandle, id: String, exe_path: String) -> Result<(), String> {
    // Only a local program: a shortcut or other file would hand the shell something to resolve,
    // and a network path makes Windows contact that server.
    let path = std::path::Path::new(&exe_path);
    let is_exe = path.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe"));
    if !is_exe || exe_path.trim_start().starts_with(['\\', '/']) || !path.is_file() {
        return Err("program not found".into());
    }
    tauri::async_runtime::spawn_blocking(move || save_icon(&app, &id, Some(&exe_path)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn game_icon_delete(app: AppHandle, id: String) {
    if let Some(path) = icon_path(&app, &id) {
        let _ = std::fs::remove_file(path);
    }
    if valid_id(&id) {
        if let Some(dir) = icon_dir(&app) {
            for suffix in ["hero", "cover"] {
                let _ = std::fs::remove_file(dir.join(format!("{id}-{suffix}.jpg")));
            }
        }
    }
}

/// Data URLs for the ids that have a cached icon. Built-ins installed through the Xbox app get
/// theirs on first ask, before the game has ever run.
#[tauri::command]
pub async fn game_icons_get(app: AppHandle, ids: Vec<String>) -> HashMap<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        ids.into_iter()
            .filter_map(|id| {
                let path = icon_path(&app, &id)?;
                if !path.is_file() && !builtin_package_dirs(&id).is_empty() {
                    let miss_key = format!("icon:{id}");
                    if !recently_missed(&miss_key) && save_icon(&app, &id, None).is_err() {
                        note_miss(&miss_key);
                    }
                }
                let bytes = std::fs::read(path).ok()?;
                Some((id, png_data_url(&bytes)))
            })
            .collect()
    })
    .await
    .unwrap_or_default()
}

#[cfg(windows)]
mod imp {
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Foundation::SIZE;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP,
    };
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Shell::{
        IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY,
    };

    /// The shell image factory wants an STA, which Tauri's worker threads are not.
    pub fn extract_png(exe_path: &str, px: u32) -> Option<Vec<u8>> {
        let path = exe_path.to_string();
        std::thread::spawn(move || unsafe {
            let inited = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let out = extract_on_sta(&path, px);
            if inited {
                CoUninitialize();
            }
            out
        })
        .join()
        .ok()
        .flatten()
    }

    unsafe fn extract_on_sta(path: &str, px: u32) -> Option<Vec<u8>> {
        let wide = HSTRING::from(path);
        let factory: IShellItemImageFactory =
            SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None).ok()?;
        let size = SIZE {
            cx: px as i32,
            cy: px as i32,
        };
        let hbm = factory
            .GetImage(size, SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK)
            .ok()?;
        let rgba = bitmap_rgba(hbm);
        let _ = DeleteObject(hbm.into());
        let (w, h, rgba) = rgba?;
        encode_png(w, h, &rgba)
    }

    unsafe fn bitmap_rgba(hbm: HBITMAP) -> Option<(u32, u32, Vec<u8>)> {
        let mut bm = BITMAP::default();
        if GetObjectW(
            hbm.into(),
            std::mem::size_of::<BITMAP>() as i32,
            Some(&mut bm as *mut BITMAP as *mut _),
        ) == 0
        {
            return None;
        }
        let (w, h) = (bm.bmWidth, bm.bmHeight.abs());
        if w <= 0 || h <= 0 {
            return None;
        }
        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut px = vec![0u8; (w * h * 4) as usize];
        let dc = CreateCompatibleDC(None);
        let lines = GetDIBits(
            dc,
            hbm,
            0,
            h as u32,
            Some(px.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );
        let _ = DeleteDC(dc);
        if lines == 0 {
            return None;
        }
        // Shell bitmaps are premultiplied BGRA; PNG wants straight RGBA.
        let mut rgba = Vec::with_capacity(px.len());
        for c in px.chunks_exact(4) {
            let a = c[3] as u32;
            let un = |v: u8| {
                if a == 0 {
                    0
                } else {
                    ((v as u32 * 255 + a / 2) / a).min(255) as u8
                }
            };
            rgba.extend_from_slice(&[un(c[2]), un(c[1]), un(c[0]), c[3]]);
        }
        Some((w as u32, h as u32, rgba))
    }

    fn encode_png(w: u32, h: u32, rgba: &[u8]) -> Option<Vec<u8>> {
        let mut out = Vec::new();
        {
            let mut enc = png::Encoder::new(&mut out, w, h);
            enc.set_color(png::ColorType::Rgba);
            enc.set_depth(png::BitDepth::Eight);
            let mut writer = enc.write_header().ok()?;
            writer.write_image_data(rgba).ok()?;
        }
        Some(out)
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn extract_png(_exe_path: &str, _px: u32) -> Option<Vec<u8>> {
        None
    }
}
