//! Canonical in-memory library index. This is the single authority both the
//! desktop store projection and the companion server read from; neither one holds
//! its own copy of "what exists" beyond a request-scoped snapshot clone.

use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{Mutex, Notify, RwLock};

use crate::commands::gallery::{self, GalleryEntry};
use crate::commands::media::normalize_media_key;

use super::config::{self};
use super::scanner::{self, ProbeCache};
use super::types::{CompanionLibraryItem, LibraryConfig};
use super::{priority, sidecar_index, snapshot_cache};

/// Event name the desktop store subscribes to for push-driven refresh instead of
/// polling. Fired after every successful reindex whose version changed.
pub const LIBRARY_CHANGED_EVENT: &str = "library-changed";
const COMPANION_CATALOG_CACHE: &str = "companion-catalog.json";

#[derive(Debug, Serialize, Deserialize)]
struct CompanionCatalogCache {
    roots: Vec<String>,
    version: String,
    items: HashMap<String, CompanionLibraryItem>,
}

struct ReindexFlight {
    notify: Notify,
    desktop_done: AtomicBool,
    probe_done: AtomicBool,
    error: Mutex<Option<String>>,
}

impl ReindexFlight {
    fn new() -> Self {
        Self {
            notify: Notify::new(),
            desktop_done: AtomicBool::new(false),
            probe_done: AtomicBool::new(false),
            error: Mutex::new(None),
        }
    }
}

pub struct LibraryState {
    pub config: RwLock<LibraryConfig>,
    desktop_entries: RwLock<Vec<GalleryEntry>>,
    companion_items: RwLock<HashMap<String, CompanionLibraryItem>>,
    version: RwLock<String>,
    desktop_ready: RwLock<bool>,
    /// True once a real walk in this process has published; `desktop_ready` alone may
    /// only mean the disk snapshot cache was loaded.
    desktop_fresh: AtomicBool,
    cache_loaded: AtomicBool,
    /// Hash of the last published desktop entries (cache or walk). `version` is
    /// overwritten by the companion catalog, so the changed-check cannot use it.
    desktop_hash: RwLock<String>,
    priority_entries: std::sync::Mutex<Vec<GalleryEntry>>,
    priority_ready: AtomicBool,
    companion_ready: RwLock<bool>,
    probe_cache: RwLock<ProbeCache>,
    remux_cache_dir: RwLock<Option<PathBuf>>,
    /// Serializes the disk walk and desktop publish only.
    reindex_lock: Mutex<()>,
    /// Serializes Companion probe + companion publish + catalog persist.
    probe_lock: Mutex<()>,
    /// Bumped on each walk; stale probes skip publishing companion state.
    reindex_gen: AtomicU64,
    /// Coalesces concurrent snapshot waiters onto one in-flight reindex.
    reindex_flight: Mutex<Option<Arc<ReindexFlight>>>,
}

impl LibraryState {
    pub fn new(config: LibraryConfig) -> Self {
        Self {
            config: RwLock::new(config),
            desktop_entries: RwLock::new(Vec::new()),
            companion_items: RwLock::new(HashMap::new()),
            version: RwLock::new(String::from("empty")),
            desktop_ready: RwLock::new(false),
            desktop_fresh: AtomicBool::new(false),
            cache_loaded: AtomicBool::new(false),
            desktop_hash: RwLock::new(String::new()),
            priority_entries: std::sync::Mutex::new(Vec::new()),
            priority_ready: AtomicBool::new(false),
            companion_ready: RwLock::new(false),
            probe_cache: RwLock::new(HashMap::new()),
            remux_cache_dir: RwLock::new(None),
            reindex_lock: Mutex::new(()),
            probe_lock: Mutex::new(()),
            reindex_gen: AtomicU64::new(0),
            reindex_flight: Mutex::new(None),
        }
    }

