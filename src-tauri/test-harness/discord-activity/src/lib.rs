#[path = "../../../src/youtube_id.rs"]
pub mod youtube_id;

pub mod discord_rpc {
    #[path = "../../../../src/discord_rpc/activity.rs"]
    pub mod activity;
    #[path = "../../../../src/discord_rpc/worker.rs"]
    pub mod worker;

    #[cfg(test)]
    mod worker_tests;

    /// Mirrors `DiscordRpcConnection` in `discord_rpc/mod.rs`, which needs tauri.
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum DiscordRpcConnection {
        Disabled,
        Disconnected,
        Connected,
    }
}
