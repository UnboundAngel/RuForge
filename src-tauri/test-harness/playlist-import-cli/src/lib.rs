//! Std-only parts of `src/playlist_import_cli/`: argv, file reading, the format check, the terminal
//! output contract, the per-user PATH text edits and the staging folder. The Win32 and Tauri parts
//! (`windows_io.rs`, `front.rs`, `path_command.rs`, `mod.rs`) need a live Windows run.
//! The modules sit at the crate root because they reach each other through `super::`.

#[path = "../../../src/playlist_import_cli/args.rs"]
pub mod args;
#[path = "../../../src/playlist_import_cli/report.rs"]
pub mod report;
#[path = "../../../src/playlist_import_cli/staging.rs"]
pub mod staging;
#[path = "../../../src/playlist_import_cli/user_path.rs"]
pub mod user_path;
#[path = "../../../src/playlist_import_cli/validate.rs"]
pub mod validate;

#[cfg(test)]
mod tests;