    /// Setup-time load of the disk caches. Must run before anything can start a
    /// reindex, so locks are uncontended and `try_write` always succeeds.
    pub fn preload_caches(&self, cache_dir: &std::path::Path) {
        let started = std::time::Instant::now();
        let indexed = sidecar_index::load(cache_dir);
        let roots = match self.config.try_read() {
            Ok(cfg) => config::effective_roots(&cfg),
            Err(_) => return,
        };
        let loaded = snapshot_cache::load(cache_dir, &roots);
        let count = loaded.as_ref().map_or(0, |l| l.entries.len());
        if let Some(snap) = loaded {
            if let (Ok(mut entries), Ok(mut version), Ok(mut hash), Ok(mut ready)) = (
                self.desktop_entries.try_write(),
                self.version.try_write(),
                self.desktop_hash.try_write(),
                self.desktop_ready.try_write(),
            ) {
                *entries = snap.entries;
                *version = snap.version.clone();
                *hash = snap.version;
                *ready = true;
                self.cache_loaded.store(true, Ordering::SeqCst);
            }
        }
        crate::rf_log!(
            "library.scan",
            log::Level::Info,
            "library cache load {}ms: {} desktop entries ({}), {indexed} sidecar index entries",
            started.elapsed().as_millis(),
            count,
            if self.cache_loaded.load(Ordering::SeqCst) { "used" } else { "none" }
        );
    }

    pub fn cache_was_loaded(&self) -> bool {
        self.cache_loaded.load(Ordering::SeqCst)
    }

    pub async fn is_desktop_ready(&self) -> bool {
        *self.desktop_ready.read().await
    }

    /// (ready, entries) of the first-run priority set.
    pub fn priority_snapshot(&self) -> (bool, Vec<GalleryEntry>) {
        let entries = self.priority_entries.lock().unwrap_or_else(|e| e.into_inner()).clone();
        (self.priority_ready.load(Ordering::SeqCst), entries)
    }

    pub(crate) fn priority_keys(&self) -> HashSet<String> {
        self.priority_entries
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .iter()
            .filter_map(|e| match e {
                GalleryEntry::Media { file } => Some(normalize_media_key(&file.path)),
                GalleryEntry::Playlist { .. } => None,
            })
            .collect()
    }

    /// Returns false (and publishes nothing) when the full walk already landed.
    pub(crate) async fn publish_priority(
        &self,
        app: &AppHandle,
        entries: Vec<GalleryEntry>,
        front: bool,
    ) -> bool {
        if *self.desktop_ready.read().await {
            return false;
        }
        {
            let mut slot = self.priority_entries.lock().unwrap_or_else(|e| e.into_inner());
            let known: HashSet<String> = slot
                .iter()
                .filter_map(|e| match e {
                    GalleryEntry::Media { file } => Some(normalize_media_key(&file.path)),
                    GalleryEntry::Playlist { .. } => None,
                })
                .collect();
            let fresh: Vec<GalleryEntry> = entries
                .into_iter()
                .filter(|e| match e {
                    GalleryEntry::Media { file } => !known.contains(&normalize_media_key(&file.path)),
                    GalleryEntry::Playlist { .. } => false,
                })
                .collect();
            if front {
                slot.splice(0..0, fresh);
            } else {
                slot.extend(fresh);
            }
        }
        self.priority_ready.store(true, Ordering::SeqCst);
        priority::emit_ready(app);
        true
    }

    /// First-run only: nothing cached, so build a small early set while the walk runs.
    pub fn spawn_priority_phase(&self, app: &AppHandle) {
        if self.cache_was_loaded() {
            return;
        }
        tauri::async_runtime::spawn(priority::run_phase(app.clone()));
    }

    fn persist_desktop(&self, app: &AppHandle, roots: Vec<String>, version: String, entries: &[GalleryEntry]) {
        if let Ok(dir) = app.path().app_cache_dir() {
            snapshot_cache::save_detached(dir, roots, version, entries.to_vec());
        }
    }

    pub async fn set_remux_cache_dir(&self, dir: PathBuf) {
        *self.remux_cache_dir.write().await = Some(dir);
    }

    pub async fn effective_roots(&self) -> Vec<String> {
        config::effective_roots(&*self.config.read().await)
    }

    pub async fn is_root_allowed(&self, canonical: &std::path::Path) -> bool {
        let roots = self.effective_roots().await;
        if roots.iter().any(|r| {
            std::path::Path::new(r)
                .canonicalize()
                .map(|c| canonical.starts_with(c))
                .unwrap_or(false)
        }) {
            return true;
        }
        if let Some(cache) = self.remux_cache_dir.read().await.as_ref() {
            if canonical.starts_with(cache) {
                return true;
            }
        }
        false
    }

    pub async fn remux_cache_dir(&self) -> Option<PathBuf> {
        self.remux_cache_dir.read().await.clone()
    }

