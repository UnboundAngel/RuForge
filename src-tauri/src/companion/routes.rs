use std::time::Duration;

use axum::body::Body;
use axum::extract::{Path as AxumPath, Query, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::oneshot;
use tower::ServiceExt;
use tower_http::services::ServeFile;

use crate::companion::art;
use crate::companion::auth::{self, SESSION_COOKIE};
use crate::companion::{now_unix, CompanionStateHandle, ProgressSnapshot};
use crate::library::{resolver, LibraryState};

const MEDIA_URL_TTL_SECS: i64 = 300;
/// `last_seen` hits disk at most this often so normal browsing does not rewrite the file.
const LAST_SEEN_SAVE_SECS: i64 = 3600;
const STREAM_URL_TTL_SECS: i64 = 6 * 3600;
/// A revoked phone can replay what it already holds for at most this long.
const SIGNED_MEDIA_MAX_AGE_SECS: i64 = 3600;

pub fn build_router(state: CompanionStateHandle) -> Router {
    Router::new()
        .route("/", get(crate::companion::spa::index))
        .route("/paired", get(crate::companion::spa::index))
        .route("/assets/*path", get(crate::companion::spa::asset))
        .route("/manifest.webmanifest", get(crate::companion::spa::manifest))
        .route("/sw.js", get(crate::companion::spa::service_worker))
        .route("/art-cache.js", get(crate::companion::spa::art_cache_script))
        .route("/apple-touch-icon.png", get(crate::companion::spa::apple_touch_icon))
        .route("/icon-192.png", get(crate::companion::spa::icon_192))
        .route("/icon-512.png", get(crate::companion::spa::icon_512))
        .route("/healthz", get(healthz))
        .route("/pair", post(pair))
        .route("/library", get(library))
        .route("/sidecar/:id", get(sidecar))
        .route("/stream-token/:id", post(stream_token))
        .route("/stream/:id", get(stream_media))
        .route("/thumb/:id", get(thumb_media))
        .route("/art/:id", get(art_media))
        .route("/sprite/:id/:idx", get(sprite_media))
        .route("/progress/:id", get(progress_get).post(progress_post))
        .layer(middleware::from_fn_with_state(state.clone(), same_origin_guard))
        .with_state(state)
}

fn error_response(status: StatusCode, code: &str) -> Response {
    (status, Json(json!({ "error": code }))).into_response()
}

/// Companion never holds its own copy of the library; every request that needs
/// media data resolves it fresh from `library::resolver` against the app handle
/// captured at `CompanionState::start()`.
async fn require_app_handle(state: &CompanionStateHandle) -> Result<AppHandle, Response> {
    state
        .app_handle
        .read()
        .await
        .clone()
        .ok_or_else(|| error_response(StatusCode::SERVICE_UNAVAILABLE, "companion_not_ready"))
}

async fn same_origin_guard(
    State(state): State<CompanionStateHandle>,
    req: Request,
    next: Next,
) -> Response {
    let host = req
        .headers()
        .get(header::HOST)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let port = *state.bind_port.read().await;
    let tailnet_host = state.tailnet_host.read().await.clone();
    if !auth::host_allowed(host, port, tailnet_host.as_deref()) {
        return error_response(StatusCode::FORBIDDEN, "host_not_allowed");
    }
    if let Some(origin) = req
        .headers()
        .get(header::ORIGIN)
        .and_then(|v| v.to_str().ok())
    {
        let origin_host = origin.split_once("://").map(|x| x.1).unwrap_or("");
        if !origin_host.eq_ignore_ascii_case(host) {
            return error_response(StatusCode::FORBIDDEN, "origin_mismatch");
        }
    }
    next.run(req).await
}

async fn session_id_live(state: &CompanionStateHandle, sid: &str) -> bool {
    let now = now_unix();
    state
        .sessions
        .read()
        .await
        .values()
        .any(|s| s.id == sid && !auth::session_expired(s.created_at, s.last_seen, now))
}

async fn require_session(state: &CompanionStateHandle, headers: &HeaderMap) -> Result<String, Response> {
    let cookie_header = headers
        .get(header::COOKIE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let token = auth::parse_cookie(cookie_header, SESSION_COOKIE)
        .ok_or_else(|| error_response(StatusCode::UNAUTHORIZED, "no_session"))?;
    let now = now_unix();
    let mut sessions = state.sessions.write().await;
    let before = sessions.len();
    sessions.retain(|_, s| !auth::session_expired(s.created_at, s.last_seen, now));
    let pruned = sessions.len() != before;
    let (result, save) = match sessions.get_mut(&auth::hash_token(&token)) {
        Some(session) => {
            let stale = now - session.last_seen > LAST_SEEN_SAVE_SECS;
            session.last_seen = now;
            (Ok(session.id.clone()), stale || pruned)
        }
        None => (
            Err(error_response(StatusCode::UNAUTHORIZED, "invalid_session")),
            pruned,
        ),
    };
    drop(sessions);
    if save {
        state.persist().await;
    }
    result
}

async fn healthz() -> Response {
    Json(json!({ "ok": true, "version": env!("CARGO_PKG_VERSION") })).into_response()
}

#[derive(Deserialize)]
struct PairRequest {
    code: String,
}

async fn pair(
    State(state): State<CompanionStateHandle>,
    headers: HeaderMap,
    Json(body): Json<PairRequest>,
) -> Response {
    let code = auth::normalize_pairing_code(&body.code);
    let mut pairing = state.pairing.write().await;
    let valid = matches!(
        pairing.as_ref(),
        Some(p) if !p.used
            && p.failures < crate::companion::PAIRING_MAX_FAILURES
            && p.expires_at >= now_unix()
            && auth::constant_time_eq(p.code.as_bytes(), code.as_bytes())
    );
    if !valid {
        if let Some(p) = pairing.as_mut() {
            p.failures = p.failures.saturating_add(1);
        }
        return error_response(StatusCode::UNAUTHORIZED, "invalid_pairing_code");
    }
    if let Some(p) = pairing.as_mut() {
        p.used = true;
    }
    drop(pairing);

    let ua = headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let label = auth::device_label_from_user_agent(ua);

    let token = auth::random_token(32);
    let sid = uuid::Uuid::new_v4().to_string();
    let now = now_unix();
    state.sessions.write().await.insert(
        auth::hash_token(&token),
        crate::companion::Session {
            id: sid,
            created_at: now,
            last_seen: now,
            label: label.clone(),
        },
    );
    state.persist().await;

    let over_tailnet = {
        let host = headers
            .get(header::HOST)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_ascii_lowercase();
        state
            .tailnet_host
            .read()
            .await
            .as_deref()
            .is_some_and(|ts| host == ts || host == format!("{ts}:443"))
    };
    let secure = if over_tailnet { "; Secure" } else { "" };
    let cookie = format!(
        "{SESSION_COOKIE}={token}; HttpOnly; SameSite=Strict; Path=/; Max-Age={}{secure}",
        auth::SESSION_MAX_AGE_SECS
    );
    let mut res = Json(json!({ "ok": true, "deviceLabel": label })).into_response();
    if let Ok(cookie_val) = HeaderValue::from_str(&cookie) {
        res.headers_mut().insert(header::SET_COOKIE, cookie_val);
    }
    res
}

async fn library(State(state): State<CompanionStateHandle>, headers: HeaderMap) -> Response {
    if let Err(e) = require_session(&state, &headers).await {
        return e;
    }
    let app = match require_app_handle(&state).await {
        Ok(a) => a,
        Err(e) => return e,
    };
    let lib = app.state::<LibraryState>();
    let (version, ready, refreshing, items) = resolver::snapshot(&lib).await;

    // The phone keeps its own copy of the catalog, so a warm revalidate only needs the tag.
    let etag = format!("\"{version}-{}{}\"", u8::from(ready), u8::from(refreshing));
    let etag_value = HeaderValue::from_str(&etag).ok();
    let client_tag = headers
        .get(header::IF_NONE_MATCH)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if client_tag.split(',').any(|t| t.trim() == etag) {
        let mut res = StatusCode::NOT_MODIFIED.into_response();
        res.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static("private, no-cache"));
        if let Some(v) = etag_value {
            res.headers_mut().insert(header::ETAG, v);
        }
        return res;
    }

    let payload: Vec<_> = items
        .into_iter()
        .map(|p| {
            json!({
                "id": p.id,
                "title": p.title,
                "mediaType": match p.media_type {
                    crate::library::types::MediaType::Audio => "audio",
                    crate::library::types::MediaType::Video => "video",
                },
                "durationSecs": p.duration_secs,
                "container": p.container,
                "videoCodec": p.video_codec,
                "audioCodec": p.audio_codec,
                "playable": p.playable,
                "hasThumb": p.has_thumb,
                "thumbV": p.thumb_v,
                "sizeBytes": p.size_bytes,
                "artist": p.artist,
                "album": p.album,
                "year": p.year,
                "trackNo": p.track_no,
                "addedAt": p.added_at,
            })
        })
        .collect();

    let mut res = Json(json!({
        "catalogVersion": version,
        "ready": ready,
        "refreshing": refreshing,
        "items": payload,
    }))
    .into_response();
    res.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("private, no-cache"),
    );
    if let Some(v) = etag_value {
        res.headers_mut().insert(header::ETAG, v);
    }
    res
}

