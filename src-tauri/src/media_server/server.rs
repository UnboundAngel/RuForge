use std::io::SeekFrom;

use axum::body::{Body, Bytes};
use axum::extract::State;
use axum::http::{header::*, HeaderMap, HeaderValue, Method, Response, StatusCode, Uri};
use axum::Router;
use http_range::HttpRange;
use rand::RngCore;
use tauri::{AppHandle, Manager};
use tokio::io::{AsyncReadExt, AsyncSeekExt};

use super::MediaServerInfo;
use crate::asset_protocol::{app_origin, resolve_in_scope, safe_mime, ScopedFile};

const CHUNK: u64 = 256 * 1024;

#[derive(Clone)]
struct Shared {
    app: AppHandle,
    token: String,
    origin: String,
    host: String,
}

pub fn spawn(app: &AppHandle) -> Result<MediaServerInfo, Box<dyn std::error::Error>> {
    let std_listener = std::net::TcpListener::bind(("127.0.0.1", 0))?;
    std_listener.set_nonblocking(true)?;
    let port = std_listener.local_addr()?.port();
    let mut raw = [0u8; 24];
    rand::rngs::OsRng.fill_bytes(&mut raw);
    let token: String = raw.iter().map(|b| format!("{b:02x}")).collect();

    let shared = Shared {
        app: app.clone(),
        token: token.clone(),
        origin: app_origin(app),
        host: format!("127.0.0.1:{port}"),
    };
    let router = Router::new().fallback(handle).with_state(shared);
    tauri::async_runtime::spawn(async move {
        let listener = match tokio::net::TcpListener::from_std(std_listener) {
            Ok(l) => l,
            Err(e) => return log::warn!("[media-server] {e}"),
        };
        if let Err(e) = axum::serve(listener, router).await {
            log::warn!("[media-server] stopped: {e}");
        }
    });
    Ok(MediaServerInfo { port, token })
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    a.len() == b.len() && a.bytes().zip(b.bytes()).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn reply(shared: &Shared, code: StatusCode) -> axum::http::response::Builder {
    Response::builder()
        .status(code)
        .header(ACCESS_CONTROL_ALLOW_ORIGIN, shared.origin.as_str())
        .header(VARY, "Origin")
        .header(X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(CONTENT_SECURITY_POLICY, "default-src 'none'; sandbox")
        .header(CACHE_CONTROL, "no-store")
}

fn bare(shared: &Shared, code: StatusCode) -> Response<Body> {
    reply(shared, code).body(Body::empty()).unwrap()
}

/// Only the exact `127.0.0.1:<port>` host (a rebinding page arrives under its own name) and, when
/// the request names one, only the app's own origin. Media elements send no `Origin`; the token
/// covers them.
fn trusted_caller(shared: &Shared, headers: &HeaderMap) -> bool {
    let host_ok = headers.get(HOST).and_then(|h| h.to_str().ok()) == Some(shared.host.as_str());
    let origin_ok = headers.get(ORIGIN).map_or(true, |o| o.to_str().ok() == Some(shared.origin.as_str()));
    host_ok && origin_ok
}

/// The decoded file from `/<token>/<percent-encoded path>`, or the status to refuse with.
fn requested_file(shared: &Shared, uri: &Uri) -> Result<ScopedFile, StatusCode> {
    let rest = uri.path().strip_prefix('/').unwrap_or_default();
    let (token, encoded) = rest.split_once('/').ok_or(StatusCode::FORBIDDEN)?;
    if !constant_time_eq(token, &shared.token) {
        return Err(StatusCode::FORBIDDEN);
    }
    let path = percent_encoding::percent_decode(encoded.as_bytes()).decode_utf8_lossy().to_string();
    resolve_in_scope(path, &shared.app.asset_protocol_scope())
}

async fn handle(State(shared): State<Shared>, method: Method, headers: HeaderMap, uri: Uri) -> Response<Body> {
    if !trusted_caller(&shared, &headers) {
        log::warn!("[media-server] refused a request from outside the app");
        return bare(&shared, StatusCode::FORBIDDEN);
    }
    let file = match requested_file(&shared, &uri) {
        Ok(f) => f,
        Err(code) => return bare(&shared, code),
    };
    match method {
        Method::OPTIONS => reply(&shared, StatusCode::NO_CONTENT)
            .header(ACCESS_CONTROL_ALLOW_METHODS, "GET, HEAD, OPTIONS")
            .header(ACCESS_CONTROL_ALLOW_HEADERS, "range")
            .header(ACCESS_CONTROL_MAX_AGE, "600")
            .body(Body::empty())
            .unwrap(),
        Method::GET | Method::HEAD => serve(&shared, &file, &headers, method == Method::HEAD)
            .await
            .unwrap_or_else(|e| {
                log::warn!("[media-server] {e}");
                bare(&shared, StatusCode::INTERNAL_SERVER_ERROR)
            }),
        _ => bare(&shared, StatusCode::METHOD_NOT_ALLOWED),
    }
}

async fn serve(shared: &Shared, scoped: &ScopedFile, headers: &HeaderMap, head_only: bool) -> Result<Response<Body>, Box<dyn std::error::Error>> {
    let mut file = match tokio::fs::File::open(&scoped.canonical).await {
        Ok(f) => f,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(bare(shared, StatusCode::NOT_FOUND)),
        Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => return Ok(bare(shared, StatusCode::FORBIDDEN)),
        Err(e) => return Err(e.into()),
    };
    let meta = file.metadata().await?;
    if !meta.is_file() {
        return Ok(bare(shared, StatusCode::NOT_FOUND));
    }
    let len = meta.len();
    let mut magic = Vec::with_capacity(len.min(8192) as usize);
    (&mut file).take(8192).read_to_end(&mut magic).await?;
    let mime = safe_mime(&magic, &scoped.requested);

    let range = headers.get(RANGE).and_then(|r| r.to_str().ok());
    let (code, start, end) = match range {
        None => (StatusCode::OK, 0, len.saturating_sub(1)),
        Some(r) => {
            let first = HttpRange::parse(r, len).ok().and_then(|v| v.into_iter().next());
            match first {
                Some(f) if f.length > 0 && f.start < len => (StatusCode::PARTIAL_CONTENT, f.start, f.start + f.length - 1),
                _ => {
                    return Ok(reply(shared, StatusCode::RANGE_NOT_SATISFIABLE)
                        .header(CONTENT_RANGE, format!("bytes */{len}"))
                        .body(Body::empty())?)
                }
            }
        }
    };
    let nbytes = if len == 0 { 0 } else { end + 1 - start };

    let mut resp = reply(shared, code)
        .header(CONTENT_TYPE, HeaderValue::from_str(&mime)?)
        .header(ACCEPT_RANGES, "bytes")
        .header(ACCESS_CONTROL_EXPOSE_HEADERS, "content-range, accept-ranges, content-length")
        .header(CONTENT_LENGTH, nbytes);
    if code == StatusCode::PARTIAL_CONTENT {
        resp = resp.header(CONTENT_RANGE, format!("bytes {start}-{end}/{len}"));
    }
    if head_only || nbytes == 0 {
        return Ok(resp.body(Body::empty())?);
    }
    file.seek(SeekFrom::Start(start)).await?;
    Ok(resp.body(file_body(file, nbytes))?)
}

/// Streamed in slices so a seek into a multi-GB video never buffers the span it asked for.
fn file_body(file: tokio::fs::File, nbytes: u64) -> Body {
    let stream = futures_util::stream::unfold((file, nbytes), |(mut file, left)| async move {
        if left == 0 {
            return None;
        }
        let mut buf = vec![0u8; CHUNK.min(left) as usize];
        match file.read(&mut buf).await {
            Ok(0) => None,
            Ok(n) => {
                buf.truncate(n);
                Some((Ok::<_, std::io::Error>(Bytes::from(buf)), (file, left - n as u64)))
            }
            Err(e) => Some((Err(e), (file, 0))),
        }
    });
    Body::from_stream(stream)
}
