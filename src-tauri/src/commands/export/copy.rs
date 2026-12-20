use std::io;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use crate::commands::export_copy::{self, FastCopyOptions};
use crate::media_bundle::{collect_sidecar_sources, thumb_dir_candidates};
use crate::utils::THUMB_DIR_NAME;

use super::plan::PlannedJob;
use super::{
    copy_step_detail, create_dir_all_tracked, emit_progress, is_media_path, path_display_name,
    ExportRunContext,
};

#[cfg(target_os = "windows")]
fn hide_thumb_root_if_new(thumb_root: &Path) {
    if thumb_root.is_dir() {
        crate::no_console::hide_path(thumb_root);
    }
}

#[cfg(not(target_os = "windows"))]
fn hide_thumb_root_if_new(_thumb_root: &Path) {}

fn copy_dir_all(src_dir: &Path, dest_dir: &Path, ctx: &mut ExportRunContext) -> io::Result<()> {
    create_dir_all_tracked(dest_dir, &mut ctx.created)?;
    for entry in std::fs::read_dir(src_dir)? {
        let entry = entry?;
        let src_path = entry.path();
        let dest_path = dest_dir.join(entry.file_name());
        if src_path.is_dir() {
            copy_dir_all(&src_path, &dest_path, ctx)?;
        } else {
            match copy_file_skip_if_exists(&src_path, &dest_path, ctx) {
                Ok(_) => {}
                Err(e) => return Err(io::Error::new(io::ErrorKind::Other, e)),
            }
        }
    }
    Ok(())
}

pub(super) fn is_destination_failure(err: &io::Error) -> bool {
    match err.kind() {
        io::ErrorKind::StorageFull | io::ErrorKind::ReadOnlyFilesystem => return true,
        _ => {}
    }
    #[cfg(windows)]
    if err.raw_os_error() == Some(112) {
        return true;
    }
    false
}

pub(super) fn is_destination_failure_display(err: &str) -> bool {
    let lower = err.to_lowercase();
    lower.contains("disk full")
        || lower.contains("not enough space")
        || lower.contains("no space left") // Linux ENOSPC
        || lower.contains("read-only file system") // Linux EROFS
        || err.contains("os error 112") // Windows ERROR_DISK_FULL
        || err.contains("os error 28") // ENOSPC
        || err.contains("os error 30") // EROFS
}

pub(super) fn copy_file_skip_if_exists(
    src: &Path,
    dest: &Path,
    ctx: &mut ExportRunContext,
) -> Result<CopyOutcome, String> {
    if let Some(parent) = dest.parent() {
        create_dir_all_tracked(parent, &mut ctx.created).map_err(|e| {
            if is_destination_failure(&e) {
                e.to_string()
            } else {
                format!("Create directory {}: {}", parent.display(), e)
            }
        })?;
    }

    if dest.is_file() {
        if let (Ok(src_meta), Ok(dest_meta)) = (std::fs::metadata(src), std::fs::metadata(dest))
        {
            if src_meta.len() == dest_meta.len() {
                ctx.files_skipped += 1;
                let len = src_meta.len();
                ctx.bytes_copied = ctx.bytes_copied.saturating_add(len);
                if is_media_path(src) {
                    ctx.video_bytes_copied = ctx.video_bytes_copied.saturating_add(len);
                }
                emit_progress_after_file(ctx, src);
                return Ok(CopyOutcome::Skipped);
            }
        }
    }

    let bytes = std::fs::metadata(src).map(|m| m.len()).unwrap_or(0);
    if !dest.exists() {
        ctx.created.push(dest.to_path_buf());
    }
    emit_progress_before_copy(ctx, src);

    if is_media_path(src) {
        ctx.active_video_size = bytes;
        ctx.active_video_done = 0;
        let cancel = Arc::clone(&ctx.cancel);
        let mut progress = VideoCopyProgress {
            ctx,
            src,
            last_pct: None,
        };
        export_copy::fast_copy(
            src,
            dest,
            FastCopyOptions::with_progress(
                &cancel,
                video_copy_bytes_cb,
                &mut progress as *mut _ as *mut (),
            ),
        )?;
        ctx.video_bytes_copied = ctx.video_bytes_copied.saturating_add(bytes);
        ctx.active_video_size = 0;
        ctx.active_video_done = 0;
    } else {
        export_copy::fast_copy(src, dest, FastCopyOptions::new(&ctx.cancel))?;
    }

    ctx.files_copied += 1;
    ctx.bytes_copied = ctx.bytes_copied.saturating_add(bytes);
    emit_progress_after_file(ctx, src);
    Ok(CopyOutcome::Copied)
}

unsafe fn video_copy_bytes_cb(transferred: u64, total: u64, userdata: *mut ()) {
    if userdata.is_null() {
        return;
    }
    let progress = &mut *(userdata as *mut VideoCopyProgress);
    progress.on_bytes(transferred, total);
}

