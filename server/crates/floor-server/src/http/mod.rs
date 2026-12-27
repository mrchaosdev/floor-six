//! The addresses.

mod page;
mod projects;
pub mod reply;
mod terminals;

use crate::{
    events::{Events, now},
    guard::{self, Guard},
    log::Log,
    watches::Watches,
};
use axum::{
    Json, Router,
    body::Body,
    extract::{DefaultBodyLimit, Request, State},
    http::{HeaderValue, StatusCode, header},
    middleware::{self, Next},
    response::Response,
    routing::{any, delete, get, post},
};
use floor_core::{
    store::Store,
    wire::{ApiError, ErrorCode, EventBody, Health, Job, JobState, KeyState, Sandbox},
};
use floor_repo::{open::Projects, root::Root, worktree::Floors, write::Bin};
use floor_tools::pty::Terminals;
use reply::{Answer, Asked, Failure, work};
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
    pub log: Arc<Log>,
    pub watches: Watches,
    /// Nothing when the file cannot be used. Files, git and terminals go on without it.
    pub store: Option<Store>,
    pub floors: Floors,
    /// Whoever changes files waits here for their turn.
    pub files: Mutex<()>,
    /// Whoever changes the index of git waits here. Apart from the files: a hook may run all tests before a commit, and saving must go on.
    pub index: Mutex<()>,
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
        log: Arc<Log>,
    ) -> Self {
        let store = Store::open(data).map_err(|error| log.error("jobs", error));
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
            log,
            watches: Watches::default(),
            store: store.ok(),
            floors: Floors::new(data),
            files: Mutex::new(()),
            index: Mutex::new(()),
            stop: watch::channel(false).0,
        }
    }

    /// After a start: puts to rest what a run before this one was in the middle of, and removes the folders of agents that nobody needs any more.
    pub fn clean_up(&self) {
        // Without the list, or with another server at work on it, nobody here knows which ones are needed.
        let Some(store) = self.store.as_ref().filter(|store| store.is_mine()) else {
            return;
        };
        if let Err(error) = store.wake(now()) {
            self.log.error("jobs", error);
        }
        let jobs = match store.jobs() {
            Ok(jobs) => jobs,
            Err(error) => return self.log.error("jobs", error),
        };
        // Work that was not accepted stays, also of a job that failed or was stopped.
        let failed = self.floors.sweep(|floor| {
            jobs.iter()
                .any(|job| job.id == floor.job && job.state != JobState::Accepted)
        });
        for (floor, error) in failed {
            self.log.error(&format!("floor {}", floor.key), error);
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
        .route("/jobs", get(jobs).post(later))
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
        .layer(middleware::from_fn_with_state(app.clone(), careful))
        .with_state(app)
}

/// No other page may show this one in a frame, and no address of it goes anywhere else.
async fn careful(State(app): State<Arc<App>>, request: Request, next: Next) -> Response {
    // Without what is behind the `?`: that may be anything.
    let asked = format!("{} {}", request.method(), request.uri().path());
    let mut answer = next.run(request).await;
    if answer.status() == StatusCode::INTERNAL_SERVER_ERROR
        && let Some(error) = answer.extensions_mut().remove::<ApiError>()
    {
        // Not on this thread: a slow disk would hold up every page.
        let log = app.log.clone();
        tokio::task::spawn_blocking(move || log.error(&asked, error));
    }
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

async fn jobs(State(app): State<Arc<App>>) -> Answer<Vec<Job>> {
    let jobs = work(move || app.store.as_ref().map_or(Ok(Vec::new()), Store::jobs));
    Ok(Json(jobs.await?))
}

#[derive(Deserialize)]
struct After {
    #[serde(default)]
    after: u64,
}

async fn events(
    State(app): State<Arc<App>>,
    Asked(After { after }): Asked<After>,
) -> Result<Response, Failure> {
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
