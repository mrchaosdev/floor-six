//! The web page itself, from the folder it was built into or from the program.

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

/// The page in the program: names with `/` in between, and what is in the files.
const INSIDE: &[(&str, &[u8])] = include!(concat!(env!("OUT_DIR"), "/inside.rs"));

pub enum Page {
    Folder(Root),
    Inside,
}

impl Page {
    /// The one that the program brings along. Nothing when it was built without.
    pub fn inside() -> Option<Self> {
        (!INSIDE.is_empty()).then_some(Self::Inside)
    }
}

fn find(name: &str) -> Option<&'static (&'static str, &'static [u8])> {
    INSIDE.iter().find(|(one, _)| *one == name)
}

fn show(status: StatusCode, name: &str, bytes: impl Into<Body>) -> Response {
    (
        status,
        [
            (
                header::CONTENT_TYPE,
                HeaderValue::from_static(kind(Path::new(name))),
            ),
            (header::CACHE_CONTROL, HeaderValue::from_static("no-cache")),
        ],
        bytes.into(),
    )
        .into_response()
}

/// Straight out of the program: no path of the disk comes into it.
fn inside(uri: &Uri) -> Response {
    let path = uri.path().trim_start_matches('/');
    let decoded = percent_decode_str(path).decode_utf8().unwrap_or_default();
    if let Some((name, bytes)) = find(&decoded) {
        return show(StatusCode::OK, name, *bytes);
    }
    let folder = decoded.trim_end_matches('/');
    let index = if folder.is_empty() {
        "index.html".to_owned()
    } else {
        format!("{folder}/index.html")
    };
    match find(&index) {
        Some((name, bytes)) if folder.is_empty() || decoded.ends_with('/') => {
            show(StatusCode::OK, name, *bytes)
        }
        Some(_) => slash(uri),
        None => match find("404.html") {
            Some((name, bytes)) => show(StatusCode::NOT_FOUND, name, *bytes),
            None => nothing("There is no such page."),
        },
    }
}

fn nothing(message: &str) -> Response {
    Failure(ApiError::new(ErrorCode::NotFound, message)).into_response()
}

fn slash(uri: &Uri) -> Response {
    // Never two slashes at the start: a browser would take the next word for another computer.
    let path = uri.path().trim_matches('/');
    let query = uri
        .query()
        .map_or(String::new(), |query| format!("?{query}"));
    Redirect::permanent(&format!("/{path}/{query}")).into_response()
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
        Ok(bytes) => show(status, &file.to_string_lossy(), bytes),
        Err(error) => Failure(error.into()).into_response(),
    }
}

/// Every address that is not one of the api.
pub async fn page(State(app): State<Arc<App>>, method: Method, uri: Uri) -> Response {
    if uri.path().starts_with("/api/") {
        return nothing("There is nothing at this address.");
    }
    let Some(page) = &app.page else {
        return nothing("No page is served. Build it, or name its folder with --page.");
    };
    if method != Method::GET && method != Method::HEAD {
        return nothing("There is nothing at this address.");
    }
    let root = match page {
        Page::Folder(root) => root,
        Page::Inside => return inside(&uri),
    };
    match look(root, uri.path()) {
        Found::File(file) => send(StatusCode::OK, &file).await,
        Found::Slash => slash(&uri),
        Found::Nothing => match root.real("404.html") {
            Ok(file) => send(StatusCode::NOT_FOUND, &file).await,
            Err(_) => nothing("There is no such page."),
        },
    }
}