    pub async fn desktop_snapshot(&self) -> (String, bool, Vec<GalleryEntry>) {
        let entries = gallery::retain_existing_media_entries(self.desktop_entries.read().await.clone());
        (
            self.version.read().await.clone(),
            *self.desktop_ready.read().await,
            entries,
        )
    }

    /// Drop deleted media from the live index immediately so the next snapshot
    /// cannot resurrect a ghost row (trashed file, leftover metadata).
    pub async fn forget_media_paths(&self, app: &AppHandle, paths: &[String]) {
        if paths.is_empty() {
            return;
        }
        let keys: HashSet<String> = paths.iter().map(|p| normalize_media_key(p)).collect();

        {
            let mut entries = self.desktop_entries.write().await;
            *entries = gallery::remove_paths_from_gallery_entries(&entries, &keys);
            let version = scanner::desktop_version_hash(&entries);
            if *self.desktop_ready.read().await {
                let roots = self.effective_roots().await;
                self.persist_desktop(app, roots, version.clone(), &entries);
            }
            drop(entries);
            *self.desktop_hash.write().await = version.clone();
            *self.version.write().await = version;
        }

        {
            let mut items = self.companion_items.write().await;
            items.retain(|_, item| {
                !keys.contains(&normalize_media_key(&item.source_path.to_string_lossy()))
            });
        }

        if let Ok(cache_dir) = app.path().app_cache_dir() {
            if let Err(e) = self.save_companion_catalog_cache(cache_dir).await {
                crate::rf_log!(
                    "library.cache",
                    log::Level::Warn,
                    "failed to save companion catalog cache after delete: {e}"
                );
            }
        }

        let _ = app.emit(LIBRARY_CHANGED_EVENT, ());
    }

    pub async fn companion_item(&self, id: &str) -> Option<CompanionLibraryItem> {
        self.companion_items.read().await.get(id).cloned()
    }

    pub async fn companion_projections(
        &self,
    ) -> (
        String,
        bool,
        bool,
        Vec<super::types::CompanionItemProjection>,
    ) {
        let items = self.companion_items.read().await;
        let projections = items.values().map(|i| i.projection.clone()).collect();
        let companion_ready = *self.companion_ready.read().await;
        (
            self.version.read().await.clone(),
            companion_ready,
            companion_ready && !self.desktop_fresh.load(Ordering::SeqCst),
            projections,
        )
    }

    pub async fn load_companion_catalog_cache(&self, cache_dir: PathBuf) -> Result<bool, String> {
        let path = cache_dir.join(COMPANION_CATALOG_CACHE);
        let data = match std::fs::read(&path) {
            Ok(data) => data,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(false),
            Err(e) => return Err(e.to_string()),
        };
        let cache: CompanionCatalogCache =
            serde_json::from_slice(&data).map_err(|e| e.to_string())?;
        if cache.roots != self.effective_roots().await {
            return Ok(false);
        }
        if cache.items.is_empty() {
            return Ok(false);
        }

        *self.companion_items.write().await = cache.items;
        *self.version.write().await = cache.version;
        *self.companion_ready.write().await = true;
        Ok(true)
    }

    async fn save_companion_catalog_cache(&self, cache_dir: PathBuf) -> Result<(), String> {
        let path = cache_dir.join(COMPANION_CATALOG_CACHE);
        let cache = CompanionCatalogCache {
            roots: self.effective_roots().await,
            version: self.version.read().await.clone(),
            items: self.companion_items.read().await.clone(),
        };
        let data = serde_json::to_vec(&cache).map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
        std::fs::write(path, data).map_err(|e| e.to_string())
    }

    async fn publish_desktop(&self, app: &AppHandle, desktop_entries: Vec<GalleryEntry>) {
        let desktop_entries = gallery::retain_existing_media_entries(desktop_entries);
        let version = scanner::desktop_version_hash(&desktop_entries);
        let changed = *self.desktop_hash.read().await != version;
        let roots = self.effective_roots().await;
        self.persist_desktop(app, roots, version.clone(), &desktop_entries);
        *self.desktop_entries.write().await = desktop_entries;
        *self.desktop_hash.write().await = version.clone();
        *self.version.write().await = version;
        *self.desktop_ready.write().await = true;
        self.desktop_fresh.store(true, Ordering::SeqCst);
        // A snapshot fetched between a download finishing and this walk replaces the store
        // without the new file; the companion probe that also emits can be superseded or fail.
        if changed {
            let _ = app.emit(LIBRARY_CHANGED_EVENT, ());
        }
    }

