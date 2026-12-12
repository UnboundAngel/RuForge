//! Emoji reactions on What's new sneak peeks, against `https://ruforge.app/api/react`. Same
//! per-install voter id as polls; only peeks and reactions in `PEEKS` ever reach the network.

use super::vote::{client, voter_id};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tauri::{AppHandle, Webview};

const ENDPOINT: &str = "https://ruforge.app/api/react";

/// Mirrored in website/functions/api/react.ts, which refuses anything else.
const PEEKS: &[(&str, &[&str])] = &[
    ("achievements", &["fire", "starstruck", "eyes"]),
    ("equalizer", &["fire", "starstruck", "eyes"]),
];

#[derive(Serialize, Deserialize)]
pub struct Reactions {
    pub counts: HashMap<String, u64>,
    pub picked: Option<String>,
}

fn reactions_of(peek: &str) -> Result<&'static [&'static str], String> {
    PEEKS.iter().find(|(p, _)| *p == peek).map(|(_, r)| *r).ok_or_else(|| "unknown peek".to_string())
}

async fn read(resp: reqwest::Response) -> Result<Reactions, String> {
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status()));
    }
    resp.json().await.map_err(|e| e.to_string())
}

/// Debug builds only, so the pill can be checked before the endpoint is deployed.
#[cfg(debug_assertions)]
fn mock(reactions: &[&str], picked: Option<String>) -> Reactions {
    let counts = reactions
        .iter()
        .map(|r| {
            let h = r.bytes().fold(2166136261u64, |h, b| (h ^ u64::from(b)).wrapping_mul(16777619));
            let mine = u64::from(picked.as_deref() == Some(*r));
            (r.to_string(), 12 + h % 90 + mine)
        })
        .collect();
    Reactions { counts, picked }
}

#[tauri::command]
pub async fn peek_reactions(app: AppHandle, webview: Webview, peek: String) -> Result<Reactions, String> {
    super::require_main(&webview)?;
    let allowed = reactions_of(&peek)?;
    let voter = voter_id(&app)?;
    let sent = client()?.get(ENDPOINT).query(&[("peek", peek.as_str()), ("voter", voter.as_str())]).send().await;
    match async { read(sent.map_err(|e| e.to_string())?).await }.await {
        Ok(r) => Ok(r),
        #[cfg(debug_assertions)]
        Err(e) => {
            log::warn!("peek reactions failed, using mock: {e}");
            Ok(mock(allowed, None))
        }
        #[cfg(not(debug_assertions))]
        Err(e) => {
            let _ = allowed;
            Err(e)
        }
    }
}

/// `reaction: None` takes this install's reaction back.
#[tauri::command]
pub async fn peek_react(
    app: AppHandle,
    webview: Webview,
    peek: String,
    reaction: Option<String>,
) -> Result<Reactions, String> {
    super::require_main(&webview)?;
    let allowed = reactions_of(&peek)?;
    if reaction.as_deref().is_some_and(|r| !allowed.contains(&r)) {
        return Err("unknown reaction".into());
    }
    let voter = voter_id(&app)?;
    let body = serde_json::json!({ "peek": peek, "reaction": reaction, "voter": voter });
    let sent = client()?.post(ENDPOINT).json(&body).send().await;
    match async { read(sent.map_err(|e| e.to_string())?).await }.await {
        Ok(r) => Ok(r),
        #[cfg(debug_assertions)]
        Err(e) => {
            log::warn!("peek react failed, using mock: {e}");
            Ok(mock(allowed, reaction))
        }
        #[cfg(not(debug_assertions))]
        Err(e) => Err(e),
    }
}
