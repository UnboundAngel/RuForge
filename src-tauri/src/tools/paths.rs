use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Tool {
    YtDlp,
    Ffmpeg,
    Ffprobe,
}

impl Tool {
    /// Name inside `app_data/bin` (yt-dlp keeps its upstream asset name).
    pub fn data_file_name(self) -> String {
        match self {
            Tool::YtDlp => crate::ytdlp_binary::userdata_ytdlp_filename().to_string(),
            _ => self.exe_file_name(),
        }
    }

    fn stem(self) -> &'static str {
        match self {
            Tool::YtDlp => "yt-dlp",
            Tool::Ffmpeg => "ffmpeg",
            Tool::Ffprobe => "ffprobe",
        }
    }

    /// Name beside the app exe, where the installer used to place sidecars.
    fn exe_file_name(self) -> String {
        format!("{}{}", self.stem(), std::env::consts::EXE_SUFFIX)
    }

    /// Name in `src-tauri/binaries`, kept locally so dev works without a download.
    fn dev_file_name(self) -> String {
        format!("{}-{}{}", self.stem(), DEV_TRIPLE, std::env::consts::EXE_SUFFIX)
    }
}

#[cfg(all(windows, target_arch = "x86_64"))]
const DEV_TRIPLE: &str = "x86_64-pc-windows-msvc";
#[cfg(not(all(windows, target_arch = "x86_64")))]
const DEV_TRIPLE: &str = "x86_64-unknown-linux-gnu";

pub fn bin_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("bin"))
}

/// Resolution order: `data_bin`, beside the exe, then the dev binaries folder.
pub fn candidates(
    tool: Tool,
    data_bin: Option<&Path>,
    exe_dir: Option<&Path>,
    dev_dir: Option<&Path>,
) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(d) = data_bin {
        out.push(d.join(tool.data_file_name()));
    }
    out.extend(bundled_candidates(tool, exe_dir, dev_dir));
    out
}

fn bundled_candidates(tool: Tool, exe_dir: Option<&Path>, dev_dir: Option<&Path>) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(d) = exe_dir {
        out.push(d.join(tool.exe_file_name()));
    }
    if let Some(d) = dev_dir {
        out.push(d.join(tool.dev_file_name()));
    }
    out
}

fn exe_dir() -> Option<PathBuf> {
    std::env::current_exe().ok()?.parent().map(Path::to_path_buf)
}

/// Windows only: Linux installs ffmpeg and yt-dlp into app data like a release build does.
fn dev_dir() -> Option<PathBuf> {
    cfg!(all(debug_assertions, windows)).then(|| Path::new(env!("CARGO_MANIFEST_DIR")).join("binaries"))
}

fn first_present(list: Vec<PathBuf>) -> Option<PathBuf> {
    list.into_iter()
        .find(|p| std::fs::metadata(p).map(|m| m.is_file() && m.len() > 0).unwrap_or(false))
}

pub fn resolve(app: &AppHandle, tool: Tool) -> Option<PathBuf> {
    let data = bin_dir(app).ok();
    first_present(candidates(tool, data.as_deref(), exe_dir().as_deref(), dev_dir().as_deref()))
        .or_else(|| system_fallback(tool))
}

/// Linux only: a distro ffmpeg/ffprobe stands in when the managed copy is absent, which is also the
/// only option on architectures with no download (aarch64). yt-dlp stays managed: distro builds go stale.
#[cfg(target_os = "linux")]
fn system_fallback(tool: Tool) -> Option<PathBuf> {
    if tool == Tool::YtDlp {
        return None;
    }
    find_executable(tool.stem(), std::env::var_os("PATH").as_deref(), &["/usr/bin", "/usr/local/bin"])
}

#[cfg(not(target_os = "linux"))]
fn system_fallback(_: Tool) -> Option<PathBuf> {
    None
}

