use std::path::Path;

use serde_json::Value;

use crate::args::{parse_cli, read_import_stdin, decode_text, staged_path_from_args, CliRequest, ImportInput};
use crate::report::{render, Outcome, SentTo, EXIT_INVALID, EXIT_OK, EXIT_UNREADABLE, EXIT_USAGE};
use crate::staging::{stage_text_in, take_staged_in};
use crate::user_path::{looks_like_dev_build, path_with_entry, path_without_entry, shim_body};
use crate::validate::validate_import;

const SAMPLE: &str = include_str!("../../../../docs/ruforge/playlist-import-sample.json");

fn cli(args: &[&str]) -> Option<CliRequest> {
    parse_cli(std::iter::once("ruforge.exe").chain(args.iter().copied()))
}

fn import(input: ImportInput, json: bool, check: bool) -> Option<CliRequest> {
    Some(CliRequest::Import { input, json, check })
}

#[test]
fn normal_launches_are_not_terminal_commands() {
    assert_eq!(cli(&[]), None);
    assert_eq!(cli(&["--silently"]), None);
    assert_eq!(cli(&["ruforge://focus"]), None);
    assert_eq!(cli(&["--import-staged", "C:\\x\\import-1-2.json"]), None);
}

#[test]
fn import_forms() {
    assert_eq!(cli(&["--import", "a.json"]), import(ImportInput::File("a.json".into()), false, false));
    assert_eq!(cli(&["--import=a b.json"]), import(ImportInput::File("a b.json".into()), false, false));
    assert_eq!(cli(&["--import", "-", "--json"]), import(ImportInput::Stdin, true, false));
    assert_eq!(cli(&["--check", "--import", "a.json", "--json"]), import(ImportInput::File("a.json".into()), true, true));
}

#[test]
fn usage_errors() {
    assert!(matches!(cli(&["--import"]), Some(CliRequest::Usage { .. })));
    assert!(matches!(cli(&["--import", "--json"]), Some(CliRequest::Usage { json: true, .. })));
    assert!(matches!(cli(&["--import", "a.json", "--yes"]), Some(CliRequest::Usage { .. })));
    assert_eq!(cli(&["--help"]), Some(CliRequest::Help));
    assert_eq!(cli(&["/?"]), Some(CliRequest::Help));
    assert_eq!(cli(&["--register-path"]), Some(CliRequest::RegisterPath { json: false }));
    assert_eq!(cli(&["--unregister-path", "--json"]), Some(CliRequest::UnregisterPath { json: true }));
}

#[test]
fn staged_path_is_found_in_forwarded_argv() {
    let args = ["C:\\RuForge\\ruforge.exe", "--import-staged", "C:\\T\\RuForge-import\\import-1-2.json"];
    assert_eq!(staged_path_from_args(args), Some("C:\\T\\RuForge-import\\import-1-2.json".into()));
    assert_eq!(staged_path_from_args(["ruforge.exe", "--silently"]), None);
}

#[test]
fn reads_bom_text() {
    let mut le = vec![0xFF, 0xFE];
    for u in "{\"a\":1}".encode_utf16() {
        le.extend_from_slice(&u.to_le_bytes());
    }
    assert_eq!(decode_text(&le).as_deref(), Some("{\"a\":1}"));
    assert_eq!(decode_text(b"\xEF\xBB\xBF{}").as_deref(), Some("{}"));
    assert_eq!(read_import_stdin(&b"   "[..]).unwrap_err().code, "stdin_empty");
}

#[test]
fn sample_file_validates() {
    let s = validate_import(SAMPLE).unwrap();
    assert_eq!(s.playlist.as_deref(), Some("Late Night Drive"));
    assert_eq!(s.songs, 3);
    assert!(s.dropped.is_empty());
}

#[test]
fn chatbot_reply_with_trailing_comma_is_repaired() {
    let reply = "Here you go:\n```json\n{\"ruforge_import\": 1, \"tracks\": [{\"title\": \"A\", \"artists\": [],},]}\n```\nEnjoy!";
    let s = validate_import(reply).unwrap();
    assert_eq!(s.songs, 1);
    assert!(s.repaired);
}

#[test]
fn format_errors_have_stable_codes() {
    assert_eq!(validate_import("hello").unwrap_err().code, "no_json");
    assert_eq!(validate_import("{\"ruforge_import\": 1, \"tracks\": [}").unwrap_err().code, "invalid_json");
    assert_eq!(validate_import("{\"hello\": 1}").unwrap_err().code, "not_ruforge_import");
    assert_eq!(validate_import("{\"ruforge_import\": 2, \"tracks\": []}").unwrap_err().code, "unsupported_version");
    assert_eq!(validate_import("{\"ruforge_import\": 1, \"tracks\": [{\"artists\": []}]}").unwrap_err().code, "no_usable_songs");
}

#[test]
fn dropped_rows_are_reported() {
    let s = validate_import("{\"ruforge_import\": 1, \"tracks\": [{\"title\": \"A\"}, 5, {\"title\": \"\"}]}").unwrap();
    assert_eq!(s.songs, 1);
    assert_eq!(s.dropped.len(), 2);
}

