use super::normalize_media_key;

#[test]
fn normalize_media_key_matches_ts_media_paths_match() {
    let a = r"C:/Videos/Clip.MP4";
    let b = r"c:\videos\clip.mp4";
    assert_eq!(normalize_media_key(a), normalize_media_key(b));
    assert_eq!(normalize_media_key(r"\\NAS\Share\A.mp3"), normalize_media_key("//nas/share/a.mp3"));
}

#[test]
fn normalize_media_key_is_idempotent() {
    for path in [r"c:\videos\clip.mp4", "/M/Song.mp3"] {
        assert_eq!(normalize_media_key(path), normalize_media_key(&normalize_media_key(path)));
    }
}

#[cfg(not(windows))]
#[test]
fn normalize_media_key_keeps_linux_paths_exact() {
    assert_ne!(normalize_media_key("/M/song.mp3"), normalize_media_key("/M/Song.mp3"));
    assert_eq!(normalize_media_key("/M/a\\b.mp3"), "/M/a\\b.mp3");
}