/// First regular file named `name` with an exec bit in the absolute `PATH` entries, then `extra`.
/// Relative and empty entries are skipped: they would resolve against the working directory.
#[cfg(target_os = "linux")]
fn find_executable(name: &str, path_var: Option<&std::ffi::OsStr>, extra: &[&str]) -> Option<PathBuf> {
    use std::os::unix::fs::PermissionsExt;
    let from_path = path_var.into_iter().flat_map(std::env::split_paths);
    let from_extra = extra.iter().map(PathBuf::from);
    from_path
        .chain(from_extra)
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join(name))
        .find(|p| std::fs::metadata(p).map(|m| m.is_file() && m.permissions().mode() & 0o111 != 0).unwrap_or(false))
}

/// Legacy sidecar location only (beside the exe, or the dev binaries folder).
pub fn resolve_bundled(tool: Tool) -> Option<PathBuf> {
    first_present(bundled_candidates(tool, exe_dir().as_deref(), dev_dir().as_deref()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn order_is_data_then_exe_then_dev() {
        let list = candidates(
            Tool::Ffmpeg,
            Some(Path::new("data")),
            Some(Path::new("exe")),
            Some(Path::new("dev")),
        );
        assert_eq!(list.len(), 3);
        assert!(list[0].starts_with("data"));
        assert!(list[1].starts_with("exe"));
        assert!(list[2].starts_with("dev"));
    }

    #[test]
    fn skips_absent_roots() {
        assert!(candidates(Tool::Ffprobe, None, None, None).is_empty());
    }

    #[cfg(target_os = "linux")]
    mod system_lookup {
        use super::super::*;
        use std::os::unix::fs::PermissionsExt;

        fn put(dir: &Path, name: &str, mode: u32) -> PathBuf {
            let p = dir.join(name);
            std::fs::write(&p, b"#!/bin/sh\n").unwrap();
            std::fs::set_permissions(&p, std::fs::Permissions::from_mode(mode)).unwrap();
            p
        }

        fn path_of(dirs: &[&Path]) -> std::ffi::OsString {
            std::env::join_paths(dirs).unwrap()
        }

        #[test]
        fn finds_an_executable_on_path_in_order() {
            let a = tempfile::tempdir().unwrap();
            let b = tempfile::tempdir().unwrap();
            put(a.path(), "ffmpeg", 0o644);
            let want = put(b.path(), "ffmpeg", 0o755);
            let var = path_of(&[a.path(), b.path()]);
            assert_eq!(find_executable("ffmpeg", Some(&var), &[]), Some(want));
        }

        #[test]
        fn skips_non_executable_directories_and_missing() {
            let a = tempfile::tempdir().unwrap();
            put(a.path(), "ffprobe", 0o644);
            std::fs::create_dir(a.path().join("ffmpeg")).unwrap();
            let var = path_of(&[a.path()]);
            assert_eq!(find_executable("ffprobe", Some(&var), &[]), None);
            assert_eq!(find_executable("ffmpeg", Some(&var), &[]), None);
            assert_eq!(find_executable("ffmpeg", None, &[]), None);
        }

        #[test]
        fn extra_dirs_come_after_path_and_relative_entries_are_ignored() {
            let a = tempfile::tempdir().unwrap();
            let b = tempfile::tempdir().unwrap();
            let on_path = put(a.path(), "ffmpeg", 0o755);
            let in_extra = put(b.path(), "ffprobe", 0o755);
            let extra = [b.path().to_str().unwrap()];
            let var = path_of(&[a.path()]);
            assert_eq!(find_executable("ffmpeg", Some(&var), &extra), Some(on_path));
            assert_eq!(find_executable("ffprobe", Some(&var), &extra), Some(in_extra));
            // A relative spelling of a real directory that holds the tool must still be skipped.
            let up = "../".repeat(std::env::current_dir().unwrap().components().count());
            let relative = std::ffi::OsString::from(format!(":{up}{}", a.path().display()));
            assert!(Path::new(&format!("{up}{}", a.path().display())).join("ffmpeg").is_file());
            assert_eq!(find_executable("ffmpeg", Some(&relative), &[]), None);
        }

        #[test]
        fn ytdlp_never_falls_back_to_the_system() {
            assert_eq!(system_fallback(Tool::YtDlp), None);
        }
    }
}