fn every_outcome() -> Vec<Outcome> {
    let summary = validate_import(SAMPLE).unwrap();
    let error = validate_import("{\"hello\": 1}").unwrap_err();
    let read = read_import_stdin(&b""[..]).unwrap_err();
    vec![
        Outcome::Help,
        Outcome::Usage("bad".into()),
        Outcome::ReadFailed(read),
        Outcome::Invalid { label: "a.json".into(), error },
        Outcome::Checked { label: "a.json".into(), summary: summary.clone() },
        Outcome::Opened { label: "a.json".into(), summary: summary.clone(), sent_to: SentTo::Running },
        Outcome::Opened { label: "a.json".into(), summary, sent_to: SentTo::Started },
        Outcome::AppFailed { label: "a.json".into(), message: "x".into() },
        Outcome::PathAdded { dir: "C:\\R\\bin".into(), changed: true },
        Outcome::PathRemoved { dir: "C:\\R\\bin".into(), changed: false },
        Outcome::PathFailed("no".into()),
    ]
}

#[test]
fn every_human_outcome_ends_with_a_hint_line() {
    for o in every_outcome() {
        let r = render(&o, false);
        let text = if r.code == EXIT_OK { &r.stdout } else { &r.stderr };
        let last = text.trim_end().lines().last().unwrap();
        assert!(last.starts_with("Hint: ") && last.len() > 20, "{o:?}: {last}");
        assert!(!text.contains('\u{2014}'), "emdash in {o:?}");
    }
}

#[test]
fn every_json_outcome_is_one_document_with_a_hint() {
    for o in every_outcome() {
        let r = render(&o, true);
        let doc: Value = serde_json::from_str(r.stdout.trim()).unwrap();
        assert_eq!(doc["exit_code"], r.code, "{o:?}");
        assert_eq!(doc["ok"], r.code == EXIT_OK, "{o:?}");
        assert!(doc["hint"].as_str().is_some_and(|h| !h.is_empty()), "{o:?}");
        assert!(r.stderr.starts_with("Hint: "), "{o:?}");
        if r.code != EXIT_OK {
            assert!(doc["error"]["code"].as_str().is_some(), "{o:?}");
        }
    }
}

#[test]
fn exit_codes() {
    assert_eq!(render(&Outcome::Usage("x".into()), false).code, EXIT_USAGE);
    let read = read_import_stdin(&b""[..]).unwrap_err();
    assert_eq!(render(&Outcome::ReadFailed(read), false).code, EXIT_UNREADABLE);
    let error = validate_import("nope").unwrap_err();
    assert_eq!(render(&Outcome::Invalid { label: "a".into(), error }, true).code, EXIT_INVALID);
}

#[test]
fn path_edits_keep_everything_else() {
    let dir = "C:\\Users\\a\\AppData\\Local\\RuForge\\bin";
    assert_eq!(path_with_entry("", dir).as_deref(), Some(dir));
    let cur = "%USERPROFILE%\\.cargo\\bin;;C:\\Tools\\";
    let added = path_with_entry(cur, dir).unwrap();
    assert_eq!(added, format!("{cur};{dir}"));
    assert_eq!(path_with_entry(&added, &dir.to_uppercase()), None);
    assert_eq!(path_with_entry("C:\\a;", dir).unwrap(), format!("C:\\a;{dir}"));
    assert_eq!(path_without_entry(&added, dir).as_deref(), Some(cur));
    assert_eq!(path_without_entry(&format!("\"{dir}\\\";C:\\x"), dir).as_deref(), Some("C:\\x"));
    assert_eq!(path_without_entry(cur, dir), None);
}

#[test]
fn shim_and_dev_build() {
    let body = shim_body("ruforge.exe");
    assert!(body.contains("\"%~dp0..\\ruforge.exe\" %*"));
    assert!(body.contains("exit /b %ERRORLEVEL%"));
    assert!(looks_like_dev_build(Path::new("C:/src/ruforge/src-tauri/target/debug")));
    assert!(!looks_like_dev_build(Path::new("C:/Users/a/AppData/Local/RuForge")));
}

#[test]
fn staging_round_trip_and_refusals() {
    let tmp = std::env::temp_dir().join(format!("rf-pic-test-{}", std::process::id()));
    let dir = tmp.join("RuForge-import");
    let staged = stage_text_in(&dir, SAMPLE).unwrap();
    assert_eq!(take_staged_in(&dir, &staged).unwrap(), SAMPLE);
    assert!(!staged.exists(), "staged file is deleted after reading");
    assert!(take_staged_in(&dir, &staged).is_err());

    let outside = tmp.join("import-1-2.json");
    std::fs::write(&outside, "secret").unwrap();
    assert!(take_staged_in(&dir, &outside).is_err(), "files outside the staging folder are refused");
    let odd = dir.join("notes.json");
    std::fs::write(&odd, "x").unwrap();
    assert!(take_staged_in(&dir, &odd).is_err(), "only import-*.json names are taken");
    let _ = std::fs::remove_dir_all(&tmp);
}

#[test]
fn version_matches_the_ts_parser() {
    for v in ["1", "1.0", "\"1\"", "\" 1 \""] {
        let doc = format!("{{\"ruforge_import\": {v}, \"tracks\": [{{\"title\": \"A\"}}]}}");
        assert!(validate_import(&doc).is_ok(), "{v}");
    }
    let bare = "[{\"title\": \"A\", \"artists\": [\"B\"]}]";
    assert_eq!(validate_import(bare).unwrap().songs, 1);
}
