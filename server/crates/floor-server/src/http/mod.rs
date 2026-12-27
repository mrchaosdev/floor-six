//! The addresses.

mod page;
mod projects;
pub mod reply;
mod terminals;

use crate::{
    events::Events,
    guard::{self, Guard},
};
use axum::{
    Json, Router,
    body::Body,
    extract::{DefaultBodyLimit, Query, Request, State},
    http::{HeaderValue, header},
    middleware::{self, Next},
    response::Response,
    routing::{any, delete, get, post},
};
use floor_core::wire::{ApiError, ErrorCode, EventBody, Health, Job, KeyState, Sandbox};
use floor_repo::{open::Projects, root::Root, write::Bin};
use floor_tools::pty::Terminals;
use reply::Failure;
use serde::Deserialize;
use std::{
    path::Path,
    sync::{Arc, Mutex},
};
use tokio::sync::watch;

const LARGEST_BODY: usize = 16 * 1024 * 1024;

/// Everything the addresses need.
pub struct App {
    pub guard: Guard,
    /// The folder with the built page. Without one there is only the api.
    pub page: Option<Root>,
    pub events: Arc<Events>,
    pub projects: Projects,
    pub terminals: Terminals,
    pub bin: Box<dyn Bin>,
    /// Whoever changes files or the index of git waits here for their turn.
    pub turn: Mutex<()>,
    /// Ends every open line, or the server would wait for them forever.
    pub stop: watch::Sender<bool>,
}

impl App {
    /// `data` is where it remembers which projects were open.
    pub fn new(
        guard: Guard,
        run: String,
        page: Option<Root>,
        data: &Path,
        bin: Box<dyn Bin>,
    ) -> Self {
        let events = Arc::new(Events::new(run));
        let told = events.clone();
        Self {
            guard,
            page,
            projects: Projects::new(data),
            terminals: Terminals::new(move |id| {
                told.say(EventBody::TerminalClosed { id: id.into() });
            }),
            events,
            bin,
            turn: Mutex::new(()),
            stop: watch::channel(false).0,
        }
    }
}

pub fn router(app: Arc<App>) -> Router {
    let project = Router::new()
        .route("/tree", get(projects::tree))
        .route("/find", get(projects::find))
        .route("/file", get(projects::read).put(projects::save))
        .route("/entries", post(projects::make))
        .route("/entries/move", post(projects::shift))
        .route("/entries/trash", post(projects::trash))
        .route("/search", get(projects::search))
        .route("/git/{what}", post(projects::git));
    let dev = Router::new()
        .route("/health", get(health))
        .route("/events", get(events))
        .route("/projects", get(projects::list).post(projects::open))
        .nest("/projects/{id}", project)
        .route("/terminals", get(terminals::list).post(terminals::open))
        .route("/terminals/{id}", delete(terminals::close))
        .route("/terminals/{id}/socket", get(terminals::socket))
        // Nobody works here yet.
        .route("/jobs", get(async || Json(Vec::<Job>::new())).post(later))
        .route("/jobs/{*rest}", any(later))
        .route("/asks/{*rest}", any(later))
        .route("/keys", get(async || Json(Vec::<KeyState>::new())))
        .route("/keys/{*rest}", any(later));
    Router::new()
        .nest("/api/dev", dev)
        .fallback(page::page)
        .method_not_allowed_fallback(async || {
            Failure(ApiError::new(
                ErrorCode::NotFound,
                "That cannot be done at this address.",
            ))
        })
        .layer(DefaultBodyLimit::max(LARGEST_BODY))
        .layer(middleware::from_fn_with_state(app.clone(), guard::stand))
        .layer(middleware::from_fn(careful))
        .with_state(app)
}

/// No other page may show this one in a frame, and no address of it goes anywhere else.
async fn careful(request: Request, next: Next) -> Response {
    let mut answer = next.run(request).await;
    let headers = answer.headers_mut();
    for (name, value) in [
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        (header::REFERRER_POLICY, "no-referrer"),
        (header::X_FRAME_OPTIONS, "SAMEORIGIN"),
    ] {
        headers.insert(name, HeaderValue::from_static(value));
    }
    headers
        .entry(header::CACHE_CONTROL)
        .or_insert(HeaderValue::from_static("no-store"));
    answer
}

async fn later() -> Failure {
    Failure(ApiError::new(
        ErrorCode::NotNow,
        "This server cannot do jobs yet.",
    ))
}

async fn health() -> Json<Health> {
    Json(Health {
        version: env!("CARGO_PKG_VERSION").into(),
        os: std::env::consts::OS.into(),
        sandbox: Sandbox {
            available: false,
            how: "Not built yet: agents are only kept in their folder by the checks of the server."
                .into(),
        },
    })
}

#[derive(Deserialize)]
struct After {
    #[serde(default)]
    after: u64,
}

async fn events(
    State(app): State<Arc<App>>,
    after: Result<Query<After>, axum::extract::rejection::QueryRejection>,
) -> Result<Response, Failure> {
    let Query(After { after }) = after.map_err(|error| {
        ApiError::new(ErrorCode::BadRequest, "`after` is a number.").with(error)
    })?;
    let mut answer = Response::new(Body::from_stream(
        app.events.listen(after, app.stop.subscribe()),
    ));
    answer.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("text/event-stream"),
    );
    Ok(answer)
}

#[cfg(test)]
mod tests;