async fn sidecar(
    State(state): State<CompanionStateHandle>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
) -> Response {
    if let Err(e) = require_session(&state, &headers).await {
        return e;
    }
    let app = match require_app_handle(&state).await {
        Ok(a) => a,
        Err(e) => return e,
    };
    let lib = app.state::<LibraryState>();
    let Some(source_path) = resolver::resolve_source_path_for_sidecar(&lib, &id).await else {
        return error_response(StatusCode::NOT_FOUND, "unknown_id");
    };

    let (sponsor_segments, sprite_count) = tokio::join!(
        crate::commands::sponsorblock::segments_for_companion_route(&source_path),
        resolver::sprite_sheet_count(&lib, &id),
    );

    Json(json!({
        "id": id,
        "chapters": [],
        "subtitles": [],
        "comments": null,
        "sponsorSegments": sponsor_segments,
        "scrubSpriteCount": sprite_count,
    }))
    .into_response()
}

#[derive(Deserialize)]
struct ProgressBody {
    #[serde(rename = "positionSecs")]
    position_secs: f64,
    #[serde(rename = "durationSecs")]
    duration_secs: f64,
    #[serde(rename = "playbackState")]
    playback_state: Option<String>,
}

fn parse_progress_secs(raw: f64) -> Option<f64> {
    if !raw.is_finite() || raw < 0.0 {
        return None;
    }
    Some(raw)
}

