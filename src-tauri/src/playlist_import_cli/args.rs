//! Command line for `ruforge --import`. Std only so `src-tauri/test-harness/playlist-import-cli/` can
//! test it without Tauri.

use std::path::{Path, PathBuf};

/// A 1000-song reply is well under 1 MiB; the cap only stops someone pointing at a video by mistake.
pub const MAX_IMPORT_BYTES: u64 = 4 * 1024 * 1024;

/// Handed from the terminal process to the app process. Only files inside `staging_dir()` are accepted.
pub const STAGED_FLAG: &str = "--import-staged";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ImportInput {
    File(String),
    Stdin,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CliRequest {
    Help,
    Import { input: ImportInput, json: bool, check: bool },
    RegisterPath { json: bool },
    UnregisterPath { json: bool },
    Usage { message: String, json: bool },
}

const HELP_FLAGS: [&str; 3] = ["--help", "-h", "/?"];

fn is_import_flag(arg: &str) -> bool {
    arg == "--import" || arg.starts_with("--import=")
}

/// `None` means a normal app launch. Only argv that names a terminal command turns into a request, so a
/// deep link (`ruforge://...`) or autostart's `--silently` never lands here.
pub fn parse_cli<I, S>(args: I) -> Option<CliRequest>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let args: Vec<String> = args.into_iter().skip(1).map(|a| a.as_ref().to_string()).collect();
    let json = args.iter().any(|a| a == "--json");
    if args.iter().any(|a| HELP_FLAGS.contains(&a.as_str())) && !args.iter().any(|a| a == STAGED_FLAG) {
        return Some(CliRequest::Help);
    }
    if args.iter().any(|a| a == "--register-path") {
        return Some(CliRequest::RegisterPath { json });
    }
    if args.iter().any(|a| a == "--unregister-path") {
        return Some(CliRequest::UnregisterPath { json });
    }
    let pos = args.iter().position(|a| is_import_flag(a))?;
    let check = args.iter().any(|a| a == "--check");
    let raw = match args[pos].strip_prefix("--import=") {
        Some(rest) => Some(rest.to_string()),
        None => args.get(pos + 1).cloned(),
    };
    let raw = raw.map(|r| r.trim().trim_matches('"').to_string()).filter(|r| !r.is_empty());
    let input = match raw.as_deref() {
        None => None,
        Some("-") => Some(ImportInput::Stdin),
        Some(r) if r.starts_with("--") => None,
        Some(r) => Some(ImportInput::File(r.to_string())),
    };
    if let Some(unknown) = args.iter().enumerate().find_map(|(i, a)| unknown_flag(i, a, pos)) {
        return Some(CliRequest::Usage { message: format!("RuForge doesn't know the option {unknown}."), json });
    }
    Some(match input {
        Some(input) => CliRequest::Import { input, json, check },
        None => CliRequest::Usage {
            message: "--import needs a file path, or - to read the playlist from stdin.".into(),
            json,
        },
    })
}

fn unknown_flag(i: usize, arg: &str, import_pos: usize) -> Option<String> {
    let known = ["--json", "--check"];
    let is_value = i == import_pos + 1 && arg == "-";
    if is_value || i == import_pos || !arg.starts_with('-') || known.contains(&arg) {
        return None;
    }
    Some(arg.to_string())
}

/// The staged path the app process should open, from its own argv or a forwarded one.
pub fn staged_path_from_args<I, S>(args: I) -> Option<PathBuf>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    let mut it = args.into_iter().skip(1);
    while let Some(arg) = it.next() {
        if arg.as_ref() == STAGED_FLAG {
            return it.next().map(|p| PathBuf::from(p.as_ref()));
        }
    }
    None
}

/// Relative paths resolve against the terminal the user typed in.
pub fn resolve_import_path(raw: &str, cwd: &Path) -> PathBuf {
    let p = Path::new(raw);
    if p.is_absolute() {
        p.to_path_buf()
    } else {
        cwd.join(p)
    }
}

pub fn file_label(path: &Path) -> String {
    path.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReadError {
    pub code: &'static str,
    pub message: String,
}

fn read_error(code: &'static str, message: String) -> ReadError {
    ReadError { code, message }
}

pub fn read_import_file(path: &Path) -> Result<String, ReadError> {
    let name = file_label(path);
    let meta = std::fs::metadata(path)
        .map_err(|_| read_error("file_not_found", format!("Couldn't find {}.", path.display())))?;
    if !meta.is_file() {
        return Err(read_error("file_unreadable", format!("{name} is a folder, not a file.")));
    }
    if meta.len() > MAX_IMPORT_BYTES {
        return Err(read_error("file_too_big", format!("{name} is over 4 MB, too big to be a playlist file.")));
    }
    let bytes = std::fs::read(path).map_err(|e| read_error("file_unreadable", format!("Couldn't read {name}: {e}.")))?;
    decode_input(&bytes, &name)
}

pub fn read_import_stdin(stdin: impl std::io::Read) -> Result<String, ReadError> {
    use std::io::Read;
    let mut bytes = Vec::new();
    stdin
        .take(MAX_IMPORT_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| read_error("stdin_unreadable", format!("Couldn't read stdin: {e}.")))?;
    if bytes.len() as u64 > MAX_IMPORT_BYTES {
        return Err(read_error("file_too_big", "stdin is over 4 MB, too big to be a playlist.".into()));
    }
    decode_input(&bytes, "stdin")
}

fn decode_input(bytes: &[u8], name: &str) -> Result<String, ReadError> {
    let text = decode_text(bytes).ok_or_else(|| read_error("file_unreadable", format!("{name} isn't text.")))?;
    if text.trim().is_empty() {
        let code = if name == "stdin" { "stdin_empty" } else { "file_empty" };
        return Err(read_error(code, format!("{name} is empty.")));
    }
    Ok(text)
}

/// Windows PowerShell 5.1 `>` and `Out-File` write UTF-16 with a BOM, Notepad can write a UTF-8 BOM,
/// and JSON parsers reject both.
pub fn decode_text(bytes: &[u8]) -> Option<String> {
    let utf16 = |rest: &[u8], le: bool| -> Option<String> {
        if !rest.len().is_multiple_of(2) {
            return None;
        }
        let units: Vec<u16> = rest
            .chunks_exact(2)
            .map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) })
            .collect();
        String::from_utf16(&units).ok()
    };
    match bytes {
        [0xFF, 0xFE, rest @ ..] => utf16(rest, true),
        [0xFE, 0xFF, rest @ ..] => utf16(rest, false),
        [0xEF, 0xBB, 0xBF, rest @ ..] => String::from_utf8(rest.to_vec()).ok(),
        _ => String::from_utf8(bytes.to_vec()).ok(),
    }
}
