//! The drag card as GTK's own drag icon. While GTK runs a drag it owns the pointer and draws only
//! the icon it was given, so the card has to be that icon rather than a window chasing the cursor.

use std::cell::Cell;
use std::f64::consts::{FRAC_PI_2, PI};
use std::path::Path;

use gtk::gdk_pixbuf::{Colorspace, Pixbuf};
use gtk::prelude::*;
use gtk::{cairo, glib};
use image::imageops::FilterType;
use tauri::{AppHandle, Manager};

use super::card_window;
use crate::cover_bars;
use crate::asset_protocol::resolve_in_scope;
use crate::cover_thumbs::is_thumbable_ext;

/// Sizes and colors follow `.rf-music-drag-ghost` in `src/styles/music-drag.css`, so the card
/// does not change look when the drag leaves the window.
const CSS: &str = "
.rf-drag-icon {
  background-color: #0f0f0f;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  padding: 4px 12px 4px 4px;
}
.rf-drag-icon-title { color: #f5f5f4; font-size: 12.5px; font-weight: 600; }
.rf-drag-icon-subtitle { color: #a8a29e; font-size: 11.5px; }
";
const COVER_PX: i32 = 32;
const COVER_RADIUS: f64 = 6.0;
const COVER_EMPTY: f64 = 0x1c as f64 / 255.0;
/// Twice the drawn size keeps the cover sharp at 200% scaling.
const COVER_DECODE_PX: u32 = 64;
/// The card page caps at 236 px; this is about as many characters at the title's size.
const MAX_CHARS: usize = 28;
/// The in-app card sits this far past the cursor, so it does not jump when the drag leaves.
const CURSOR_OFFSET: i32 = 14;
/// RuForge's own covers are far smaller; anything bigger is not worth decoding for 32 px.
const MAX_COVER_BYTES: u64 = 16 * 1024 * 1024;
const MAX_COVER_SIDE: u32 = 8192;

/// Gathered off the UI thread. The cover stays plain RGBA until it reaches GTK, since GDK objects
/// cannot cross threads.
pub struct DragIcon {
    title: String,
    subtitle: String,
    cover: Option<Vec<u8>>,
}

impl DragIcon {
    /// Blocking: reads and decodes the cover the page named for this drag.
    pub fn load(app: &AppHandle, first_file: &Path) -> Self {
        match card_window::current_card() {
            Some(card) => Self {
                title: card.title,
                subtitle: card.subtitle,
                cover: card.cover.and_then(|raw| decode_cover(app, raw)),
            },
            None => Self {
                title: first_file.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
                subtitle: String::new(),
                cover: None,
            },
        }
    }

    /// Returns the card, so the drag can hide it while it is back over RuForge.
    pub fn attach(&self, context: &gtk::gdk::DragContext, scale: i32) -> gtk::Widget {
        install_css();
        let card = gtk::Box::new(gtk::Orientation::Horizontal, 9);
        card.style_context().add_class("rf-drag-icon");
        if let Some(surface) = self.cover_surface(scale.max(1)) {
            card.add(&gtk::Image::from_surface(Some(&surface)));
        }
        let text = gtk::Box::new(gtk::Orientation::Vertical, 1);
        text.set_valign(gtk::Align::Center);
        text.add(&label(&self.title, "rf-drag-icon-title"));
        if !self.subtitle.is_empty() {
            text.add(&label(&self.subtitle, "rf-drag-icon-subtitle"));
        }
        card.add(&text);
        card.show_all();
        // GTK parents the card in its icon window and drops it with that window at the drag's end.
        context.drag_set_icon_widget(&card, -CURSOR_OFFSET, -CURSOR_OFFSET);
        card.upcast()
    }

    fn cover_surface(&self, scale: i32) -> Option<cairo::ImageSurface> {
        let side = COVER_PX * scale;
        let surface = cairo::ImageSurface::create(cairo::Format::ARgb32, side, side).ok()?;
        surface.set_device_scale(f64::from(scale), f64::from(scale));
        let cr = cairo::Context::new(&surface).ok()?;
        rounded_square(&cr, f64::from(COVER_PX), COVER_RADIUS);
        cr.clip();
        cr.set_source_rgb(COVER_EMPTY, COVER_EMPTY, COVER_EMPTY);
        cr.paint().ok()?;
        if let Some(rgba) = &self.cover {
            let px = COVER_DECODE_PX as i32;
            let pixbuf = Pixbuf::from_bytes(&glib::Bytes::from(rgba.as_slice()), Colorspace::Rgb, true, 8, px, px, px * 4);
            let fit = f64::from(COVER_PX) / f64::from(px);
            cr.scale(fit, fit);
            cr.set_source_pixbuf(&pixbuf, 0.0, 0.0);
            cr.paint().ok()?;
        }
        drop(cr);
        Some(surface)
    }
}

/// Only what the card page could already show: an image the asset protocol would serve.
fn decode_cover(app: &AppHandle, raw: String) -> Option<Vec<u8>> {
    if !is_thumbable_ext(&raw) {
        return None;
    }
    let file = resolve_in_scope(raw, &app.asset_protocol_scope()).ok()?;
    if std::fs::metadata(&file.canonical).ok()?.len() > MAX_COVER_BYTES {
        return None;
    }
    let mut reader = image::ImageReader::open(&file.canonical).ok()?.with_guessed_format().ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(MAX_COVER_SIDE);
    limits.max_image_height = Some(MAX_COVER_SIDE);
    reader.limits(limits);
    let cover = reader.decode().ok()?;
    let cover = cover_bars::crop_bars(&cover).unwrap_or(cover);
    Some(cover.resize_to_fill(COVER_DECODE_PX, COVER_DECODE_PX, FilterType::Triangle).to_rgba8().into_raw())
}

/// Shortened here rather than by GTK: GTK shows its icon window at 24x24 before the card goes in, and
/// a shown window only grows to its child's minimum size. An ellipsizing label's minimum is the
/// ellipsis alone, so the title and subtitle came out as two rows of dots. A label that never
/// ellipsizes has its full text as its minimum.
fn shortened(text: &str) -> String {
    match text.char_indices().nth(MAX_CHARS) {
        Some((cut, _)) => format!("{}\u{2026}", text[..cut].trim_end()),
        None => text.to_string(),
    }
}

fn label(text: &str, class: &str) -> gtk::Label {
    let label = gtk::Label::new(Some(&shortened(text)));
    label.set_xalign(0.0);
    label.set_single_line_mode(true);
    label.style_context().add_class(class);
    label
}

fn rounded_square(cr: &cairo::Context, side: f64, r: f64) {
    cr.new_sub_path();
    cr.arc(side - r, r, r, -FRAC_PI_2, 0.0);
    cr.arc(side - r, side - r, r, 0.0, FRAC_PI_2);
    cr.arc(r, side - r, r, FRAC_PI_2, PI);
    cr.arc(r, r, r, PI, PI + FRAC_PI_2);
    cr.close_path();
}

/// Screen-wide but keyed on the card's own classes, so it touches no other widget.
fn install_css() {
    thread_local!(static INSTALLED: Cell<bool> = const { Cell::new(false) });
    let Some(screen) = gtk::gdk::Screen::default() else {
        return;
    };
    if INSTALLED.with(|done| done.replace(true)) {
        return;
    }
    let provider = gtk::CssProvider::new();
    if provider.load_from_data(CSS.as_bytes()).is_ok() {
        gtk::StyleContext::add_provider_for_screen(&screen, &provider, gtk::STYLE_PROVIDER_PRIORITY_APPLICATION);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_short_text_whole() {
        assert_eq!(shortened("Wake Up"), "Wake Up");
        assert_eq!(shortened(&"a".repeat(MAX_CHARS)), "a".repeat(MAX_CHARS));
    }

    #[test]
    fn cuts_long_text_on_a_char_boundary() {
        let long = "é".repeat(MAX_CHARS + 5);
        assert_eq!(shortened(&long), format!("{}\u{2026}", "é".repeat(MAX_CHARS)));
        assert_eq!(shortened(&format!("{} tail", "a".repeat(MAX_CHARS - 1))), format!("{}\u{2026}", "a".repeat(MAX_CHARS - 1)));
    }
}
