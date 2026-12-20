//! Overwrites a capture PNG from a raw IPC body (no JSON number array for megabytes of pixels).

use std::path::Path;

use percent_encoding::percent_decode_str;
use serde::Serialize;
use tauri::ipc::{InvokeBody, Request};

use super::names::{self, PNG};
use super::store::{keep_original, modified_ms};

pub const NAME_HEADER: &str = "x-rf-capture-name";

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
    names::check_png_body(body)?;
    let file = names::capture_file(dir, &name, PNG)?;
    if !file.is_file() {
        return Err("capture not found".into());
    }
    keep_original(dir, &name, &file)?;

    let tmp = dir.join(format!("{name}.tmp"));
    std::fs::write(&tmp, body).map_err(|e| e.to_string())?;
    if let Err(e) = std::fs::rename(&tmp, &file) {
        let _ = std::fs::remove_file(&tmp);
        return Err(e.to_string());
    }
    Ok(DevCaptureWriteResult { name: name.into_owned(), modified_ms: modified_ms(&file) })
}
