//! Black bars baked into a cover file, which `object-cover` cannot remove.

use image::{DynamicImage, Rgba};

const SAMPLE_W: u32 = 128;
const DARK_LUMA: f32 = 16.0;
const MAX_DARK_VARIANCE: f32 = 40.0;
const MIN_BAR: f32 = 0.04;
const MAX_ZOOM: f32 = 4.0;
const SYMMETRY_TOLERANCE: f32 = 0.25;
const LIT_LUMA: f32 = 6.0;
const MIN_LIT_BOTH_EDGES: f32 = 0.9;

fn luma(pixel: &Rgba<u8>) -> f32 {
    let [r, g, b, _] = pixel.0.map(f32::from);
    0.2126 * r + 0.7152 * g + 0.0722 * b
}

/// Transparent padding is not a black bar, whatever color hides under it.
fn line_is_bar<'a>(line: impl Iterator<Item = &'a Rgba<u8>>) -> bool {
    let (mut n, mut sum, mut sum_sq) = (0.0, 0.0, 0.0);
    for pixel in line {
        if pixel.0[3] < 250 {
            return false;
        }
        let luma = luma(pixel);
        n += 1.0;
        sum += luma;
        sum_sq += luma * luma;
    }
    let mean = sum / n;
    mean < DARK_LUMA && sum_sq / n - mean * mean < MAX_DARK_VARIANCE
}

/// `(start, length)` to keep along one axis of `len` pixels, scanned as `lines` sample lines.
fn keep_span<'a, L: Iterator<Item = &'a Rgba<u8>>>(len: u32, lines: u32, line: impl Fn(u32) -> L) -> (u32, u32) {
    let is_bar = |i| line_is_bar(line(i));
    let a = (0..lines).take_while(|&i| is_bar(i)).count() as u32;
    let b = (0..lines - a).take_while(|&i| is_bar(lines - 1 - i)).count() as u32;
    let (top, bottom) = (a as f32 / lines as f32, b as f32 / lines as f32);
    let diff = (top - bottom).abs();
    // Baked bars are symmetric; a one-sided dark band is just a dark picture.
    let paired = top > MIN_BAR && bottom > MIN_BAR && (diff * lines as f32 <= 2.0 || diff <= top.max(bottom) * SYMMETRY_TOLERANCE);
    // One extra sample per side: the line straddling the edge would leave a dark sliver.
    let (top, bottom) = ((a + 1) as f32 / lines as f32, (b + 1) as f32 / lines as f32);
    let keep = 1.0 - top - bottom;
    if !paired || keep < 1.0 / MAX_ZOOM {
        return (0, len);
    }
    // A bar ends at the full width of a picture. Text or a logo on black only lights part of the line.
    let black = line(0).map(luma).sum::<f32>() / line(0).count() as f32;
    let lit = |i| line(i).filter(|p| luma(p) > black + LIT_LUMA).count() as f32 / line(i).count() as f32;
    if lit(a + 1) + lit(lines - 2 - b) < MIN_LIT_BOTH_EDGES {
        return (0, len);
    }
    let size = ((len as f32 * keep).round() as u32).clamp(1, len);
    let start = (len as f32 * ((top + 1.0 - bottom) / 2.0 - keep / 2.0)).round().max(0.0) as u32;
    (start.min(len - size), size)
}

/// The picture without its bars, or `None` when it has none.
pub fn crop_bars(img: &DynamicImage) -> Option<DynamicImage> {
    let (w, h) = (img.width(), img.height());
    if w < 4 || h < 4 {
        return None;
    }
    let sample_h = (u64::from(SAMPLE_W) * u64::from(h) / u64::from(w)).clamp(4, 1024) as u32;
    let sample = img.thumbnail_exact(SAMPLE_W, sample_h).to_rgba8();
    let sample = &sample;
    let (x, cw) = keep_span(w, SAMPLE_W, |x| (0..sample_h).map(move |y| sample.get_pixel(x, y)));
    let (y, ch) = keep_span(h, sample_h, |y| (0..SAMPLE_W).map(move |x| sample.get_pixel(x, y)));
    ((cw, ch) != (w, h)).then(|| img.crop_imm(x, y, cw, ch))
}

/// Which cached copy a local image URL asks for. `Full` (`cover=1`) is made only when the file has bars.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Wanted {
    Thumb,
    Full,
}

pub fn wanted_copy(query: Option<&str>) -> Option<Wanted> {
    let has = |key: &str| query.is_some_and(|q| q.split('&').any(|kv| kv.strip_prefix(key).is_some_and(|v| !v.is_empty())));
    if has("thumb=") {
        Some(Wanted::Thumb)
    } else {
        has("cover=").then_some(Wanted::Full)
    }
}

