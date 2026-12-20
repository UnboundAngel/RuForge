//! Reading a page head and its icon links, with no network: the lookups in the parent module feed
//! it bytes.

use std::collections::HashMap;

use super::{SitePreview, ICON_CAP};

fn decode_entities(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find('&') {
        out.push_str(&rest[..i]);
        rest = &rest[i..];
        let Some(end) = rest.find(';').filter(|&e| e <= 12) else {
            out.push('&');
            rest = &rest[1..];
            continue;
        };
        let ent = &rest[1..end];
        let ch = match ent {
            "amp" => Some('&'),
            "lt" => Some('<'),
            "gt" => Some('>'),
            "quot" => Some('"'),
            "apos" => Some('\''),
            "nbsp" => Some(' '),
            "ndash" | "mdash" => Some('-'),
            _ if ent.starts_with("#x") || ent.starts_with("#X") => {
                u32::from_str_radix(&ent[2..], 16).ok().and_then(char::from_u32)
            }
            _ if ent.starts_with('#') => ent[1..].parse().ok().and_then(char::from_u32),
            _ => None,
        };
        match ch {
            Some(c) => {
                out.push(c);
                rest = &rest[end + 1..];
            }
            None => {
                out.push('&');
                rest = &rest[1..];
            }
        }
    }
    out.push_str(rest);
    out
}

fn clean_text(s: &str, max: usize) -> Option<String> {
    let s = decode_entities(s);
    let s: String = s.split_whitespace().collect::<Vec<_>>().join(" ");
    let s: String = s.chars().take(max).collect();
    (!s.is_empty()).then_some(s)
}

/// Attributes of one tag, names lowercased. Good enough for `<meta>` and `<link>` in a page head.
fn tag_attrs(tag: &str) -> HashMap<String, String> {
    let mut out = HashMap::new();
    let b = tag.as_bytes();
    let mut i = 0;
    while i < b.len() {
        while i < b.len() && !(b[i].is_ascii_alphabetic()) {
            i += 1;
        }
        let start = i;
        while i < b.len() && (b[i].is_ascii_alphanumeric() || b[i] == b'-' || b[i] == b':' || b[i] == b'_') {
            i += 1;
        }
        let name = tag[start..i].to_ascii_lowercase();
        while i < b.len() && b[i] == b' ' {
            i += 1;
        }
        if i >= b.len() || b[i] != b'=' {
            continue;
        }
        i += 1;
        while i < b.len() && b[i] == b' ' {
            i += 1;
        }
        let value = if i < b.len() && (b[i] == b'"' || b[i] == b'\'') {
            let q = b[i];
            i += 1;
            let vs = i;
            while i < b.len() && b[i] != q {
                i += 1;
            }
            let v = &tag[vs..i.min(b.len())];
            i += 1;
            v
        } else {
            let vs = i;
            while i < b.len() && !b[i].is_ascii_whitespace() {
                i += 1;
            }
            &tag[vs..i]
        };
        out.entry(name).or_insert_with(|| value.to_string());
    }
    out
}

pub(super) fn parse_head(html: &str) -> SitePreview {
    let lower = html.to_ascii_lowercase();
    let head_end = lower.find("</head").unwrap_or(lower.len());
    let (html, lower) = (&html[..head_end], &lower[..head_end]);
    let mut meta: HashMap<String, String> = HashMap::new();
    let mut at = 0;
    while let Some(i) = lower[at..].find("<meta") {
        let s = at + i;
        let Some(e) = lower[s..].find('>') else { break };
        let attrs = tag_attrs(&html[s + 5..s + e]);
        if let (Some(k), Some(v)) = (attrs.get("property").or_else(|| attrs.get("name")), attrs.get("content")) {
            meta.entry(k.to_ascii_lowercase()).or_insert_with(|| v.clone());
        }
        at = s + e;
    }
    let title = lower.find("<title").and_then(|s| {
        let open = s + lower[s..].find('>')? + 1;
        let close = open + lower[open..].find("</title")?;
        Some(&html[open..close])
    });
    let pick = |keys: &[&str]| keys.iter().find_map(|k| meta.get(*k)).cloned();
    SitePreview {
        title: pick(&["og:title", "twitter:title"]).or(title.map(str::to_string)).and_then(|t| clean_text(&t, 200)),
        site_name: pick(&["og:site_name", "application-name"]).and_then(|t| clean_text(&t, 120)),
        description: pick(&["og:description", "description", "twitter:description"]).and_then(|t| clean_text(&t, 400)),
    }
}

pub(super) enum Target {
    Url(reqwest::Url),
    Data(String),
}

pub(super) struct Candidate {
    pub(super) target: Target,
    pub(super) score: u32,
    pub(super) mask: bool,
}

