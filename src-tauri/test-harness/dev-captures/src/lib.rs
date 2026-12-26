//! Compiles the std-only parts of `commands/dev_captures/` so their tests run on Windows.

#[path = "../../../src/commands/dev_captures/names.rs"]
pub mod names;

#[path = "../../../src/commands/dev_captures/store.rs"]
pub mod store;

#[path = "../../../src/commands/dev_captures/edit.rs"]
pub mod edit;