fn parse_playback_state(raw: &Option<String>) -> Result<Option<String>, Response> {
    match raw.as_deref() {
        None => Ok(None),
        Some("playing") | Some("paused") | Some("ended") => Ok(raw.clone()),
        Some(_) => Err(error_response(StatusCode::BAD_REQUEST, "invalid_playback_state")),
    }
}

async fn progress_post(
    State(state): State<CompanionStateHandle>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    Json(body): Json<ProgressBody>,
) -> Response {
    if let Err(e) = require_session(&state, &headers).await {
        return e;
    }
    let position_secs = match parse_progress_secs(body.position_secs) {
        Some(v) => v,
        None => return error_response(StatusCode::BAD_REQUEST, "invalid_position"),
    };
    let duration_secs = match parse_progress_secs(body.duration_secs) {
        Some(v) => v,
        None => return error_response(StatusCode::BAD_REQUEST, "invalid_duration"),
    };
    let playback_state = match parse_playback_state(&body.playback_state) {
        Ok(v) => v,
        Err(e) => return e,
    };

    let app = match require_app_handle(&state).await {
        Ok(a) => a,
        Err(e) => return e,
    };
    let lib = app.state::<LibraryState>();
    if !resolver::is_known_id(&lib, &id).await {
        return error_response(StatusCode::NOT_FOUND, "unknown_id");
    }
    let Some(path) = resolver::resolve_progress_path(&lib, &id).await else {
        return error_response(StatusCode::NOT_FOUND, "file_missing");
    };

    let snapshot = ProgressSnapshot {
        position_secs,
        duration_secs,
        playback_state: playback_state.clone(),
    };
    state.progress_cache.write().await.insert(id.clone(), snapshot);

    let _ = app.emit(
        "companion-playback-progress",
        json!({
            "videoPath": path.to_string_lossy(),
            "positionSecs": position_secs,
            "durationSecs": duration_secs,
            "playbackState": playback_state,
        }),
    );

    Json(json!({ "ok": true, "id": id })).into_response()
}

