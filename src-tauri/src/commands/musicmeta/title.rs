// ---- Title cleaning -------------------------------------------------------

/// Strip YouTube noise so the raw title matches MusicBrainz canonical form.
/// Operates on suffixes only; do not mutate artist-feat patterns mid-string.
pub fn clean_music_title(raw: &str) -> String {
    let mut s = raw.trim().to_string();
    if s.is_empty() {
        return s;
    }

    // Label uploads tack on "| Genre | NCS - Copyright Free Music"; the full-width bar is how
    // yt-dlp writes `|` into Windows filenames.
    let cut = [s.find(" | "), s.find('\u{FF5C}')].into_iter().flatten().min();
    if let Some(idx) = cut {
        let head = s[..idx].trim();
        if !head.is_empty() {
            s = head.to_string();
        }
    }

    // Strip prod. ... suffix (everything from "prod." to end, across case)
    if let Some(idx) = s.to_lowercase().find("prod.") {
        s = s[..idx].trim_end_matches('-').trim_end().to_string();
    }

    // Strip known noise tokens that appear as trailing bracketed/parenthetical suffixes.
    // We loop because there may be multiple stacked: "Title (Official Video) [HD]".
    const NOISE: &[&str] = &[
        "official music video",
        "official video",
        "official audio",
        "official lyric video",
        "official visualizer",
        "ncs release",
        "lyric video",
        "lyrics",
        "audio",
        "visualizer",
        "hd",
        "4k",
        "8k",
    ];

    loop {
        let lower = s.to_lowercase();
        let mut hit = false;

        for noise in NOISE {
            // Match "(...noise...)" or "[...noise...]" at end, with optional extra words inside
            for (open, close) in [('(', ')'), ('[', ']')] {
                if let Some(end) = lower.rfind(close) {
                    if end + 1 == lower.len() {
                        if let Some(start) = lower[..end].rfind(open) {
                            let inner = lower[start + 1..end].trim();
                            if inner == *noise || inner.starts_with(&format!("{noise} ")) || inner.ends_with(&format!(" {noise}")) || inner.contains(noise) {
                                s = s[..start].trim_end_matches('-').trim_end().to_string();
                                hit = true;
                                break;
                            }
                        }
                    }
                }
                if hit {
                    break;
                }
            }
            if hit {
                break;
            }
        }

        // Also strip bare suffix after " - " separator: "Title - Official Video"
        if !hit {
            let lower2 = s.to_lowercase();
            for noise in NOISE {
                if lower2.ends_with(noise) {
                    let candidate = &s[..s.len() - noise.len()];
                    let candidate = candidate.trim_end_matches('-').trim_end();
                    if candidate.len() < s.len() {
                        s = candidate.to_string();
                        hit = true;
                        break;
                    }
                }
            }
        }

        if !hit {
            break;
        }
    }

    // Collapse whitespace
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

// ---- Stem heuristics -----------------------------------------------------

pub(super) fn artist_from_stem(stem: &str) -> Option<String> {
    stem.find(" - ").map(|i| stem[..i].trim().to_string()).filter(|s| !s.is_empty())
}

pub(super) fn title_from_stem(stem: &str) -> String {
    if let Some(i) = stem.find(" - ") {
        let t = stem[i + 3..].trim();
        if !t.is_empty() {
            return clean_music_title(t);
        }
    }
    clean_music_title(stem)
}

pub fn normalize_identity_token(raw: &str) -> String {
    raw.trim()
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { ' ' })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// Topic/single uploads often repeat the track title as the album name.
pub(super) fn drop_single_track_pseudo_album(album: Option<String>, title: &Option<String>) -> Option<String> {
    let album = album?;
    let title = title.as_ref()?.trim();
    if title.is_empty() {
        return Some(album);
    }
    if normalize_identity_token(&album) == normalize_identity_token(title) {
        return None;
    }
    Some(album)
}
