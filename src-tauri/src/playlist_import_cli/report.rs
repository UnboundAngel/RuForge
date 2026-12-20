//! What `ruforge --import` prints and the exit code it returns. Every outcome ends with a `Hint:` line
//! (AGENTS.md > Terminal output), and `--json` puts the same hint in the JSON so an agent gets it either
//! way. Error `code` strings and exit codes are a contract for scripts; the wording around them is not.

use serde_json::{json, Value};

use super::args::ReadError;
use super::validate::{FormatError, ImportSummary};

pub const EXIT_OK: i32 = 0;
pub const EXIT_USAGE: i32 = 2;
pub const EXIT_UNREADABLE: i32 = 3;
pub const EXIT_INVALID: i32 = 4;
pub const EXIT_APP: i32 = 5;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SentTo {
    /// RuForge was already open (or in the tray) and got the playlist.
    Running,
    /// RuForge was closed, so this command started it.
    Started,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Outcome {
    Help,
    Usage(String),
    ReadFailed(ReadError),
    Invalid { label: String, error: FormatError },
    Checked { label: String, summary: ImportSummary },
    Opened { label: String, summary: ImportSummary, sent_to: SentTo },
    AppFailed { label: String, message: String },
    #[cfg_attr(not(windows), allow(dead_code))]
    PathAdded { dir: String, changed: bool },
    #[cfg_attr(not(windows), allow(dead_code))]
    PathRemoved { dir: String, changed: bool },
    PathFailed(String),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Rendered {
    pub stdout: String,
    pub stderr: String,
    pub code: i32,
}

pub const HELP: &str = "\
ruforge --import <file>      Open a playlist file in RuForge's import review (Music).
ruforge --import -           Read the playlist from stdin instead of a file.
ruforge --import <file> --check   Only check the file; RuForge doesn't open.
ruforge --register-path       Add the ruforge command to your user PATH (the installer does this).
ruforge --unregister-path     Take it off again. Neither needs admin.
Add --json to any of these for one JSON object on stdout (ok, hint, and error or summary).

Nothing downloads from the terminal. RuForge opens the review, matches each song on YouTube,
and a person picks Save there. Works whether RuForge is closed, open, or in the tray.

File format (version 1). Chatbot replies work too: RuForge reads the first ```json block.
{
  \"ruforge_import\": 1,
  \"playlist\": { \"name\": \"Late Night Drive\", \"source\": \"spotify\" },
  \"tracks\": [
    { \"title\": \"Blinding Lights\", \"artists\": [\"The Weeknd\"], \"album\": \"After Hours\", \"duration\": \"3:20\", \"unclear\": false }
  ]
}
Each track needs a title. artists is a list; album, duration (m:ss) and unclear are optional, null when
unknown. source is spotify, apple_music, youtube_music, tidal, soundcloud, other or null. Up to 1000 songs.

Examples:
  ruforge --import \"Late Night Drive.json\"
  Get-Clipboard | ruforge --import -
  ruforge --import list.json --check --json

Exit codes: 0 done, 2 bad options, 3 can't read the file or stdin, 4 not a valid playlist,
5 RuForge couldn't start or the PATH change failed.";

fn dropped_lines(summary: &ImportSummary) -> String {
    let mut out = String::new();
    for d in &summary.dropped {
        out.push_str(&format!("Row {} skipped: {}\n", d.row, d.reason));
    }
    if summary.truncated > 0 {
        out.push_str(&format!("{} songs past the 1000-song limit were left out\n", summary.truncated));
    }
    out
}

fn songs_phrase(summary: &ImportSummary) -> String {
    let n = summary.songs;
    let songs = if n == 1 { "1 song".to_string() } else { format!("{n} songs") };
    match &summary.playlist {
        Some(name) => format!("{songs} for \"{name}\""),
        None => songs,
    }
}

fn summary_json(summary: &ImportSummary) -> Value {
    json!({
        "playlist": summary.playlist,
        "songs": summary.songs,
        "dropped": summary.dropped.iter().map(|d| json!({ "row": d.row, "reason": d.reason })).collect::<Vec<_>>(),
        "truncated": summary.truncated,
        "repaired": summary.repaired,
    })
}

struct Parts {
    ok: bool,
    code: i32,
    message: String,
    hint: String,
    json: Value,
}

fn failure(code: i32, error_code: &str, message: String, hint: String) -> Parts {
    let json = json!({ "error": { "code": error_code, "message": message } });
    Parts { ok: false, code, message, hint, json }
}

fn invalid_hint(error: &FormatError) -> String {
    match error.code {
        "invalid_json" => "Fix the JSON at that line and column, then run the same command again.".into(),
        "unsupported_version" => "The file was made for a newer RuForge; update RuForge, or set \"ruforge_import\": 1.".into(),
        "no_usable_songs" => "Every row was skipped; give each track a \"title\" and run the same command again.".into(),
        _ => "The input isn't a RuForge playlist; run `ruforge --help` for the format and an example, then try again.".into(),
    }
}

fn read_hint(error: &ReadError) -> String {
    match error.code {
        "file_not_found" => "Nothing was opened because the path is wrong; check it (relative paths start in this folder) and run the command again.".into(),
        "stdin_empty" => "Nothing was piped in; pipe the playlist JSON into `ruforge --import -`, or pass a file path instead.".into(),
        "file_too_big" => "The input is far bigger than any playlist; make sure the path points at the playlist JSON.".into(),
        _ => format!("{} Save the playlist as a UTF-8 or UTF-16 text file and run the command again.", error.message),
    }
}

fn parts(outcome: &Outcome) -> Parts {
    match outcome {
        Outcome::Help => Parts {
            ok: true,
            code: EXIT_OK,
            message: HELP.into(),
            hint: "This only printed help; run `ruforge --import <file> --check` to test a file without opening RuForge.".into(),
            json: json!({ "help": HELP }),
        },
        Outcome::Usage(message) => failure(
            EXIT_USAGE,
            "usage",
            message.clone(),
            "Nothing ran; run `ruforge --help` for the options and an example.".into(),
        ),
        Outcome::ReadFailed(e) => failure(EXIT_UNREADABLE, e.code, e.message.clone(), read_hint(e)),
        Outcome::Invalid { label, error } => {
            let message = format!("{label}: {}", error.message);
            failure(EXIT_INVALID, error.code, message, invalid_hint(error))
        }
        Outcome::Checked { label, summary } => Parts {
            ok: true,
            code: EXIT_OK,
            message: format!("{label} looks good: {}.\n{}", songs_phrase(summary), dropped_lines(summary)),
            hint: "The file is valid and RuForge didn't open; run the same command without --check to open the review.".into(),
            json: json!({ "status": "checked", "file": label, "summary": summary_json(summary) }),
        },
        Outcome::Opened { label, summary, sent_to } => {
            let (status, how) = match sent_to {
                SentTo::Running => ("sent_to_running", "Sent to RuForge"),
                SentTo::Started => ("started", "Started RuForge with"),
            };
            Parts {
                ok: true,
                code: EXIT_OK,
                message: format!("{how} {label}: {}.\n{}", songs_phrase(summary), dropped_lines(summary)),
                hint: "The import review is open in RuForge's Music view; nothing downloads until a person checks the matches and picks Save there.".into(),
                json: json!({ "status": status, "file": label, "summary": summary_json(summary) }),
            }
        }
        Outcome::AppFailed { label, message } => failure(
            EXIT_APP,
            "app_failed",
            format!("{label} was checked, but RuForge didn't start: {message}"),
            "The playlist is fine; open RuForge by hand and run the same command again.".into(),
        ),
        Outcome::PathAdded { dir, changed } => Parts {
            ok: true,
            code: EXIT_OK,
            message: if *changed { format!("Added {dir} to your user PATH.") } else { format!("{dir} was already on your user PATH.") },
            hint: "Open a new terminal, then `ruforge --help` works from any folder.".into(),
            json: json!({ "status": "path_added", "dir": dir, "changed": changed }),
        },
        Outcome::PathRemoved { dir, changed } => Parts {
            ok: true,
            code: EXIT_OK,
            message: if *changed { format!("Removed {dir} from your user PATH.") } else { format!("{dir} wasn't on your user PATH.") },
            hint: "The ruforge command is gone from new terminals; nothing else on your PATH changed.".into(),
            json: json!({ "status": "path_removed", "dir": dir, "changed": changed }),
        },
        Outcome::PathFailed(message) => failure(
            EXIT_APP,
            "path_failed",
            message.clone(),
            "Your PATH was left as it was; RuForge still works, run it by its full path instead.".into(),
        ),
    }
}

/// Human mode: the result and its hint go to stdout on success and stderr on failure, hint last.
/// `--json`: exactly one JSON object on stdout, and the hint line on stderr so the JSON stays parseable.
pub fn render(outcome: &Outcome, json_mode: bool) -> Rendered {
    let p = parts(outcome);
    let hint_line = format!("Hint: {}\n", p.hint);
    if json_mode {
        let mut doc = p.json;
        doc["ok"] = Value::Bool(p.ok);
        doc["exit_code"] = Value::from(p.code);
        doc["hint"] = Value::String(p.hint.clone());
        return Rendered { stdout: format!("{doc}\n"), stderr: hint_line, code: p.code };
    }
    let mut body = p.message.trim_end().to_string();
    body.push('\n');
    body.push_str(&hint_line);
    if p.ok {
        Rendered { stdout: body, stderr: String::new(), code: p.code }
    } else {
        Rendered { stdout: String::new(), stderr: body, code: p.code }
    }
}
