//! Every child process RuForge spawns on Windows must pass CREATE_NO_WINDOW. Release builds run
//! as a GUI subsystem app with no console, so a console child (attrib, deno, yt-dlp) otherwise
//! gets a fresh terminal window that flashes on screen.
//!
//! `no_console` also applies [`HostEnv`], so the spawns that already call it need nothing else.

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub trait NoConsole {
    fn no_console(&mut self) -> &mut Self;
}

impl NoConsole for std::process::Command {
    fn no_console(&mut self) -> &mut Self {
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            self.creation_flags(CREATE_NO_WINDOW);
        }
        self.host_env()
    }
}

impl NoConsole for tokio::process::Command {
    fn no_console(&mut self) -> &mut Self {
        #[cfg(windows)]
        self.creation_flags(CREATE_NO_WINDOW);
        self.host_env()
    }
}

/// On Linux, children get the host's environment instead of RuForge's: no AppImage library and
/// plugin paths, no GDK_BACKEND that RuForge forced for itself. A no-op elsewhere.
pub trait HostEnv {
    fn host_env(&mut self) -> &mut Self;
}

impl HostEnv for std::process::Command {
    fn host_env(&mut self) -> &mut Self {
        #[cfg(target_os = "linux")]
        for op in crate::linux_env::host_env_ops() {
            match op {
                crate::linux_env::EnvOp::Set(k, v) => self.env(k, v),
                crate::linux_env::EnvOp::Remove(k) => self.env_remove(k),
            };
        }
        self
    }
}

impl HostEnv for tokio::process::Command {
    fn host_env(&mut self) -> &mut Self {
        #[cfg(target_os = "linux")]
        for op in crate::linux_env::host_env_ops() {
            match op {
                crate::linux_env::EnvOp::Set(k, v) => self.env(k, v),
                crate::linux_env::EnvOp::Remove(k) => self.env_remove(k),
            };
        }
        self
    }
}

/// [`HostEnv`] for shell-plugin commands, which can only clear and refill the environment.
pub fn host_env_shell(cmd: tauri_plugin_shell::process::Command) -> tauri_plugin_shell::process::Command {
    #[cfg(target_os = "linux")]
    if let Some(env) = crate::linux_env::host_env() {
        return cmd.env_clear().envs(env);
    }
    cmd
}

/// `attrib +h` without a console window, for RuForge's own thumbnail folders.
#[cfg(windows)]
pub fn hide_path(path: &std::path::Path) {
    let _ = std::process::Command::new("attrib").no_console().arg("+h").arg(path).status();
}