/// YouTube's 4:3 thumbnail files have bars baked in; `mqdefault` is the same picture at 16:9.
/// The query goes too: a signature (`sqp`/`rs`) does not match the new name.
pub fn unbarred_thumbnail_url(url: String) -> String {
    let path = url.split(['?', '#']).next().unwrap_or("");
    let Some(rest) = ["https://", "http://", "//"].iter().find_map(|p| path.strip_prefix(p)) else {
        return url;
    };
    match rest.split('/').collect::<Vec<_>>()[..] {
        [host, "vi" | "vi_webp", id, file]
            if (host == "ytimg.com" || host.ends_with(".ytimg.com"))
                && matches!(file.split_once('.'), Some(("default" | "hqdefault" | "sddefault" | "0", "jpg" | "webp"))) =>
        {
            format!("https://i.ytimg.com/vi/{id}/mqdefault.jpg")
        }
        _ => url,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::RgbImage;

    /// 480x360 bright picture, black wherever `dark` says so.
    fn cover(dark: impl Fn(u32, u32) -> bool) -> DynamicImage {
        DynamicImage::ImageRgb8(RgbImage::from_fn(480, 360, |x, y| {
            image::Rgb(if dark(x, y) { [0, 0, 0] } else { [180, 90, 60] })
        }))
    }

    fn cropped_size(img: &DynamicImage) -> Option<(u32, u32)> {
        crop_bars(img).map(|c| (c.width(), c.height()))
    }

    fn assert_no_black(img: &DynamicImage) {
        assert!(img.to_rgb8().pixels().all(|p| p.0 == [180, 90, 60]));
    }

    #[test]
    fn crops_bars_top_and_bottom() {
        let out = crop_bars(&cover(|_, y| !(45..315).contains(&y))).expect("cropped");
        assert_eq!(out.width(), 480);
        assert!((255..=270).contains(&out.height()), "{}", out.height());
        assert_no_black(&out);
    }

    #[test]
    fn crops_bars_at_the_sides() {
        let out = crop_bars(&cover(|x, _| !(60..420).contains(&x))).expect("cropped");
        assert_eq!(out.height(), 360);
        assert!((345..=360).contains(&out.width()), "{}", out.width());
        assert_no_black(&out);
    }

    #[test]
    fn leaves_a_one_sided_dark_band() {
        assert_eq!(cropped_size(&cover(|_, y| y < 90)), None);
    }

    #[test]
    fn leaves_an_all_black_picture() {
        assert_eq!(cropped_size(&cover(|_, _| true)), None);
    }

    #[test]
    fn leaves_a_clean_picture() {
        assert_eq!(cropped_size(&cover(|_, _| false)), None);
    }

    #[test]
    fn rewrites_only_barred_youtube_files() {
        let clean = "https://i.ytimg.com/vi/abc/mqdefault.jpg";
        for barred in [
            "https://i.ytimg.com/vi/abc/default.jpg",
            "//i.ytimg.com/vi/abc/hqdefault.jpg?sqp=x&rs=y",
            "https://i9.ytimg.com/vi/abc/sddefault.jpg",
            "https://img.ytimg.com/vi/abc/0.jpg",
            "https://i.ytimg.com/vi_webp/abc/hqdefault.webp",
        ] {
            assert_eq!(unbarred_thumbnail_url(barred.into()), clean, "{barred}");
        }
        for kept in [
            clean,
            "https://i.ytimg.com/vi/abc/maxresdefault.jpg",
            "https://i.ytimg.com/vi/abc/hq720.jpg?sqp=x",
            "https://i9.ytimg.com/s_p/OLAK/hqdefault.jpg?sqp=x",
            "https://lh3.googleusercontent.com/vi/abc/hqdefault.jpg",
            "https://notytimg.com/vi/abc/hqdefault.jpg",
        ] {
            assert_eq!(unbarred_thumbnail_url(kept.into()), kept);
        }
    }

    #[test]
    fn full_size_copy_is_opt_in() {
        assert_eq!(wanted_copy(Some("v=1.0&cover=1")), Some(Wanted::Full));
        assert_eq!(wanted_copy(Some("v=1.0&thumb=128")), Some(Wanted::Thumb));
        assert_eq!(wanted_copy(Some("v=1.0")), None);
        assert_eq!(wanted_copy(None), None);
    }

    #[test]
    fn leaves_a_thin_strip_on_black() {
        assert_eq!(cropped_size(&cover(|_, y| !(170..190).contains(&y))), None);
    }

    #[test]
    fn leaves_text_or_a_logo_on_black() {
        assert_eq!(cropped_size(&cover(|x, y| !(160..320).contains(&x) || !(120..240).contains(&y))), None);
    }
}