    async fn publish_companion(
        &self,
        app: &AppHandle,
        desktop_len: usize,
        companion_items: HashMap<String, CompanionLibraryItem>,
    ) -> Result<(), String> {
        let version = {
            let mut ids: Vec<&String> = companion_items.keys().collect();
            ids.sort();
            let mut hasher = std::collections::hash_map::DefaultHasher::new();
            use std::hash::{Hash, Hasher};
            desktop_len.hash(&mut hasher);
            for id in ids {
                id.hash(&mut hasher);
                companion_items[id].mtime.hash(&mut hasher);
            }
            format!("{:016x}", hasher.finish())
        };
        let changed = *self.version.read().await != version;
        *self.companion_items.write().await = companion_items;
        *self.version.write().await = version;
        *self.companion_ready.write().await = true;

        if let Ok(cache_dir) = app.path().app_cache_dir() {
            if let Err(e) = self.save_companion_catalog_cache(cache_dir).await {
                crate::rf_log!(
                    "library.cache",
                    log::Level::Warn,
                    "failed to save companion catalog cache: {e}"
                );
            }
        }

        if changed {
            let _ = app.emit(LIBRARY_CHANGED_EVENT, ());
        }
        Ok(())
    }

    // notify_waiters() stores no permit, so the waiter must be registered before the
    // flag is read or a publish that lands in between is lost and the invoke never returns.
    async fn wait_flight_desktop(flight: &ReindexFlight) -> Result<(), String> {
        loop {
            let notified = flight.notify.notified();
            tokio::pin!(notified);
            notified.as_mut().enable();
            if flight.desktop_done.load(Ordering::SeqCst) {
                if let Some(e) = flight.error.lock().await.clone() {
                    return Err(e);
                }
                return Ok(());
            }
            if let Some(e) = flight.error.lock().await.clone() {
                return Err(e);
            }
            notified.await;
        }
    }

    async fn wait_flight_probe(flight: &ReindexFlight) -> Result<(), String> {
        loop {
            let notified = flight.notify.notified();
            tokio::pin!(notified);
            notified.as_mut().enable();
            if flight.probe_done.load(Ordering::SeqCst) {
                if let Some(e) = flight.error.lock().await.clone() {
                    return Err(e);
                }
                return Ok(());
            }
            if let Some(e) = flight.error.lock().await.clone() {
                return Err(e);
            }
            notified.await;
        }
    }

    fn spawn_reindex(app: &AppHandle, flight: Arc<ReindexFlight>) {
        let app2 = app.clone();
        tauri::async_runtime::spawn(async move {
            let Some(lib) = app2.try_state::<LibraryState>() else {
                *flight.error.lock().await = Some("library state unavailable".into());
                flight.desktop_done.store(true, Ordering::SeqCst);
                flight.probe_done.store(true, Ordering::SeqCst);
                flight.notify.notify_waiters();
                return;
            };

            let result = lib
                .reindex_inner(&app2, || {
                    flight.desktop_done.store(true, Ordering::SeqCst);
                    flight.notify.notify_waiters();
                })
                .await;

            if let Err(e) = result {
                *flight.error.lock().await = Some(e);
                flight.desktop_done.store(true, Ordering::SeqCst);
            }
            flight.probe_done.store(true, Ordering::SeqCst);
            flight.notify.notify_waiters();

            let mut slot = lib.reindex_flight.lock().await;
            if slot
                .as_ref()
                .map(|current| Arc::ptr_eq(current, &flight))
                .unwrap_or(false)
            {
                *slot = None;
            }
        });
    }

    async fn begin_or_join_reindex(&self, app: &AppHandle, force: bool) -> Option<Arc<ReindexFlight>> {
        let mut slot = self.reindex_flight.lock().await;
        if !force {
            if self.desktop_fresh.load(Ordering::SeqCst) {
                return None;
            }
            if let Some(existing) = slot.as_ref() {
                return Some(existing.clone());
            }
        }
        let flight = Arc::new(ReindexFlight::new());
        *slot = Some(flight.clone());
        Self::spawn_reindex(app, flight.clone());
        Some(flight)
    }

