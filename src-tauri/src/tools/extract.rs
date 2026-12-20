use std::io::Read;
use std::path::{Path, PathBuf};

use super::manifest::ArchiveKind;

/// One wanted archive member and where it lands.
pub type Job = (String, PathBuf);

/// Largest member we write; ffmpeg itself is about 150 MB.
const MAX_ENTRY_BYTES: u64 = 512 * 1024 * 1024;
/// Largest total the xz stream may expand to while we walk past members, against decompression bombs.
#[cfg(unix)]
const MAX_STREAM_BYTES: u64 = 2 * 1024 * 1024 * 1024;

pub fn extract(kind: ArchiveKind, archive: &Path, jobs: &[Job]) -> Result<(), String> {
    match kind {
        ArchiveKind::Zip => extract_zip(archive, jobs),
        ArchiveKind::TarXz => extract_tar_xz(archive, jobs),
    }
}

/// Streams `src` into `<dest>.part`, then renames, so a crash never leaves a truncated exe.
fn write_atomic(src: &mut impl Read, dest: &Path) -> Result<(), String> {
    let mut part = dest.as_os_str().to_owned();
    part.push(".part");
    let part = PathBuf::from(part);
    let written = (|| -> Result<(), String> {
        let mut out = std::fs::File::create(&part).map_err(|e| e.to_string())?;
        std::io::copy(&mut Read::take(&mut *src, MAX_ENTRY_BYTES), &mut out).map_err(|e| e.to_string())?;
        drop(out);
        make_executable(&part)?;
        if dest.exists() {
            std::fs::remove_file(dest).map_err(|e| e.to_string())?;
        }
        std::fs::rename(&part, dest).map_err(|e| e.to_string())
    })();
    if written.is_err() {
        let _ = std::fs::remove_file(&part);
    }
    written
}

#[cfg(unix)]
fn make_executable(path: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())
}

#[cfg(not(unix))]
fn make_executable(_: &Path) -> Result<(), String> {
    Ok(())
}

fn extract_zip(archive: &Path, jobs: &[Job]) -> Result<(), String> {
    let mut zip =zip::ZipArchive::new(std::fs::File::open(archive).map_err(|e| e.to_string())?)
        .map_err(|e| format!("Downloaded archive is unreadable: {e}"))?;
    for (inner, dest) in jobs {
        let mut src = zip
            .by_name(inner)
            .map_err(|e| format!("Downloaded archive is missing a file: {e}"))?;
        if src.size() > MAX_ENTRY_BYTES {
            return Err("Downloaded archive holds an oversized file.".into());
        }
        write_atomic(&mut src, dest)?;
    }
    Ok(())
}

/// A member path is safe when it is relative and made only of normal components.
#[cfg(unix)]
fn safe_member(path: &Path) -> bool {
    use std::path::Component;
    path.components().all(|c| matches!(c, Component::Normal(_) | Component::CurDir))
}

#[cfg(unix)]
fn extract_tar_xz(archive: &Path, jobs: &[Job]) -> Result<(), String> {
    let unreadable = |e: std::io::Error| format!("Downloaded archive is unreadable: {e}");
    let file = std::fs::File::open(archive).map_err(|e| e.to_string())?;
    let stream = xz2::read::XzDecoder::new(file).take(MAX_STREAM_BYTES);
    let mut tar = tar::Archive::new(stream);
    let mut left: Vec<&Job> = jobs.iter().collect();
    for entry in tar.entries().map_err(unreadable)? {
        let mut entry = entry.map_err(unreadable)?;
        let path = entry.path().map_err(unreadable)?.into_owned();
        if !safe_member(&path) {
            return Err("Downloaded archive has an unsafe path.".into());
        }
        let kind = entry.header().entry_type();
        if kind.is_symlink() || kind.is_hard_link() {
            return Err("Downloaded archive has a link, which is not allowed.".into());
        }
        let Some(at) = left.iter().position(|(inner, _)| Path::new(inner) == path) else {
            continue;
        };
        if !kind.is_file() || entry.header().size().map_err(unreadable)? > MAX_ENTRY_BYTES {
            return Err("Downloaded archive holds an unexpected file.".into());
        }
        write_atomic(&mut entry, &left.swap_remove(at).1)?;
        if left.is_empty() {
            return Ok(());
        }
    }
    Err("Downloaded archive is missing a file.".into())
}

