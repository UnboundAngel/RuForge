use tauri::{State, Webview};

use crate::discord_rpc::{DiscordActivityPayload, DiscordRpcConnection, DiscordRpcState};

fn require_main(webview: &Webview) -> Result<(), String> {
    match webview.label() {
        "main" => Ok(()),
        other => Err(format!("discord presence refused webview label: {other}")),
    }
}

#[tauri::command]
pub fn discord_rpc_set_enabled(
    webview: Webview,
    state: State<'_, DiscordRpcState>,
    enabled: bool,
) -> Result<(), String> {
    require_main(&webview)?;
    state.set_enabled(enabled);
    Ok(())
}

#[tauri::command]
pub fn discord_rpc_set_activity(
    webview: Webview,
    state: State<'_, DiscordRpcState>,
    payload: DiscordActivityPayload,
) -> Result<(), String> {
    require_main(&webview)?;
    state.set_activity(payload);
    Ok(())
}

#[tauri::command]
pub fn discord_rpc_clear_activity(
    webview: Webview,
    state: State<'_, DiscordRpcState>,
) -> Result<(), String> {
    require_main(&webview)?;
    state.clear_activity();
    Ok(())
}

#[tauri::command]
pub fn discord_rpc_status(
    webview: Webview,
    state: State<'_, DiscordRpcState>,
) -> Result<DiscordRpcConnection, String> {
    require_main(&webview)?;
    Ok(state.connection())
}
