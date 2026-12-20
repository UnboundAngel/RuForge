use std::path::{Path, PathBuf};
use std::sync::Arc;

use async_trait::async_trait;
use media_engine::{
    AuthConfig, EngineError, EngineErrorCode, EventSink, ProcessLauncher, ProcessOutput,
    RuntimeProvider, RuntimeSnapshot, SUBPROCESS_OUTPUT_TIMEOUT_SECS,
};
use tauri::{AppHandle, Emitter};

use crate::deno_binary::resolved_deno_path_if_present;
use crate::tools::paths::{resolve, Tool};
use crate::ytdlp_binary::resolved_ytdlp_path;

pub struct RuForgeRuntimeProvider {
    app: AppHandle,
    active_jobs: Arc<dyn Fn() -> bool + Send + Sync>,
}

impl RuForgeRuntimeProvider {
    pub fn new(app: AppHandle, active_jobs: Arc<dyn Fn() -> bool + Send + Sync>) -> Self {
        Self { app, active_jobs }
    }
}

impl RuntimeProvider for RuForgeRuntimeProvider {
    fn snapshot(&self) -> Result<RuntimeSnapshot, EngineError> {
        let resolved = resolved_ytdlp_path(&self.app);
        let available = resolved.is_some();
        let ytdlp_path = resolved.map(|p| p.display().to_string()).unwrap_or_default();
        let deno = resolved_deno_path_if_present(&self.app).map(|p| p.display().to_string());
        Ok(RuntimeSnapshot {
            ytdlp_path,
            ytdlp_available: available,
            ytdlp_version: None,
            deno_path: deno,
            ffmpeg_path: self.ffmpeg_path().map(|p| p.display().to_string()),
        })
    }

    fn ytdlp_path(&self) -> Result<PathBuf, EngineError> {
        Ok(PathBuf::from(resolve_ytdlp_path(&self.app)?))
    }

    fn deno_path(&self) -> Option<PathBuf> {
        resolved_deno_path_if_present(&self.app)
    }

    fn ffmpeg_path(&self) -> Option<PathBuf> {
        resolve(&self.app, Tool::Ffmpeg)
    }

    fn has_active_jobs(&self) -> bool {
        (self.active_jobs)()
    }
}

fn resolve_ytdlp_path(app: &AppHandle) -> Result<String, EngineError> {
    resolved_ytdlp_path(app)
        .map(|p| p.display().to_string())
        .ok_or_else(|| EngineError::new(EngineErrorCode::RuntimeMissing, crate::tools::missing_message()))
}

/// Direct tokio spawn for inspect/simulate. Tauri shell event channels can stall after
/// yt-dlp exits when multiple hydrations run (queued downloads), leaving prepare hung.
async fn output_via_tokio(exe: &Path, args: &[String]) -> Result<ProcessOutput, EngineError> {
    use crate::child_job::DieWithParent;
    use crate::no_console::NoConsole;
    let mut child = tokio::process::Command::new(exe)
        .no_console()
        .args(args)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        // The Linux ChildJob kills the tree and must run before the root dies (see child_job).
        .kill_on_drop(cfg!(not(target_os = "linux")))
        .die_with_parent()
        .spawn()
        .map_err(|e| {
            EngineError::new(
                EngineErrorCode::ProcessLaunchFailure,
                format!("Failed to launch {}: {}", exe.display(), e),
            )
        })?;
    let child_job = child.id().and_then(crate::child_job::ChildJob::adopt);

    let mut stdout_pipe = child.stdout.take().expect("stdout piped");
    let mut stderr_pipe = child.stderr.take().expect("stderr piped");

    let collect = async {
        use tokio::io::AsyncReadExt;
        let mut stdout = Vec::new();
        let mut stderr = Vec::new();
        let (stdout_res, stderr_res, status_res) = tokio::join!(
            stdout_pipe.read_to_end(&mut stdout),
            stderr_pipe.read_to_end(&mut stderr),
            child.wait(),
        );
        let _ = stdout_res;
        let _ = stderr_res;
        (status_res, stdout, stderr)
    };

    let outcome = tokio::time::timeout(
        std::time::Duration::from_secs(SUBPROCESS_OUTPUT_TIMEOUT_SECS),
        collect,
    )
    .await;
    let Ok((status, stdout, stderr)) = outcome else {
        // start_kill reaches only yt-dlp; on Linux the guard also takes its python, deno and ffmpeg.
        #[cfg(target_os = "linux")]
        drop(child_job);
        let _ = child.start_kill();
        let _ = child.wait().await;
        return Err(EngineError::new(
            EngineErrorCode::RuntimeExecutionFailed,
            format!("yt-dlp timed out after {SUBPROCESS_OUTPUT_TIMEOUT_SECS}s"),
        ));
    };
    crate::child_job::ChildJob::exited(child_job);
    match status {
        Ok(status) => Ok(ProcessOutput {
            status_code: status.code(),
            stdout,
            stderr,
        }),
        Err(e) => Err(EngineError::new(
            EngineErrorCode::ProcessLaunchFailure,
            format!("Failed to run {}: {}", exe.display(), e),
        )),
    }
}