async fn progress_get(
    State(state): State<CompanionStateHandle>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
) -> Response {
    if let Err(e) = require_session(&state, &headers).await {
        return e;
    }

    if let Some(cached) = state.progress_cache.read().await.get(&id).cloned() {
        return progress_json(&id, cached.position_secs, cached.duration_secs);
    }

    let app = match require_app_handle(&state).await {
        Ok(a) => a,
        Err(e) => return e,
    };
    let lib = app.state::<LibraryState>();
    if !resolver::is_known_id(&lib, &id).await {
        return error_response(StatusCode::NOT_FOUND, "unknown_id");
    }
    let Some(path) = resolver::resolve_progress_path(&lib, &id).await else {
        return error_response(StatusCode::NOT_FOUND, "file_missing");
    };

    let request_id = uuid::Uuid::new_v4().to_string();
    let (tx, rx) = oneshot::channel::<(f64, f64)>();
    state
        .progress_read_pending
        .write()
        .await
        .insert(request_id.clone(), tx);
    let _ = app.emit(
        "companion-progress-query",
        json!({
            "requestId": request_id,
            "videoPath": path.to_string_lossy(),
        }),
    );

    let (position_secs, duration_secs) = match tokio::time::timeout(Duration::from_millis(500), rx).await
    {
        Ok(Ok(pair)) => pair,
        _ => {
            state.progress_read_pending.write().await.remove(&request_id);
            (0.0, 0.0)
        }
    };

    state.progress_cache.write().await.insert(
        id.clone(),
        ProgressSnapshot {
            position_secs,
            duration_secs,
            playback_state: None,
        },
    );

    progress_json(&id, position_secs, duration_secs)
}

fn progress_json(id: &str, position_secs: f64, duration_secs: f64) -> Response {
    Json(json!({
        "id": id,
        "positionSecs": position_secs,
        "durationSecs": duration_secs,
    }))
    .into_response()
}

#[derive(Deserialize)]
struct StreamTokenQuery {
    kind: Option<String>,
    idx: Option<usize>,
}

