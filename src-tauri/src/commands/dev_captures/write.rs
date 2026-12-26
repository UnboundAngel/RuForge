//! Saves a capture PNG from a raw IPC body (no JSON number array for megabytes of pixels).

use std::path::Path;

use percent_encoding::percent_decode_str;
use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};

use super::edit::save_png;

pub const NAME_HEADER: &str = "x-rf-capture-name";
pub const MODE_HEADER: &str = "x-rf-capture-mode";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DevCaptureWriteResult {
    pub name: String,
    pub modified_ms: u64,
}

pub fn write_png(dir: &Path, request: &Request<'_>) -> Result<DevCaptureWriteResult, String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("expected a raw png body".into());
    };
    let name = request
        .headers()
        .get(NAME_HEADER)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| percent_decode_str(v).decode_utf8().ok())
        .ok_or("missing capture name")?;
    let copy = match request.headers().get(MODE_HEADER).map(|v| v.to_str()) {
        None | Some(Ok("overwrite")) => false,
        Some(Ok("copy")) => true,
        _ => return Err("bad capture mode".into()),
    };
    let (name, modified_ms) = save_png(dir, &name, body, copy)?;
    Ok(DevCaptureWriteResult { name, modified_ms })
}