fn declared_size(attrs: &HashMap<String, String>, href: &str, apple: bool) -> u32 {
    let svg = attrs.get("type").is_some_and(|t| t.contains("svg"))
        || href.split(['?', '#']).next().is_some_and(|p| p.to_ascii_lowercase().ends_with(".svg"))
        || href.starts_with("data:image/svg");
    if svg {
        return 1024;
    }
    let sizes = attrs.get("sizes").map(|s| s.to_ascii_lowercase()).unwrap_or_default();
    let biggest = sizes.split_whitespace().filter_map(|t| t.split('x').next()?.parse::<u32>().ok()).max();
    biggest.unwrap_or(if apple { 180 } else { 32 })
}

/// Every `<link rel~=icon>` the page declares, resolved the way a browser would (`<base href>` first).
pub(super) fn icon_links(html: &str, page: &reqwest::Url) -> Vec<Candidate> {
    let lower = html.to_ascii_lowercase();
    let end = lower.find("</head").unwrap_or(lower.len());
    let (html, lower) = (&html[..end], &lower[..end]);
    let mut base = page.clone();
    if let Some(i) = lower.find("<base") {
        if let Some(e) = lower[i..].find('>') {
            if let Some(b) = tag_attrs(&html[i + 5..i + e]).get("href").and_then(|h| page.join(&decode_entities(h)).ok()) {
                base = b;
            }
        }
    }
    let mut out = Vec::new();
    let mut at = 0;
    while let Some(i) = lower[at..].find("<link") {
        let s = at + i;
        let Some(e) = tag_end(&html[s..]) else { break };
        at = s + e;
        let attrs = tag_attrs(&html[s + 5..s + e]);
        let rel = attrs.get("rel").map(|r| r.to_ascii_lowercase()).unwrap_or_default();
        if !rel.split_whitespace().any(|r| r.contains("icon")) {
            continue;
        }
        let Some(href) = attrs.get("href").map(|h| decode_entities(h).trim().to_string()).filter(|h| !h.is_empty()) else {
            continue;
        };
        let mask = rel.contains("mask-icon");
        let score = if mask { 1 } else { declared_size(&attrs, &href, rel.contains("apple")) };
        if href.starts_with("data:") {
            if href.len() < ICON_CAP * 2 && href.starts_with("data:image/") {
                out.push(Candidate { target: Target::Data(href), score, mask });
            }
            continue;
        }
        if let Ok(mut u) = base.join(&href) {
            if u.scheme() == "http" {
                let _ = u.set_scheme("https");
            }
            out.push(Candidate { target: Target::Url(u), score, mask });
        }
    }
    out
}

/// Index of the `>` that closes the tag, skipping any inside quotes (inline SVG icons contain them).
fn tag_end(s: &str) -> Option<usize> {
    let mut quote = None;
    for (i, b) in s.bytes().enumerate() {
        match (quote, b) {
            (None, b'>') => return Some(i),
            (None, b'"' | b'\'') => quote = Some(b),
            (Some(q), c) if c == q => quote = None,
            _ => {}
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::super::data_icon;
    use super::*;

    #[test]
    fn reads_page_head() {
        let html = r#"<html><head><title> Charms | Hollow Knight Wiki </title>
            <meta property="og:site_name" content="Hollow Knight Wiki">
            <meta name=description content='Every charm &amp; its notch cost.'></head><body>x</body>"#;
        let p = parse_head(html);
        assert_eq!(p.title.as_deref(), Some("Charms | Hollow Knight Wiki"));
        assert_eq!(p.site_name.as_deref(), Some("Hollow Knight Wiki"));
        assert_eq!(p.description.as_deref(), Some("Every charm & its notch cost."));
    }

    #[test]
    fn resolves_declared_icons_like_a_browser() {
        let page = reqwest::Url::parse("https://example.github.io/Proj/deep/page").unwrap();
        let html = r#"<head><base href="/Proj/"><link rel="shortcut icon" href="img/fav.png" sizes="32x32">
            <link rel="apple-touch-icon" href="//cdn.example.com/a.png"><link rel="mask-icon" href="m.svg">
            <link rel="icon" type="image/svg+xml" href="logo.svg"></head>"#;
        let mut c = icon_links(html, &page);
        assert_eq!(c.iter().filter(|c| c.mask).count(), 1);
        c.retain(|c| !c.mask);
        c.sort_by_key(|c| std::cmp::Reverse(c.score));
        let urls: Vec<_> = c.iter().filter_map(|c| match &c.target { Target::Url(u) => Some(u.as_str()), _ => None }).collect();
        assert_eq!(
            urls,
            ["https://example.github.io/Proj/logo.svg", "https://cdn.example.com/a.png", "https://example.github.io/Proj/img/fav.png"]
        );
    }

    #[test]
    fn keeps_inline_svg_icons_whole() {
        let page = reqwest::Url::parse("https://example.github.io/Proj/").unwrap();
        let html = r#"<head><link rel="icon" href="data:image/svg+xml,<svg viewBox='0 0 9 9'><text>x</text></svg>"><title>t</title></head>"#;
        let c = icon_links(html, &page);
        let Target::Data(d) = &c[0].target else { panic!("not data") };
        let (_, uri) = data_icon(d).unwrap();
        assert!(uri.starts_with("data:image/svg+xml;base64,"));
    }
}
