//! What a host tool (xdg-open, gst-inspect, a terminal, pkexec, yt-dlp, ffmpeg) should see of
//! RuForge's environment. Inside an AppImage the runtime points library, plugin and data paths
//! into its mount; a host tool that inherits them loads the AppImage's libraries and breaks.

use std::collections::{BTreeMap, BTreeSet};
use std::ffi::{OsStr, OsString};
use std::os::unix::ffi::{OsStrExt, OsStringExt};

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum EnvOp {
    Set(OsString, OsString),
    Remove(OsString),
}

/// A variable RuForge overwrote for itself and the value it had before (`None` for unset).
pub(crate) type Forced = (&'static str, Option<OsString>);

const GDK_BACKEND: &str = "GDK_BACKEND";
const GTK_THEME: &str = "GTK_THEME";
const PATH: &str = "PATH";
const ORIG_SUFFIX: &[u8] = b"_ORIG";
const FALLBACK_PATH: &str = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin";
/// What the linuxdeploy GTK hook in the AppRun exports as GTK_THEME, without an `_ORIG` copy:
/// `$APPIMAGE_GTK_THEME` when the user set it, else Adwaita in the session's light or dark.
const HOOK_GTK_THEMES: [&str; 2] = ["Adwaita:dark", "Adwaita:light"];

pub(crate) fn child_env_ops(
    vars: impl IntoIterator<Item = (OsString, OsString)>,
    forced: &[Forced],
) -> Vec<EnvOp> {
    let env: BTreeMap<OsString, OsString> = vars.into_iter().collect();
    let mut ops = match appimage_mount(&env) {
        Some(mount) => appimage_ops(&env, mount),
        None => Vec::new(),
    };
    // RuForge's own record beats the AppImage guesses: it knows the value from before.
    for (key, original) in forced {
        ops.retain(|op| op_key(op) != OsStr::new(key));
        ops.push(match original {
            Some(value) => EnvOp::Set(key.into(), value.clone()),
            None => EnvOp::Remove(key.into()),
        });
    }
    ops
}

fn op_key(op: &EnvOp) -> &OsStr {
    match op {
        EnvOp::Set(key, _) | EnvOp::Remove(key) => key,
    }
}

pub(crate) fn apply_ops(env: &mut BTreeMap<OsString, OsString>, ops: Vec<EnvOp>) {
    for op in ops {
        match op {
            EnvOp::Set(key, value) => {
                env.insert(key, value);
            }
            EnvOp::Remove(key) => {
                env.remove(&key);
            }
        }
    }
}

/// `APPDIR` without trailing slashes; `/` or a relative value would make every path look inside.
fn appimage_mount(env: &BTreeMap<OsString, OsString>) -> Option<&[u8]> {
    let dir = env.get(OsStr::new("APPDIR"))?.as_bytes();
    let end = dir.iter().rposition(|&b| b != b'/')? + 1;
    (dir[0] == b'/' && end > 1).then(|| &dir[..end])
}

fn appimage_ops(env: &BTreeMap<OsString, OsString>, mount: &[u8]) -> Vec<EnvOp> {
    let keys: BTreeSet<&[u8]> = env
        .keys()
        .map(|k| k.as_bytes())
        .map(|k| {
            k.strip_suffix(ORIG_SUFFIX)
                .filter(|base| !base.is_empty())
                .unwrap_or(k)
        })
        .collect();
    let mut ops = Vec::new();
    for key in keys {
        let orig_key = OsString::from_vec([key, ORIG_SUFFIX].concat());
        let orig = env.get(&orig_key);
        if orig.is_some() {
            ops.push(EnvOp::Remove(orig_key));
        }
        let key = OsStr::from_bytes(key);
        let current = env.get(key);
        let apprun_owned = set_by_apprun(key, current, env);
        if let Some(op) = change(key, wanted(key, current, orig, apprun_owned, mount), current) {
            ops.push(op);
        }
    }
    ops
}

/// Variables the AppRun sets for the app alone without saving an `_ORIG` copy: its forced x11
/// GDK_BACKEND and the GTK hook's theme. Host GUI tools must not get either.
fn set_by_apprun(key: &OsStr, current: Option<&OsString>, env: &BTreeMap<OsString, OsString>) -> bool {
    if key == GDK_BACKEND {
        return true;
    }
    key == GTK_THEME
        && current.is_some_and(|v| {
            HOOK_GTK_THEMES.iter().any(|t| v.as_os_str() == OsStr::new(t))
                || env.get(OsStr::new("APPIMAGE_GTK_THEME")) == Some(v)
        })
}

/// The value a host child should get, `None` for unset. An `_ORIG` copy is what the AppRun saved
/// before pointing the variable into the mount; an empty one means it was unset.
fn wanted(
    key: &OsStr,
    current: Option<&OsString>,
    orig: Option<&OsString>,
    apprun_owned: bool,
    mount: &[u8],
) -> Option<OsString> {
    let is_path = key == PATH;
    let start = match orig {
        Some(o) if !o.is_empty() => Some(o),
        Some(_) if is_path => current,
        Some(_) => None,
        None if apprun_owned => None,
        None => current,
    };
    let value = start.and_then(|v| match without_mount(v.as_bytes(), mount) {
        None => Some(v.clone()),
        Some(rest) if rest.split(|&b| b == b':').all(<[u8]>::is_empty) => None,
        Some(rest) => Some(OsString::from_vec(rest)),
    });
    match value {
        None if is_path => Some(FALLBACK_PATH.into()),
        other => other,
    }
}

fn change(key: &OsStr, wanted: Option<OsString>, current: Option<&OsString>) -> Option<EnvOp> {
    match (wanted, current) {
        (Some(w), Some(c)) if &w == c => None,
        (Some(w), _) => Some(EnvOp::Set(key.to_owned(), w)),
        (None, Some(_)) => Some(EnvOp::Remove(key.to_owned())),
        (None, None) => None,
    }
}

/// Colon-separated entries minus those inside the mount, or `None` when no entry was inside.
fn without_mount(value: &[u8], mount: &[u8]) -> Option<Vec<u8>> {
    let inside = |entry: &[u8]| {
        entry
            .strip_prefix(mount)
            .is_some_and(|rest| rest.is_empty() || rest[0] == b'/')
    };
    let entries: Vec<&[u8]> = value.split(|&b| b == b':').collect();
    if !entries.iter().any(|e| inside(e)) {
        return None;
    }
    let kept: Vec<&[u8]> = entries.into_iter().filter(|e| !inside(e)).collect();
    Some(kept.join(&b':'))
}

#[cfg(test)]
mod tests {
    use super::*;

    const MOUNT: &str = "/tmp/.mount_RuForgXyZ";

    fn env(pairs: &[(&str, &str)]) -> Vec<(OsString, OsString)> {
        pairs
            .iter()
            .map(|(k, v)| (OsString::from(k), OsString::from(v)))
            .collect()
    }

    fn child(pairs: &[(&str, &str)], forced: &[Forced]) -> BTreeMap<String, String> {
        let vars = env(pairs);
        let mut map: BTreeMap<OsString, OsString> = vars.iter().cloned().collect();
        apply_ops(&mut map, child_env_ops(vars, forced));
        map.into_iter()
            .map(|(k, v)| (k.into_string().unwrap(), v.into_string().unwrap()))
            .collect()
    }

    fn child_of_appimage(extra: &[(&str, &str)]) -> BTreeMap<String, String> {
        let owned: Vec<(String, String)> =
            [("APPDIR", MOUNT), ("APPIMAGE", "/home/a/RuForge.AppImage")]
                .iter()
                .chain(extra)
                .map(|(k, v)| (k.to_string(), v.replace("$M", MOUNT)))
                .collect();
        let pairs: Vec<(&str, &str)> = owned
            .iter()
            .map(|(k, v)| (k.as_str(), v.as_str()))
            .collect();
        child(&pairs, &[])
    }

    fn gdk(original: Option<&str>) -> [Forced; 1] {
        [(GDK_BACKEND, original.map(OsString::from))]
    }

    #[test]
    fn outside_an_appimage_nothing_changes() {
        let pairs = [
            ("LD_LIBRARY_PATH", "/opt/x/lib"),
            ("PATH", "/usr/bin"),
            ("GDK_BACKEND", "wayland"),
        ];
        assert!(child_env_ops(env(&pairs), &[]).is_empty());
    }

    #[test]
    fn forced_backend_is_restored_or_dropped_outside_an_appimage() {
        let pairs = [("GDK_BACKEND", "x11"), ("PATH", "/usr/bin")];
        assert_eq!(child(&pairs, &gdk(None)).get("GDK_BACKEND"), None);
        assert_eq!(
            child(&pairs, &gdk(Some("wayland")))
                .get("GDK_BACKEND")
                .map(String::as_str),
            Some("wayland")
        );
        assert_eq!(
            child(&pairs, &[]).get("GDK_BACKEND").map(String::as_str),
            Some("x11")
        );
    }

    #[test]
    fn forced_webkit_workarounds_stay_with_ruforge() {
        let pairs = [
            ("WEBKIT_DISABLE_DMABUF_RENDERER", "1"),
            ("WEBKIT_DISABLE_COMPOSITING_MODE", "1"),
        ];
        let forced: [Forced; 2] = [
            ("WEBKIT_DISABLE_DMABUF_RENDERER", None),
            ("WEBKIT_DISABLE_COMPOSITING_MODE", None),
        ];
        assert!(child(&pairs, &forced).is_empty());
        // The user's own value was never forced, so it reaches children untouched.
        assert_eq!(child(&pairs, &[]).len(), 2);
    }

    #[test]
    fn forced_record_wins_inside_an_appimage() {
        let pairs = [
            ("APPDIR", MOUNT),
            ("GDK_BACKEND", "x11"),
            ("WEBKIT_DISABLE_DMABUF_RENDERER", "1"),
        ];
        let forced: [Forced; 2] = [
            (GDK_BACKEND, Some("wayland".into())),
            ("WEBKIT_DISABLE_DMABUF_RENDERER", None),
        ];
        let out = child(&pairs, &forced);
        assert_eq!(out.get("GDK_BACKEND").map(String::as_str), Some("wayland"));
        assert_eq!(out.get("WEBKIT_DISABLE_DMABUF_RENDERER"), None);
    }

    #[test]
    fn appimage_gtk_hook_theme_is_dropped_but_a_users_theme_stays() {
        for hook in ["Adwaita:dark", "Adwaita:light"] {
            assert_eq!(child_of_appimage(&[("GTK_THEME", hook)]).get("GTK_THEME"), None);
        }
        let overridden = child_of_appimage(&[
            ("GTK_THEME", "Nord"),
            ("APPIMAGE_GTK_THEME", "Nord"),
        ]);
        assert_eq!(overridden.get("GTK_THEME"), None);
        let own = child_of_appimage(&[("GTK_THEME", "Nord")]);
        assert_eq!(own.get("GTK_THEME").map(String::as_str), Some("Nord"));
        let outside = child(&[("GTK_THEME", "Adwaita:dark")], &[]);
        assert_eq!(outside.get("GTK_THEME").map(String::as_str), Some("Adwaita:dark"));
    }

    #[test]
    fn appimage_backend_only_survives_through_its_orig_copy() {
        let dropped = child_of_appimage(&[("GDK_BACKEND", "x11")]);
        assert_eq!(dropped.get("GDK_BACKEND"), None);
        let restored =
            child_of_appimage(&[("GDK_BACKEND", "x11"), ("GDK_BACKEND_ORIG", "wayland")]);
        assert_eq!(
            restored.get("GDK_BACKEND").map(String::as_str),
            Some("wayland")
        );
        assert_eq!(restored.get("GDK_BACKEND_ORIG"), None);
    }

    #[test]
    fn orig_copies_win_and_are_removed() {
        let out = child_of_appimage(&[
            ("LD_LIBRARY_PATH", "$M/usr/lib:/opt/cuda/lib"),
            ("LD_LIBRARY_PATH_ORIG", "/opt/cuda/lib"),
            ("PYTHONHOME", "$M/usr"),
            ("PYTHONHOME_ORIG", ""),
        ]);
        assert_eq!(
            out.get("LD_LIBRARY_PATH").map(String::as_str),
            Some("/opt/cuda/lib")
        );
        assert_eq!(out.get("PYTHONHOME"), None);
        assert!(out.keys().all(|k| !k.ends_with("_ORIG")));
    }

    #[test]
    fn orig_copy_restores_a_variable_the_apprun_unset() {
        let out = child_of_appimage(&[("QT_PLUGIN_PATH_ORIG", "/usr/lib/qt/plugins")]);
        assert_eq!(
            out.get("QT_PLUGIN_PATH").map(String::as_str),
            Some("/usr/lib/qt/plugins")
        );
    }

    #[test]
    fn mount_entries_are_stripped_from_lists() {
        let out = child_of_appimage(&[
            ("PATH", "$M/usr/bin:/usr/local/bin:/usr/bin"),
            ("XDG_DATA_DIRS", "$M/usr/share:/usr/share:$M/share"),
            ("LD_LIBRARY_PATH", "$M/usr/lib:$M/usr/lib/x86_64-linux-gnu"),
        ]);
        assert_eq!(
            out.get("PATH").map(String::as_str),
            Some("/usr/local/bin:/usr/bin")
        );
        assert_eq!(
            out.get("XDG_DATA_DIRS").map(String::as_str),
            Some("/usr/share")
        );
        assert_eq!(out.get("LD_LIBRARY_PATH"), None);
    }

    #[test]
    fn path_falls_back_when_only_mount_entries_were_left() {
        let out = child_of_appimage(&[("PATH", "$M/usr/bin:")]);
        assert_eq!(out.get("PATH").map(String::as_str), Some(FALLBACK_PATH));
        let orig_empty = child_of_appimage(&[("PATH", "$M/usr/bin:/usr/bin"), ("PATH_ORIG", "")]);
        assert_eq!(orig_empty.get("PATH").map(String::as_str), Some("/usr/bin"));
    }

    #[test]
    fn single_paths_into_the_mount_are_dropped() {
        let out = child_of_appimage(&[
            ("GIO_EXTRA_MODULES", "$M/usr/lib/gio/modules"),
            ("GTK_PATH", "$M/usr/lib/gtk-3.0"),
            ("GTK_DATA_PREFIX", "$M"),
            (
                "GDK_PIXBUF_MODULE_FILE",
                "$M/usr/lib/gdk-pixbuf-2.0/loaders.cache",
            ),
            ("GSETTINGS_SCHEMA_DIR", "$M/usr/share/glib-2.0/schemas"),
            ("GST_PLUGIN_SYSTEM_PATH_1_0", "$M/usr/lib/gstreamer-1.0"),
            ("GST_PLUGIN_SCANNER", "$M/usr/libexec/gst-plugin-scanner"),
            ("PERLLIB", "$M/usr/share/perl5"),
        ]);
        let expected: BTreeMap<String, String> = [("APPIMAGE", "/home/a/RuForge.AppImage")]
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .into();
        assert_eq!(out, expected);
    }

    #[test]
    fn unrelated_values_are_left_alone() {
        let out = child_of_appimage(&[
            ("HOME", "/home/a"),
            ("DISPLAY", ":0"),
            ("NO_COLOR", ""),
            ("SIBLING", "/tmp/.mount_RuForgXyZother/bin"),
            ("WEBKIT_DISABLE_DMABUF_RENDERER", "1"),
        ]);
        assert_eq!(out.get("HOME").map(String::as_str), Some("/home/a"));
        assert_eq!(out.get("DISPLAY").map(String::as_str), Some(":0"));
        assert_eq!(out.get("NO_COLOR").map(String::as_str), Some(""));
        assert_eq!(
            out.get("SIBLING").map(String::as_str),
            Some("/tmp/.mount_RuForgXyZother/bin")
        );
        assert_eq!(
            out.get("WEBKIT_DISABLE_DMABUF_RENDERER")
                .map(String::as_str),
            Some("1")
        );
        assert_eq!(out.get("APPDIR"), None);
    }

    #[test]
    fn a_root_or_relative_appdir_is_ignored() {
        for dir in ["/", "//", "relative/dir", ""] {
            let pairs = [
                ("APPDIR", dir),
                ("PATH", "/usr/bin"),
                ("LD_LIBRARY_PATH", "/usr/lib"),
            ];
            assert!(
                child_env_ops(env(&pairs), &[]).is_empty(),
                "APPDIR={dir:?}"
            );
        }
    }

    #[test]
    fn trailing_slash_on_appdir_still_matches() {
        let pairs = [
            ("APPDIR", "/tmp/.mount_a/"),
            ("LD_LIBRARY_PATH", "/tmp/.mount_a/usr/lib:/opt/lib"),
        ];
        assert_eq!(
            child(&pairs, &[])
                .get("LD_LIBRARY_PATH")
                .map(String::as_str),
            Some("/opt/lib")
        );
    }
}
