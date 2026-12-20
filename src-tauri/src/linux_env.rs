//! Process environment the Linux build needs before GTK and WebKitGTK initialize. Called once
//! from `run`, before the first window exists.

mod child_env;

use std::collections::BTreeMap;
use std::ffi::OsString;
use std::sync::OnceLock;

use child_env::Forced;
pub(crate) use child_env::EnvOp;

/// What `apply` overwrote for RuForge alone, with the value before, so children get the
/// session's own values instead of RuForge's workarounds.
static FORCED: OnceLock<Vec<Forced>> = OnceLock::new();

pub fn apply(hardware_acceleration: bool) {
    let mut forced = Vec::new();
    force_x11_backend(&mut forced);

    // The dmabuf renderer paints a transparent window black or blank on several GPU drivers
    // (notably NVIDIA) and in VMs; the plain shared-memory path is slightly slower but correct.
    // An explicit value from the user wins.
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        force(&mut forced, "WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    // The Settings hardware acceleration switch: off means software compositing.
    if !hardware_acceleration && std::env::var_os("WEBKIT_DISABLE_COMPOSITING_MODE").is_none() {
        force(&mut forced, "WEBKIT_DISABLE_COMPOSITING_MODE", "1");
    }
    let _ = FORCED.set(forced);
}

fn force(forced: &mut Vec<Forced>, key: &'static str, value: &str) {
    forced.push((key, std::env::var_os(key)));
    std::env::set_var(key, value);
}

/// Forced X11 (XWayland on a Wayland session) because the frameless transparent main window,
/// the always-on-top island overlay and every position-based window feature rely on absolute
/// window coordinates that Wayland does not give clients. `RUFORGE_ALLOW_WAYLAND=1` opts out.
fn force_x11_backend(forced: &mut Vec<Forced>) {
    if std::env::var_os("RUFORGE_ALLOW_WAYLAND").is_some_and(|v| v == "1") {
        return;
    }
    // With no X server at all (pure Wayland, no XWayland) forcing x11 would abort GTK init, so
    // leave the backend to GTK there.
    if !std::env::var_os("DISPLAY").is_some_and(|v| !v.is_empty()) {
        return;
    }
    if std::env::var_os("GDK_BACKEND").as_deref() != Some(std::ffi::OsStr::new("x11")) {
        force(forced, "GDK_BACKEND", "x11");
    }
}

fn forced() -> &'static [Forced] {
    FORCED.get().map(Vec::as_slice).unwrap_or_default()
}

/// Environment changes every child process gets: see `child_env`.
pub(crate) fn host_env_ops() -> Vec<EnvOp> {
    child_env::child_env_ops(std::env::vars_os(), forced())
}

/// The whole child environment, for spawners that can only clear and refill it. `None` when it
/// would equal RuForge's own.
pub(crate) fn host_env() -> Option<BTreeMap<OsString, OsString>> {
    let mut env: BTreeMap<OsString, OsString> = std::env::vars_os().collect();
    let ops = child_env::child_env_ops(env.clone(), forced());
    if ops.is_empty() {
        return None;
    }
    child_env::apply_ops(&mut env, ops);
    Some(env)
}
