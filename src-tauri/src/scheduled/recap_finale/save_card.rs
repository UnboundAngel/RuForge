use base64::Engine;
use serde::Deserialize;
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

const PNG_MAGIC: &[u8] = b"\x89PNG\r\n\x1a\n";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct SaveCardArgs {
    year: i32,
    png_base64: String,
}

/// The host picks the target so the webview never hands Rust a path to write.
pub(super) async fn save_summary_png(app: &AppHandle, args: SaveCardArgs) -> Result<Option<String>, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(args.png_base64.as_bytes())
        .map_err(|_| "Share card image was not valid".to_string())?;
    if !bytes.starts_with(PNG_MAGIC) {
        return Err("Share card image was not a PNG".into());
    }
    let app = app.clone();
    let file_name = format!("RuForge-{}-recap.png", args.year);
    tauri::async_runtime::spawn_blocking(move || {
        let Some(picked) = app
            .dialog()
            .file()
            .set_file_name(file_name)
            .add_filter("PNG image", &["png"])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let mut path = picked.into_path().map_err(|e| e.to_string())?;
        let is_png = path
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("png"));
        if !is_png {
            path.as_mut_os_string().push(".png");
        }
        std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
        Ok(Some(path.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| e.to_string())?
}