async fn stream_token(
    State(state): State<CompanionStateHandle>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    Query(q): Query<StreamTokenQuery>,
) -> Response {
    let sid = match require_session(&state, &headers).await {
        Ok(s) => s,
        Err(e) => return e,
    };

    let app = match require_app_handle(&state).await {
        Ok(a) => a,
        Err(e) => return e,
    };
    let lib = app.state::<LibraryState>();

    // Sprite: sign kind="sprite" with combined "{id}/{idx}" to cover both
    // the media id and sheet index in the HMAC.
    if q.kind.as_deref() == Some("sprite") {
        let idx = q.idx.unwrap_or(0);
        if resolver::resolve_sprite_sheet_path(&lib, &id, idx).await.is_none() {
            return error_response(StatusCode::NOT_FOUND, "no_sprite");
        }
        let exp = now_unix() + MEDIA_URL_TTL_SECS;
        let secret = *state.session_secret.read().await;
        let combined = format!("{id}/{idx}");
        let sig = auth::sign_media(&secret, "sprite", &combined, &sid, exp);
        let url = format!("/sprite/{id}/{idx}?sid={sid}&exp={exp}&sig={sig}");
        return Json(json!({ "url": url, "expSecs": exp })).into_response();
    }

    let kind = match q.kind.as_deref() {
        Some("thumb") => "thumb",
        _ => "stream",
    };

    if !resolver::is_known_id(&lib, &id).await {
        return error_response(StatusCode::NOT_FOUND, "unknown_id");
    }
    if kind == "stream" && !resolver::is_playable(&lib, &id).await {
        return error_response(StatusCode::FORBIDDEN, "not_playable");
    }
    if kind == "thumb" && !resolver::has_thumb(&lib, &id).await {
        return error_response(StatusCode::NOT_FOUND, "no_thumb");
    }

    // Safari keeps issuing Range requests against the same URL for the whole
    // playback, so a stream URL has to outlive the media. Revoking the session
    // still kills it (`session_id_live`).
    let ttl = if kind == "stream" { STREAM_URL_TTL_SECS } else { MEDIA_URL_TTL_SECS };
    let exp = now_unix() + ttl;
    let secret = *state.session_secret.read().await;
    let sig = auth::sign_media(&secret, kind, &id, &sid, exp);
    let url = format!("/{kind}/{id}?sid={sid}&exp={exp}&sig={sig}");
    Json(json!({ "url": url, "expSecs": exp })).into_response()
}

#[derive(Deserialize)]
struct SignedMediaQuery {
    sid: String,
    exp: i64,
    sig: String,
}

async fn stream_media(
    State(state): State<CompanionStateHandle>,
    Query(q): Query<SignedMediaQuery>,
    AxumPath(id): AxumPath<String>,
    req: Request,
) -> Response {
    serve_signed_media("stream", state, id, q, req).await
}

async fn thumb_media(
    State(state): State<CompanionStateHandle>,
    Query(q): Query<SignedMediaQuery>,
    AxumPath(id): AxumPath<String>,
    req: Request,
) -> Response {
    serve_signed_media("thumb", state, id, q, req).await
}

#[derive(Deserialize)]
struct ArtQuery {
    v: Option<u64>,
    w: Option<u32>,
}

/// Cover (256px by default, larger allow-listed sizes via `w`) for lists and the lock screen. The session cookie authorizes it (an `<img>` and the
/// service worker both send it), and the `v` in the URL lets the phone keep it forever.
async fn art_media(
    State(state): State<CompanionStateHandle>,
    Query(q): Query<ArtQuery>,
    AxumPath(id): AxumPath<String>,
    headers: HeaderMap,
) -> Response {
    if let Err(e) = require_session(&state, &headers).await {
        return e;
    }
    let app = match require_app_handle(&state).await {
        Ok(a) => a,
        Err(e) => return e,
    };
    let lib = app.state::<LibraryState>();
    let Some(path) = resolver::resolve_thumb_path(&lib, &id).await else {
        return error_response(StatusCode::NOT_FOUND, "no_thumb");
    };
    let version = q.v.unwrap_or(0);
    let edge = art::edge_for(q.w);
    let etag = format!("\"{version}-{edge}\"");
    if q.v.is_some()
        && headers
            .get(header::IF_NONE_MATCH)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|t| t.split(',').any(|t| t.trim() == etag))
    {
        return StatusCode::NOT_MODIFIED.into_response();
    }
    let Some(bytes) = art::variant(&app, &id, version, edge, path).await else {
        return error_response(StatusCode::NOT_FOUND, "no_thumb");
    };
    let cache = if q.v.is_some() { "private, max-age=31536000, immutable" } else { "private, no-cache" };
    let mut res = bytes.into_response();
    let h = res.headers_mut();
    h.insert(header::CONTENT_TYPE, HeaderValue::from_static("image/jpeg"));
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static(cache));
    if let Ok(v) = HeaderValue::from_str(&etag) {
        h.insert(header::ETAG, v);
    }
    res
}

