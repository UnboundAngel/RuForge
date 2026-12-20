// Lets `use tauri_plugin_shell::process::CommandChild` in the app module resolve to the stub below.
extern crate self as tauri_plugin_shell;

pub mod process {
    #[derive(Debug, PartialEq, Eq)]
    pub struct CommandChild(pub u32);
}

pub mod process_tree {
    use std::sync::Mutex;

    pub static KILLED: Mutex<Vec<u32>> = Mutex::new(Vec::new());

    pub fn kill_shell_child_tree(child: crate::process::CommandChild) {
        KILLED.lock().unwrap().push(child.0);
    }
}

#[path = "../../../src/download_job_manager.rs"]
pub mod download_job_manager;

#[cfg(test)]
mod tests {
    use super::download_job_manager::DownloadJobManager;
    use super::process::CommandChild;

    fn running(m: &DownloadJobManager, id: &str, pid: u32) {
        m.try_claim_active_job(id).unwrap();
        assert!(m.place_running_child(id, CommandChild(pid)).unwrap().is_ok());
    }

    #[test]
    fn pausing_a_running_job_flags_it_once() {
        let m = DownloadJobManager::default();
        running(&m, "a", 1);
        assert_eq!(m.pause_job("a").unwrap(), Some(CommandChild(1)));
        assert!(m.take_paused("a").unwrap());
        assert!(!m.take_paused("a").unwrap());
    }

    #[test]
    fn pausing_an_idle_job_leaves_no_flag() {
        let m = DownloadJobManager::default();
        assert_eq!(m.pause_job("idle").unwrap(), None);
        assert!(!m.take_paused("idle").unwrap());
    }

    #[test]
    fn pausing_a_starting_job_cancels_without_flag() {
        let m = DownloadJobManager::default();
        m.try_claim_active_job("s").unwrap();
        assert_eq!(m.pause_job("s").unwrap(), None);
        assert!(!m.take_paused("s").unwrap());
        assert_eq!(
            m.place_running_child("s", CommandChild(7)).unwrap(),
            Err(CommandChild(7))
        );
    }

    #[test]
    fn pause_after_natural_exit_does_not_poison_next_run() {
        let m = DownloadJobManager::default();
        running(&m, "r", 2);
        m.remove_active("r").unwrap();
        assert!(!m.take_paused("r").unwrap());
        assert_eq!(m.pause_job("r").unwrap(), None);
        running(&m, "r", 3);
        assert!(!m.take_paused("r").unwrap());
    }

    #[test]
    fn new_claim_clears_a_leftover_flag() {
        let m = DownloadJobManager::default();
        m.mark_paused("x").unwrap();
        m.try_claim_active_job("x").unwrap();
        assert!(!m.take_paused("x").unwrap());
    }

    #[test]
    fn stop_all_flags_only_running_children() {
        let m = DownloadJobManager::default();
        running(&m, "run", 10);
        m.try_claim_active_job("pend").unwrap();
        assert_eq!(m.stop_all_active_downloads().unwrap(), 1);
        assert!(m.take_paused("run").unwrap());
        assert!(!m.take_paused("pend").unwrap());
        assert!(!m.has_active_downloads().unwrap());
    }
}