#[cfg(not(unix))]
fn extract_tar_xz(_: &Path, _: &[Job]) -> Result<(), String> {
    Err("tar.xz archives are only supported on Linux.".into())
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::io::Write;

    fn build_tar(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut tar = Vec::new();
        for (name, data) in entries {
            // Written by hand because tar::Builder refuses `..` and absolute paths.
            let mut h = [0u8; 512];
            h[..name.len()].copy_from_slice(name.as_bytes());
            h[100..107].copy_from_slice(b"0000644");
            h[108..115].copy_from_slice(b"0000000");
            h[116..123].copy_from_slice(b"0000000");
            h[124..135].copy_from_slice(format!("{:011o}", data.len()).as_bytes());
            h[136..147].copy_from_slice(b"00000000000");
            h[156] = b'0';
            h[257..262].copy_from_slice(b"ustar");
            h[148..156].fill(b' ');
            let sum: u32 = h.iter().map(|b| *b as u32).sum();
            h[148..155].copy_from_slice(format!("{sum:06o}\0").as_bytes());
            tar.extend_from_slice(&h);
            tar.extend_from_slice(data);
            tar.resize(tar.len().div_ceil(512) * 512, 0);
        }
        tar.extend_from_slice(&[0u8; 1024]);
        tar
    }

    fn compress(tar: &[u8]) -> Vec<u8> {
        let mut enc = xz2::write::XzEncoder::new(Vec::new(), 1);
        enc.write_all(tar).unwrap();
        enc.finish().unwrap()
    }

    fn run(entries: &[(&str, &[u8])], wanted: &[&str]) -> (tempfile::TempDir, Result<(), String>) {
        let dir = tempfile::tempdir().unwrap();
        let archive = dir.path().join("a.tar.xz");
        std::fs::write(&archive, compress(&build_tar(entries))).unwrap();
        let jobs: Vec<Job> = wanted
            .iter()
            .map(|w| (w.to_string(), dir.path().join(Path::new(w).file_name().unwrap())))
            .collect();
        let result = extract(ArchiveKind::TarXz, &archive, &jobs);
        (dir, result)
    }

    #[test]
    fn extracts_wanted_members_executable() {
        use std::os::unix::fs::PermissionsExt;
        let (dir, r) = run(
            &[("x/doc.txt", b"d"), ("x/bin/ffmpeg", b"FF"), ("x/bin/ffprobe", b"PR")],
            &["x/bin/ffmpeg", "x/bin/ffprobe"],
        );
        r.unwrap();
        assert_eq!(std::fs::read(dir.path().join("ffmpeg")).unwrap(), b"FF");
        assert_eq!(std::fs::read(dir.path().join("ffprobe")).unwrap(), b"PR");
        let mode = std::fs::metadata(dir.path().join("ffmpeg")).unwrap().permissions().mode();
        assert_eq!(mode & 0o111, 0o111);
        assert!(!dir.path().join("ffmpeg.part").exists());
    }

    #[test]
    fn rejects_parent_and_absolute_paths() {
        let (dir, r) = run(&[("x/../../evil", b"e"), ("x/bin/ffmpeg", b"FF")], &["x/bin/ffmpeg"]);
        assert!(r.unwrap_err().contains("unsafe"));
        assert!(!dir.path().join("ffmpeg").exists());
        let (_d, r) = run(&[("/etc/evil", b"e"), ("x/bin/ffmpeg", b"FF")], &["x/bin/ffmpeg"]);
        assert!(r.unwrap_err().contains("unsafe"));
    }

    #[test]
    fn rejects_symlinks() {
        let mut tar = build_tar(&[("x/bin/ffmpeg", b"FF")]);
        tar[156] = b'2';
        let sum: u32 = tar[..512].iter().enumerate().map(|(i, b)| if (148..156).contains(&i) { 32 } else { *b as u32 }).sum();
        tar[148..155].copy_from_slice(format!("{sum:06o}\0").as_bytes());
        let dir = tempfile::tempdir().unwrap();
        let archive = dir.path().join("a.tar.xz");
        std::fs::write(&archive, compress(&tar)).unwrap();
        let jobs = vec![("x/bin/ffmpeg".to_string(), dir.path().join("ffmpeg"))];
        assert!(extract(ArchiveKind::TarXz, &archive, &jobs).unwrap_err().contains("link"));
    }

    #[test]
    fn missing_member_and_garbage_fail() {
        let (_d, r) = run(&[("x/other", b"o")], &["x/bin/ffmpeg"]);
        assert!(r.unwrap_err().contains("missing"));
        let dir = tempfile::tempdir().unwrap();
        let archive = dir.path().join("a.tar.xz");
        std::fs::write(&archive, b"not an xz stream").unwrap();
        let jobs = vec![("x".to_string(), dir.path().join("x"))];
        assert!(extract(ArchiveKind::TarXz, &archive, &jobs).is_err());
    }
}