    /// Return published desktop entries when possible. Otherwise join or start a
    /// reindex and wait only until the desktop projection is published.
    pub async fn ensure_desktop_snapshot(
        &self,
        app: &AppHandle,
        force: bool,
    ) -> Result<(), String> {
        if !force && self.desktop_fresh.load(Ordering::SeqCst) {
            return Ok(());
        }
        if !force && *self.desktop_ready.read().await {
            // Cached snapshot is servable now; refresh from disk without making the caller wait.
            let _ = self.begin_or_join_reindex(app, false).await;
            return Ok(());
        }
        match self.begin_or_join_reindex(app, force).await {
            Some(flight) => Self::wait_flight_desktop(&flight).await,
            None => Ok(()),
        }
    }

    /// Waits until a real walk (not the disk cache) has published.
    pub async fn wait_desktop_fresh(&self, app: &AppHandle) -> Result<(), String> {
        match self.begin_or_join_reindex(app, false).await {
            Some(flight) => Self::wait_flight_desktop(&flight).await,
            None => Ok(()),
        }
    }

    /// Startup indexing for the companion: joins any running flight (or starts one
    /// if no real walk happened yet) and waits for the probe phase too.
    pub async fn ensure_indexed(&self, app: &AppHandle) -> Result<(), String> {
        let running = self.reindex_flight.lock().await.clone();
        let flight = match running {
            Some(f) => Some(f),
            None => self.begin_or_join_reindex(app, false).await,
        };
        match flight {
            Some(f) => {
                Self::wait_flight_desktop(&f).await?;
                Self::wait_flight_probe(&f).await
            }
            None => Ok(()),
        }
    }

    async fn reindex_inner<F>(&self, app: &AppHandle, on_desktop: F) -> Result<(), String>
    where
        F: FnOnce(),
    {
        let (desktop_entries, desktop_len, my_gen) = {
            let _guard = self.reindex_lock.lock().await;
            let my_gen = self.reindex_gen.fetch_add(1, Ordering::SeqCst) + 1;
            let roots = self.effective_roots().await;
            let walk_started = std::time::Instant::now();
            sidecar_index::begin_walk();
            let desktop_entries = scanner::walk_desktop_entries(&roots).await?;
            let (hits, misses) = sidecar_index::finish_walk(app.path().app_cache_dir().ok()).await;
            crate::rf_log!(
                "library.scan",
                log::Level::Info,
                "desktop walk {}ms: {} entries, sidecar index {hits} hits / {misses} misses",
                walk_started.elapsed().as_millis(),
                desktop_entries.len()
            );
            let desktop_len = desktop_entries.len();
            *self.companion_ready.write().await = false;
            let desktop_entries = gallery::retain_existing_media_entries(desktop_entries);
            self.publish_desktop(app, desktop_entries.clone()).await;
            crate::commands::loudness::queue::note_library_walk(app, &desktop_entries);
            on_desktop();
            (desktop_entries, desktop_len, my_gen)
        };

        let remux_dir = self.remux_cache_dir.read().await.clone();
        let _probe_guard = self.probe_lock.lock().await;
        if self.reindex_gen.load(Ordering::SeqCst) != my_gen {
            return Ok(());
        }

        let mut cache = self.probe_cache.write().await;
        let companion_items =
            scanner::probe_companion_items(app, &desktop_entries, remux_dir.as_deref(), &mut cache)
                .await?;
        drop(cache);

        if self.reindex_gen.load(Ordering::SeqCst) != my_gen {
            return Ok(());
        }

        self.publish_companion(app, desktop_len, companion_items)
            .await?;
        Ok(())
    }

    /// Walk every configured root, probe new/changed video files, and publish the
    /// result. Awaits the companion probe phase as well as the desktop walk.
    pub async fn reindex(&self, app: &AppHandle) -> Result<(), String> {
        let flight = self
            .begin_or_join_reindex(app, true)
            .await
            .expect("force reindex always starts a flight");
        Self::wait_flight_desktop(&flight).await?;
        Self::wait_flight_probe(&flight).await
    }

    pub async fn set_config(&self, app: &AppHandle, next: LibraryConfig) -> Result<(), String> {
        config::persist(app, &next)?;
        config::allow_in_asset_scope(app, &next);
        *self.config.write().await = next;
        self.reindex(app).await
    }
}