async fn serve_signed_media(
    kind: &str,
    state: CompanionStateHandle,
    id: String,
    q: SignedMediaQuery,
    req: Request<Body>,
) -> Response {
    if q.exp < now_unix() {
        return error_response(StatusCode::GONE, "signed_url_expired");
    }

    let secret = *state.session_secret.read().await;
    if !auth::verify_media_sig(&secret, kind, &id, &q.sid, q.exp, &q.sig) {
        return error_response(StatusCode::FORBIDDEN, "bad_signature");
    }

    if !session_id_live(&state, &q.sid).await {
        return error_response(StatusCode::FORBIDDEN, "session_revoked");
    }

    let app = match require_app_handle(&state).await {
        Ok(a) => a,
        Err(e) => return e,
    };
    let lib = app.state::<LibraryState>();

    // `resolver` already canonicalizes and allowlist-checks the resolved path;
    // routes never touch a raw path directly.
    let resolved_path = if kind == "stream" {
        resolver::resolve_stream_path(&app, &lib, &id).await
    } else {
        resolver::resolve_thumb_path(&lib, &id).await
    };
    let Some(canonical) = resolved_path else {
        return error_response(StatusCode::NOT_FOUND, "file_missing");
    };

    let service = ServeFile::new(&canonical);
    match service.oneshot(req).await {
        Ok(res) => {
            let mut res = res.into_response();
            // The phone keeps what it already fetched for as long as the signed URL lives (capped), so replaying a
            // track or a cover over Tailscale skips the round trips. Private: no shared cache may hold it.
            let max_age = (q.exp - now_unix()).clamp(0, SIGNED_MEDIA_MAX_AGE_SECS);
            if let Ok(value) = HeaderValue::from_str(&format!("private, max-age={max_age}")) {
                res.headers_mut().insert(header::CACHE_CONTROL, value);
            }
            res
        }
        Err(_) => error_response(StatusCode::NOT_FOUND, "file_missing"),
    }
}

async fn sprite_media(
    State(state): State<CompanionStateHandle>,
    Query(q): Query<SignedMediaQuery>,
    AxumPath((id, idx)): AxumPath<(String, usize)>,
    req: Request,
) -> Response {
    if q.exp < now_unix() {
        return error_response(StatusCode::GONE, "signed_url_expired");
    }

    let secret = *state.session_secret.read().await;
    let combined = format!("{id}/{idx}");
    if !auth::verify_media_sig(&secret, "sprite", &combined, &q.sid, q.exp, &q.sig) {
        return error_response(StatusCode::FORBIDDEN, "bad_signature");
    }

    if !session_id_live(&state, &q.sid).await {
        return error_response(StatusCode::FORBIDDEN, "session_revoked");
    }

    let app = match require_app_handle(&state).await {
        Ok(a) => a,
        Err(e) => return e,
    };
    let lib = app.state::<LibraryState>();

    let Some(canonical) = resolver::resolve_sprite_sheet_path(&lib, &id, idx).await else {
        return error_response(StatusCode::NOT_FOUND, "file_missing");
    };

    let service = ServeFile::new(&canonical);
    match service.oneshot(req).await {
        Ok(res) => {
            let mut res = res.into_response();
            res.headers_mut().insert(
                header::CACHE_CONTROL,
                HeaderValue::from_static("private, max-age=300"),
            );
            res
        }
        Err(_) => error_response(StatusCode::NOT_FOUND, "file_missing"),
    }
}