pub struct TauriProcessLauncher {
    app: AppHandle,
}

impl TauriProcessLauncher {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }
}

#[async_trait]
impl ProcessLauncher for TauriProcessLauncher {
    async fn output(&self, _exe: &Path, args: &[String]) -> Result<ProcessOutput, EngineError> {
        let path = resolve_ytdlp_path(&self.app)?;
        output_via_tokio(Path::new(&path), args).await
    }

    async fn spawn(
        &self,
        _exe: &Path,
        args: &[String],
    ) -> Result<media_engine::SpawnedProcess, EngineError> {
        let path = resolve_ytdlp_path(&self.app)?;
        crate::media_engine_spawn::spawn_via_tokio(Path::new(&path), args)
    }

    async fn kill_tree(&self, pid: u32) -> Result<(), EngineError> {
        crate::media_engine_spawn::kill_tree_pid(pid);
        Ok(())
    }
}

pub struct TauriEventSink {
    app: AppHandle,
}

impl TauriEventSink {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }
}

impl EventSink for TauriEventSink {
    fn emit(&self, event: media_engine::EngineEvent) {
        use media_engine::EngineEvent;
        match event {
            EngineEvent::Progress(p) => {
                let _ = self.app.emit(
                    "download-progress",
                    ProgressPayload {
                        job_id: p.job_id,
                        percentage: p.percentage,
                        speed: p.speed,
                        eta: p.eta,
                        status: match p.status {
                            media_engine::DownloadStatus::PostProcessing => "processing".into(),
                            _ => "downloading".into(),
                        },
                        current_index: p.current_index,
                        total_items: p.total_items,
                        current_item_title: p.current_item_title,
                        downloaded_bytes: p.downloaded_bytes,
                        total_bytes: p.total_bytes,
                    },
                );
            }
            EngineEvent::JobFinished {
                job_id,
                success,
                error,
                output_path,
            } => {
                let _ = self.app.emit(
                    "download-job-finished",
                    DownloadJobFinishedPayload {
                        job_id,
                        url: String::new(),
                        success,
                        error,
                        output_path,
                    },
                );
            }
            EngineEvent::JobPaused { job_id } => {
                let _ = self.app.emit("download-job-paused", job_id);
            }
        }
    }
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressPayload {
    pub job_id: String,
    pub percentage: f32,
    pub speed: String,
    pub eta: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub current_index: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total_items: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub current_item_title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub downloaded_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total_bytes: Option<u64>,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadJobFinishedPayload {
    pub job_id: String,
    pub url: String,
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_path: Option<String>,
}

pub struct MediaEngineState {
    pub engine: media_engine::MediaEngine,
}

impl MediaEngineState {
    pub fn new(
        app: AppHandle,
        max_concurrent: usize,
        active_jobs: Arc<dyn Fn() -> bool + Send + Sync>,
    ) -> Self {
        let runtime = Arc::new(RuForgeRuntimeProvider::new(app.clone(), active_jobs));
        let events = Arc::new(TauriEventSink::new(app.clone()));
        let launcher = Arc::new(TauriProcessLauncher::new(app));
        let config = media_engine::MediaEngineConfig {
            max_concurrent_downloads: max_concurrent,
            ..Default::default()
        };
        let engine = media_engine::MediaEngine::new(
            config,
            runtime,
            launcher,
            events,
            Arc::new(media_engine::MemoryJobStore::default()),
        );
        engine.on_startup();
        Self { engine }
    }
}

pub fn auth_from_download_options(
    browser_cookies: Option<&str>,
    cookie_file: Option<&str>,
    browser_cookie_arg: Option<String>,
) -> Result<Option<AuthConfig>, String> {
    if let Some(file) = cookie_file.filter(|s| !s.is_empty()) {
        media_engine::cookie_file::validate_cookie_file(file)?;
        return Ok(Some(AuthConfig {
            cookie_file: Some(file.to_string()),
            browser_label: None,
        }));
    }
    if let Some(browser) =
        browser_cookies.filter(|s| !s.is_empty() && *s != "chrome" && *s != "custom")
    {
        return Ok(Some(AuthConfig {
            cookie_file: None,
            browser_label: browser_cookie_arg.or_else(|| Some(browser.to_string())),
        }));
    }
    Ok(None)
}
