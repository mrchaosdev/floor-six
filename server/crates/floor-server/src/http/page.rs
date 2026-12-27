//! The web page itself, from the folder it was built into.

use super::{App, reply::Failure};
use axum::{
    body::Body,
    extract::State,
    http::{HeaderValue, Method, StatusCode, Uri, header},
    response::{IntoResponse, Redirect, Response},
};
use floor_core::wire::{ApiError, ErrorCode};
use floor_repo::root::Root;
use percent_encoding::percent_decode_str;
use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

fn kind(file: &Path) -> &'static str {
    let end = file.extension().unwrap_or_default().to_string_lossy();
    match end.to_lowercase().as_str() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" | "map" => "application/json",
        "webmanifest" => "application/manifest+json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "gif" => "image/gif",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        "wasm" => "application/wasm",
        "mp3" => "audio/mpeg",
        "ogg" => "audio/ogg",
        "wav" => "audio/wav",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        "txt" | "md" => "text/plain; charset=utf-8",
        "xml" => "application/xml",
        _ => "application/octet-stream",
    }
}

enum Found {
    File(PathBuf),
    /// A folder without the `/` at the end, where links inside the page would go wrong.
    Slash,
    Nothing,
}

fn look(root: &Root, path: &str) -> Found {
    let Ok(decoded) = percent_decode_str(path.trim_start_matches('/')).decode_utf8() else {
        return Found::Nothing;
    };
    let Ok(place) = root.real(&decoded) else {
        return Found::Nothing;
    };
    if !place.is_dir() {
        return Found::File(place);
    }
    let index = root.real(&format!("./{decoded}/index.html"));
    match index {
        Ok(index) if index.is_file() => {
            if path.ends_with('/') {
                Found::File(index)
            } else {
                Found::Slash
            }
        }
        _ => Found::Nothing,
    }
}

async fn send(status: StatusCode, file: &Path) -> Response {
    match tokio::fs::read(file).await {
        Ok(bytes) => (
            status,
            [
                (header::CONTENT_TYPE, HeaderValue::from_static(kind(file))),
                (header::CACHE_CONTROL, HeaderValue::from_static("no-cache")),
            ],
            Body::from(bytes),
        )
            .into_response(),
        Err(error) => Failure(error.into()).into_response(),
    }
}

/// Every address that is not one of the api.
pub async fn page(State(app): State<Arc<App>>, method: Method, uri: Uri) -> Response {
    let nothing =
        |message: &str| Failure(ApiError::new(ErrorCode::NotFound, message)).into_response();
    if uri.path().starts_with("/api/") {
        return nothing("There is nothing at this address.");
    }
    let Some(root) = &app.page else {
        return nothing("No page is served. Build it, or name its folder with --page.");
    };
    if method != Method::GET && method != Method::HEAD {
        return nothing("There is nothing at this address.");
    }
    match look(root, uri.path()) {
        Found::File(file) => send(StatusCode::OK, &file).await,
        Found::Slash => {
            // Never two slashes at the start: a browser would take the next word for another computer.
            let path = uri.path().trim_matches('/');
            let query = uri
                .query()
                .map_or(String::new(), |query| format!("?{query}"));
            Redirect::permanent(&format!("/{path}/{query}")).into_response()
        }
        Found::Nothing => match root.real("404.html") {
            Ok(file) => send(StatusCode::NOT_FOUND, &file).await,
            Err(_) => nothing("There is no such page."),
        },
    }
}
