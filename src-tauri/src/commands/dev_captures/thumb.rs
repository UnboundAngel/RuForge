//! 512px JPEG grid thumbnails in `.thumbs/`, so the grid never decodes a 4K PNG or an mp4 per tile.
//! Clips get the shell's own poster (what Explorer shows), never a decode of the file here.

use std::fs;
use std::path::{Path, PathBuf};

use image::imageops::FilterType;
use image::{ImageEncoder, RgbImage};

use super::store::{modified_ms, prune_thumbs, stem, THUMBS_DIR};

const THUMB_WIDTH: u32 = 512;
const JPEG_QUALITY: u8 = 82;

/// Stable code the UI matches on when the capture was deleted outside the app.
pub const NOT_FOUND: &str = "not_found";

/// Returns the thumb path, building it when no fresh one exists for this name and mtime.
pub fn ensure(dir: &Path, name: &str, source: &Path) -> Result<PathBuf, String> {
    if !source.is_file() {
        return Err(format!("{NOT_FOUND}: capture file is gone"));
    }
    let stem = stem(name);
    let thumbs = dir.join(THUMBS_DIR);
    let file = format!("{stem}.{}.jpg", modified_ms(source));
    let out = thumbs.join(&file);
    if out.is_file() {
        return Ok(out);
    }
    fs::create_dir_all(&thumbs).map_err(|e| e.to_string())?;

    let rgb = if name.to_ascii_lowercase().ends_with(".mp4") {
        clip_poster(source)?
    } else {
        image::open(source).map_err(|e| e.to_string())?.to_rgb8()
    };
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
    prune_thumbs(dir, stem, &file);
    Ok(out)
}

#[cfg(not(windows))]
fn clip_poster(_source: &Path) -> Result<RgbImage, String> {
    Err("unsupported: clip posters need the Windows shell".into())
}

#[cfg(windows)]
fn clip_poster(source: &Path) -> Result<RgbImage, String> {
    let source = source.to_path_buf();
    // The shell image factory wants an STA, which pooled worker threads are not.
    std::thread::spawn(move || unsafe {
        let inited = windows::Win32::System::Com::CoInitializeEx(
            None,
            windows::Win32::System::Com::COINIT_APARTMENTTHREADED,
        )
        .is_ok();
        let out = shell_poster(&source);
        if inited {
            windows::Win32::System::Com::CoUninitialize();
        }
        out
    })
    .join()
    .map_err(|_| "poster thread panicked".to_string())?
}

#[cfg(windows)]
unsafe fn shell_poster(source: &Path) -> Result<RgbImage, String> {
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Foundation::SIZE;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
    };
    use windows::Win32::UI::Shell::{
        IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK, SIIGBF_THUMBNAILONLY,
    };

    let err = |e: windows::core::Error| e.to_string();
    let wide = HSTRING::from(source.as_os_str());
    let factory: IShellItemImageFactory =
        SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None).map_err(err)?;
    let size = SIZE { cx: THUMB_WIDTH as i32, cy: (THUMB_WIDTH * 9 / 16) as i32 };
    let hbm = factory
        .GetImage(size, SIIGBF_BIGGERSIZEOK | SIIGBF_THUMBNAILONLY)
        .map_err(err)?;

    let mut bm = BITMAP::default();
    let got = GetObjectW(hbm.into(), std::mem::size_of::<BITMAP>() as i32, Some(&mut bm as *mut BITMAP as *mut _));
    let (w, h) = (bm.bmWidth, bm.bmHeight.abs());
    if got == 0 || w <= 0 || h <= 0 {
        let _ = DeleteObject(hbm.into());
        return Err("shell returned an empty poster".into());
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
    let mut bgra = vec![0u8; (w * h * 4) as usize];
    let dc = CreateCompatibleDC(None);
    let lines = GetDIBits(dc, hbm, 0, h as u32, Some(bgra.as_mut_ptr().cast()), &mut bmi, DIB_RGB_COLORS);
    let _ = DeleteDC(dc);
    let _ = DeleteObject(hbm.into());
    if lines == 0 {
        return Err("could not read the poster pixels".into());
    }
    // Video frames are opaque, so the alpha byte is dropped as is.
    let rgb = bgra.chunks_exact(4).flat_map(|p| [p[2], p[1], p[0]]).collect();
    RgbImage::from_raw(w as u32, h as u32, rgb).ok_or_else(|| "poster size mismatch".to_string())
}
