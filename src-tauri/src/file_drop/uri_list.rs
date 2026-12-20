//! Turns what a Linux file manager puts on the drag (`text/uri-list`, or the
//! `x-special/gnome-copied-files` flavor with a leading `copy`/`cut` line) into local paths.

use tauri::Url;

// A drop of thousands of files is a mistake, not a playlist; bounds the work before any walk.
const MAX_URIS: usize = 1000;

pub fn parse(text: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for line in text.lines() {
        let line = line.trim();
        // Comments, blank lines and the gnome `copy`/`cut` verb are not URIs.
        if !line.get(..7).is_some_and(|s| s.eq_ignore_ascii_case("file://")) {
            continue;
        }
        let Ok(url) = Url::parse(line) else {
            continue;
        };
        if !matches!(url.host_str(), None | Some("") | Some("localhost")) {
            continue;
        }
        let Ok(path) = url.to_file_path() else {
            continue;
        };
        // Url::parse already resolved any `..` segments.
        if !path.is_absolute() {
            continue;
        }
        let path = path.to_string_lossy().into_owned();
        if !out.contains(&path) {
            out.push(path);
        }
        if out.len() >= MAX_URIS {
            break;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::parse;

    #[test]
    fn decodes_and_dedupes() {
        let got = parse("# note\r\nfile:///home/a/My%20Song%C3%A9.mp3\r\nfile:///home/a/My%20Song%C3%A9.mp3\r\nfile://localhost/tmp/x.flac\r\n");
        assert_eq!(got, vec!["/home/a/My Songé.mp3", "/tmp/x.flac"]);
    }

    #[test]
    fn gnome_copied_files() {
        assert_eq!(parse("copy\nfile:///music/a%23b.mp3\nfile:///music/dir"), vec!["/music/a#b.mp3", "/music/dir"]);
    }

    #[test]
    fn rejects_foreign_and_malformed() {
        assert!(parse("").is_empty());
        assert!(parse("http://example.com/a.mp3\nfile://otherhost/a.mp3\nnot a uri").is_empty());
    }

    #[test]
    fn caps_the_count() {
        let text: String = (0..2000).map(|i| format!("file:///m/{i}.mp3\n")).collect();
        assert_eq!(parse(&text).len(), super::MAX_URIS);
    }
}
