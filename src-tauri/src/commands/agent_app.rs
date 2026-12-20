//! Settings > Debugging > Agent app: shows and drives the hidden second copy that
//! `scripts/dev/agent-app.mjs` runs for agent screenshots, so anyone on a dev checkout finds the tool
//! in the app even when the agent docs are not there. Debug builds only: the checkout it drives is
//! the one this exe was built from, and release builds have no checkout at all.

use serde::{Deserialize, Serialize};
use tauri::Webview;

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentAppStatus {
    /// False in release builds; the row hides.
    available: bool,
    /// True inside the agent copy itself, which must not start or stop itself.
    is_agent: bool,
    running: bool,
    pid: Option<u32>,
    port: u16,
    started_at: Option<u64>,
    stopped_at: Option<u64>,
    library_items: Option<u64>,
    last_capture: Option<LastCapture>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LastCapture {
    tool: String,
    name: Option<String>,
    at: u64,
    /// File name of the copy in the dev window's dev-captures folder; None when filing it failed.
    #[serde(default)]
    file: Option<String>,
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AgentAppAction {
    Start,
    Stop,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentAppRunResult {
    ok: bool,
    hint: String,
}

#[tauri::command]
pub async fn agent_app_status(webview: Webview) -> Result<AgentAppStatus, String> {
    crate::webview_trust::require_main(webview.label(), "agent app")?;
    #[cfg(debug_assertions)]
    {
        Ok(dev::status().await)
    }
    #[cfg(not(debug_assertions))]
    {
        Ok(AgentAppStatus::default())
    }
}

#[tauri::command]
pub async fn agent_app_run(webview: Webview, action: AgentAppAction) -> Result<AgentAppRunResult, String> {
    crate::webview_trust::require_main(webview.label(), "agent app")?;
    #[cfg(debug_assertions)]
    {
        dev::run(action).await
    }
    #[cfg(not(debug_assertions))]
    {
        let _ = action;
        Err("debug builds only".into())
    }
}

#[cfg(debug_assertions)]
mod dev {
    use super::*;
    use crate::no_console::NoConsole;
    use std::path::PathBuf;
    use std::time::Duration;

    // Must match AGENT_CDP_PORT in scripts/dev/agent-app/profile.mjs.
    const PORT: u16 = 9223;
    // A cold start builds the library and waits up to 90 s for CDP; stop is near instant.
    const RUN_TIMEOUT: Duration = Duration::from_secs(240);

    #[derive(Default, Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct StateFile {
        started_at: Option<u64>,
        stopped_at: Option<u64>,
        library_items: Option<u64>,
        last_capture: Option<LastCapture>,
    }

    fn repo_root() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("..")
    }

    fn work_dir() -> PathBuf {
        repo_root().join(".agent-app")
    }

    async fn cdp_open() -> bool {
        let connect = tokio::net::TcpStream::connect(("127.0.0.1", PORT));
        matches!(tokio::time::timeout(Duration::from_millis(300), connect).await, Ok(Ok(_)))
    }

    pub async fn status() -> AgentAppStatus {
        let dir = work_dir();
        let pid = tokio::fs::read_to_string(dir.join("agent.pid")).await.ok().and_then(|s| s.trim().parse().ok());
        let state: StateFile = tokio::fs::read_to_string(dir.join("state.json"))
            .await
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        // The pid file outlives a crash, so the CDP port is what proves it is up.
        let running = pid.is_some() && cdp_open().await;
        AgentAppStatus {
            available: cfg!(windows),
            is_agent: crate::agent_profile::active(),
            running,
            pid: pid.filter(|_| running),
            port: PORT,
            started_at: state.started_at,
            stopped_at: state.stopped_at,
            library_items: state.library_items,
            last_capture: state.last_capture,
        }
    }

    pub async fn run(action: AgentAppAction) -> Result<AgentAppRunResult, String> {
        if crate::agent_profile::active() {
            return Err("The agent app cannot start or stop itself.".into());
        }
        let verb = match action {
            AgentAppAction::Start => "start",
            AgentAppAction::Stop => "stop",
        };
        let root = repo_root();
        let script = root.join("scripts").join("dev").join("agent-app.mjs");
        if !script.is_file() {
            return Err("scripts/dev/agent-app.mjs is missing from this checkout.".into());
        }
        let mut cmd = tokio::process::Command::new("node");
        cmd.no_console().current_dir(&root).arg(&script).args([verb, "--json"]).kill_on_drop(true);
        let out = tokio::time::timeout(RUN_TIMEOUT, cmd.output())
            .await
            .map_err(|_| format!("`node scripts/dev/agent-app.mjs {verb}` took longer than 4 minutes."))?
            .map_err(|e| format!("Could not run node: {e}"))?;
        let parsed: serde_json::Value = serde_json::from_slice(&out.stdout).unwrap_or_default();
        let ok = parsed.get("ok").and_then(|v| v.as_bool()).unwrap_or(out.status.success());
        let hint = parsed
            .pointer("/error/message")
            .filter(|_| !ok)
            .or_else(|| parsed.get("hint"))
            .and_then(|v| v.as_str())
            .map(str::to_owned)
            .unwrap_or_else(|| String::from_utf8_lossy(&out.stderr).trim().to_owned());
        if ok {
            Ok(AgentAppRunResult { ok, hint })
        } else {
            Err(hint)
        }
    }
}