struct VideoCopyProgress<'a> {
    ctx: &'a mut ExportRunContext,
    src: &'a Path,
    last_pct: Option<u64>,
}

impl VideoCopyProgress<'_> {
    fn on_bytes(&mut self, done: u64, total: u64) {
        self.ctx.active_video_done = done;
        if total > 0 {
            self.ctx.active_video_size = total;
        }
        let pct = if total > 0 {
            (done * 100) / total
        } else {
            0
        };
        if self.last_pct == Some(pct) {
            return;
        }
        self.last_pct = Some(pct);
        let file_index = self
            .ctx
            .files_copied
            .saturating_add(self.ctx.files_skipped);
        emit_progress(
            self.ctx,
            "copying",
            Some(self.src),
            file_index,
            Some(copy_step_detail(
                self.src,
                self.ctx.active_video_done,
                self.ctx.active_video_size,
            )),
        );
    }
}

fn emit_progress_before_copy(ctx: &mut ExportRunContext, src: &Path) {
    let file_index = ctx.files_copied.saturating_add(ctx.files_skipped);
    emit_progress(
        ctx,
        "copying",
        Some(src),
        file_index,
        Some(copy_step_detail(
            src,
            ctx.active_video_done,
            ctx.active_video_size,
        )),
    );
}

fn emit_progress_after_file(ctx: &mut ExportRunContext, current: &Path) {
    let file_index = ctx.files_copied.saturating_add(ctx.files_skipped);
    emit_progress(
        ctx,
        "copying",
        Some(current),
        file_index,
        Some(copy_step_detail(
            current,
            ctx.active_video_done,
            ctx.active_video_size,
        )),
    );
}

pub(super) enum CopyOutcome {
    Copied,
    Skipped,
}

fn sidecar_dest_path(dest_media: &Path, sidecar_src: &Path) -> PathBuf {
    let parent = dest_media.parent().unwrap_or_else(|| Path::new(""));
    let fname = sidecar_src
        .file_name()
        .map(PathBuf::from)
        .unwrap_or_default();
    parent.join(fname)
}

fn dest_stem(dest_media: &Path) -> String {
    dest_media
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("media")
        .to_string()
}

pub(super) fn copy_media_bundle_for_job(job: &PlannedJob, ctx: &mut ExportRunContext) -> bool {
    let file_index = ctx.files_copied.saturating_add(ctx.files_skipped);
    let video_name = path_display_name(&job.src_media);
    emit_progress(
        ctx,
        "copying",
        Some(&job.src_media),
        file_index,
        Some(format!("Bundling · {video_name}")),
    );

    let src_parent = match job.src_media.parent() {
        Some(p) => p,
        None => {
            ctx.warnings
                .push(format!("Invalid media path: {}", job.src_media.display()));
            return false;
        }
    };
    let src_stem = match job.src_media.file_stem().and_then(|s| s.to_str()) {
        Some(s) => s,
        None => {
            ctx.warnings.push(format!(
                "Invalid media file name: {}",
                job.src_media.display()
            ));
            return false;
        }
    };

    let dest_parent = job.dest_media.parent().unwrap_or_else(|| Path::new(""));
    let final_stem = dest_stem(&job.dest_media);

    for sidecar in collect_sidecar_sources(src_parent, src_stem) {
        let dest = sidecar_dest_path(&job.dest_media, &sidecar);
        if let Err(e) = copy_file_skip_if_exists(&sidecar, &dest, ctx) {
            if is_destination_failure_display(&e) {
                ctx.warnings.push(e);
                return false;
            }
            ctx.warnings.push(format!(
                "Sidecar {}: {}",
                sidecar.display(),
                e
            ));
        }
    }

    for thumb_src in thumb_dir_candidates(src_parent, src_stem) {
        let thumb_dest = dest_parent
            .join(THUMB_DIR_NAME)
            .join(&final_stem);
        let thumb_root = dest_parent.join(THUMB_DIR_NAME);
        if let Err(e) = copy_dir_all(&thumb_src, &thumb_dest, ctx) {
            let msg = e.to_string();
            if is_destination_failure_display(&msg) {
                ctx.warnings.push(msg);
                return false;
            }
            ctx.warnings.push(format!("Thumbs {}: {}", thumb_src.display(), msg));
        } else {
            hide_thumb_root_if_new(&thumb_root);
        }
    }

    match copy_file_skip_if_exists(&job.src_media, &job.dest_media, ctx) {
        Ok(CopyOutcome::Copied) | Ok(CopyOutcome::Skipped) => {}
        Err(e) => {
            if export_copy::is_export_cancelled_err(&e) {
                return false;
            }
            if is_destination_failure_display(&e) {
                ctx.warnings.push(e.clone());
                return false;
            }
            ctx.warnings
                .push(format!("Media {}: {}", job.src_media.display(), e));
            return false;
        }
    }

    true
}
