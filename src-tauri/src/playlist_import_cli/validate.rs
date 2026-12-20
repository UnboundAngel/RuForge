//! Checks a playlist file before RuForge opens, so a terminal or an agent learns what is wrong right
//! away instead of from a toast in a window it can't see. Mirrors `src/playlistImport/parseImport.ts`,
//! which stays the source of truth: the review screen parses the file again and also merges screenshot
//! overlap, so the song count here can be a little higher than the review's.

use serde_json::Value;

pub const FORMAT_VERSION: u64 = 1;
pub const MAX_ROWS: usize = 1000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DroppedRow {
    pub row: usize,
    pub reason: &'static str,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ImportSummary {
    pub playlist: Option<String>,
    pub songs: usize,
    pub dropped: Vec<DroppedRow>,
    pub truncated: usize,
    pub repaired: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FormatError {
    pub code: &'static str,
    pub message: String,
}

fn err(code: &'static str, message: impl Into<String>) -> Result<ImportSummary, FormatError> {
    Err(FormatError { code, message: message.into() })
}

/// The JSON part of a chatbot reply: the first fenced block, else first `{` or `[` to the last match.
pub fn extract_json_text(reply: &str) -> Option<&str> {
    if let Some(start) = reply.find("```") {
        let after = &reply[start + 3..];
        let after = after.strip_prefix("json").or_else(|| after.strip_prefix("JSON")).unwrap_or(after);
        if let Some(end) = after.find("```") {
            let body = after[..end].trim();
            if body.contains('{') || body.contains('[') {
                return Some(body);
            }
        }
    }
    let obj = reply.find('{');
    let arr = reply.find('[');
    let use_array = matches!((arr, obj), (Some(a), Some(o)) if a < o) || (arr.is_some() && obj.is_none());
    let (start, close) = if use_array { (arr?, ']') } else { (obj?, '}') };
    let end = reply.rfind(close)?;
    (end > start).then(|| &reply[start..=end])
}

/// Trailing commas and curly quotes, the two things chat UIs break most often.
pub fn repair_json(text: &str) -> String {
    let quoted: String = text
        .chars()
        .map(|c| match c {
            '\u{201C}' | '\u{201D}' | '\u{201E}' | '\u{201F}' | '\u{2033}' => '"',
            '\u{2018}' | '\u{2019}' | '\u{201A}' | '\u{201B}' | '\u{2032}' => '\'',
            other => other,
        })
        .collect();
    let chars: Vec<char> = quoted.chars().collect();
    let mut out = String::with_capacity(quoted.len());
    for (i, c) in chars.iter().enumerate() {
        if *c == ',' {
            let next = chars[i + 1..].iter().find(|n| !n.is_whitespace());
            if matches!(next, Some(']') | Some('}')) {
                continue;
            }
        }
        out.push(*c);
    }
    out
}

fn text_field(v: Option<&Value>) -> Option<String> {
    let t = v?.as_str()?.trim();
    (!t.is_empty() && !t.eq_ignore_ascii_case("null")).then(|| t.to_string())
}

fn parse_json(text: &str) -> Result<(Value, bool), FormatError> {
    match serde_json::from_str::<Value>(text) {
        Ok(v) => Ok((v, false)),
        Err(first) => serde_json::from_str::<Value>(&repair_json(text)).map(|v| (v, true)).map_err(|_| FormatError {
            code: "invalid_json",
            message: format!("The JSON has an error on line {}, column {}.", first.line(), first.column()),
        }),
    }
}

fn track_list(data: &Value) -> Result<(&Vec<Value>, Option<String>), FormatError> {
    let not_ours = || FormatError {
        code: "not_ruforge_import",
        message: "That JSON isn't a RuForge playlist. It needs a \"tracks\" list.".into(),
    };
    if let Some(rows) = data.as_array() {
        return Ok((rows, None));
    }
    let obj = data.as_object().ok_or_else(not_ours)?;
    if let Some(version) = obj.get("ruforge_import") {
        // Same as `Number(version) !== 1` in parseImport.ts, so 1, 1.0 and "1" all pass.
        let number = version.as_f64().or_else(|| version.as_str().and_then(|s| s.trim().parse().ok()));
        if number != Some(FORMAT_VERSION as f64) {
            return Err(FormatError {
                code: "unsupported_version",
                message: format!("This is import format {version}; this RuForge reads format 1."),
            });
        }
    }
    let rows = obj.get("tracks").and_then(Value::as_array).ok_or_else(not_ours)?;
    let playlist = text_field(obj.get("playlist").and_then(|p| p.get("name")));
    Ok((rows, playlist))
}

pub fn validate_import(reply: &str) -> Result<ImportSummary, FormatError> {
    let Some(text) = extract_json_text(reply) else {
        return err("no_json", "No JSON found in the input.");
    };
    let (data, repaired) = parse_json(text)?;
    let (rows, playlist) = track_list(&data)?;
    let mut dropped = Vec::new();
    let mut songs = 0usize;
    for (i, row) in rows.iter().enumerate() {
        let reason = match row.as_object() {
            None => Some("not a song"),
            Some(o) if text_field(o.get("title")).is_none() => Some("no title"),
            Some(_) => None,
        };
        match reason {
            Some(reason) => dropped.push(DroppedRow { row: i + 1, reason }),
            None => songs += 1,
        }
    }
    if songs == 0 {
        let first = dropped.first().map(|d| format!(" Row {}: {}.", d.row, d.reason)).unwrap_or_default();
        return err("no_usable_songs", format!("The playlist has no usable songs.{first}"));
    }
    let truncated = songs.saturating_sub(MAX_ROWS);
    Ok(ImportSummary { playlist, songs: songs - truncated, dropped, truncated, repaired })
}
