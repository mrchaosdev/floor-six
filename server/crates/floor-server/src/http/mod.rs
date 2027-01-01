//! The addresses.

mod jobs;
mod makers;
mod page;
mod projects;
pub mod reply;
mod terminals;

use crate::{
    classic::{self, Office},
    events::{Events, now},
    guard::{self, Guard},
    log::Log,
    safe::{NoSafe, Safe},
    update,
    watches::Watches,
};
use axum::{
    Json, Router,
    body::Body,
    extract::{DefaultBodyLimit, Request, State},
    http::{HeaderValue, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{any, delete, get, post, put},
};
use floor_core::{
    store::{Store, Told},
    wire::{ApiError, ErrorCode, EventBody, Health, Home, JobState, Sandbox, Update},
};
use floor_model::{Maker, fake::Fake};
use floor_repo::{open::Projects, worktree::Floors, write::Bin};
use floor_team::{DRAFT, Models, Team};
use floor_tools::{lsp::Speakers, pty::Terminals, sandbox::Holder};
pub use makers::forget_keys;
pub use page::Page;
use reply::{Asked, Failure};
use serde::Deserialize;
use std::{
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{Arc, Mutex, PoisonError},
};
use tokio::{runtime::Handle, sync::watch};

const LARGEST_BODY: usize = 16 * 1024 * 1024;
/// Jobs whose events are told again after a start, and that can still be undone.
const RECENT: usize = 20;

fn models(fake: bool) -> Models {
    let [lead, coder, checker] = if fake {
        ["fake"; 3]
    } else {
        ["claude-opus-5-6", "claude-sonnet-5-6", "claude-sonnet-5-6"]
    };
    Models {
        lead: lead.into(),
        coder: coder.into(),
        checker: checker.into(),
    }
}

/// Everything the addresses need.
pub struct App {
    pub guard: Guard,
    /// Our own folder.
    pub data: PathBuf,
    /// Without one there is only the api.
    pub page: Option<Page>,
    pub events: Arc<Events>,
    pub projects: Arc<Projects>,
    pub terminals: Terminals,
    /// The language servers.
    pub code: Speakers,
    pub bin: Box<dyn Bin>,
    pub log: Arc<Log>,
    pub watches: Watches,
    /// Nothing when the file cannot be used. Files, git and terminals go on without it.
    pub store: Option<Arc<Store>>,
    pub floors: Arc<Floors>,
    pub sandbox: Arc<Holder>,
    /// Nothing without the store.
    pub team: Option<Team>,
    pub makers: makers::Desk,
    pub news: update::News,
    /// Nothing when this computer cannot make any connection.
    pub office: Option<Office>,
    /// It plays a script, and no real model is ever asked.
    pub fake: bool,
    /// Whoever changes files waits here for their turn.
    pub files: Mutex<()>,
    /// Whoever changes the index of git waits here. Apart from the files: a hook may run all tests before a commit, and saving must go on.
    pub index: Mutex<()>,
    /// Ends every open line, or the server would wait for them forever.
    pub stop: watch::Sender<bool>,
}

impl App {
    /// `data` is where it remembers which projects were open. With `fake` a script answers instead of a model.
    pub fn new(
        guard: Guard,
        run: String,
        page: Option<Page>,
        data: &Path,
        bin: Box<dyn Bin>,
        log: Arc<Log>,
        fake: Option<Fake>,
    ) -> Self {
        let store = Store::open(data).map_err(|error| log.error("jobs", error));
        let store = store.ok().map(Arc::new);
        let projects = Arc::new(Projects::new(data).with_judge({
            let data = data.to_owned();
            move |root| floor_team::practice::check(root, &data).is_ok()
        }));
        let floors = Arc::new(Floors::new(data));
        let events = Arc::new(Events::new(run));
        let is_fake = fake.is_some();
        let sandbox = Arc::new(Holder::new(data.join("sandbox")));
        let team = store.as_ref().map(|store| {
            let (own, pages, log, turn) =
                (store.clone(), events.clone(), log.clone(), Mutex::new(()));
            let tell = move |job: &str, told: Told| {
                // One after the other, so that both have the same order.
                let _turn = turn.lock().unwrap_or_else(PoisonError::into_inner);
                if let Err(error) = own.tell(job, &told) {
                    log.error("jobs", error);
                }
                pages.tell_at(told.at, Some(job.into()), told.agent, told.body);
            };
            let team = Team::new(
                store.clone(),
                floors.clone(),
                projects.clone(),
                data.into(),
                models(is_fake),
                Arc::new(tell),
                Handle::current(),
            )
            .with_sandbox(sandbox.clone());
            let team = match std::env::home_dir() {
                Some(home) => team.with_skills(home.join(".claude/skills")),
                None => team,
            };
            team.set_maker(fake.map(|fake| Arc::new(fake) as Arc<dyn Maker>));
            team
        });
        let told = events.clone();
        let office = Office::new().map_err(|error| log.error("office", error));
        let office = office.ok();
        Self {
            guard,
            page,
            projects,
            code: Speakers::new(data),
            terminals: Terminals::new(move |id| {
                told.say(EventBody::TerminalClosed { id: id.into() });
            }),
            events,
            bin,
            log,
            watches: Watches::default(),
            store,
            floors,
            sandbox,
            team,
            makers: makers::Desk::new(data, Box::new(NoSafe)),
            news: update::News::default(),
            office,
            data: data.into(),
            fake: is_fake,
            files: Mutex::new(()),
            index: Mutex::new(()),
            stop: watch::channel(false).0,
        }
    }

    /// Where keys may be kept. Without this they are gone when the server ends.
    pub fn with_safe(mut self, safe: Box<dyn Safe>) -> Self {
        self.makers = makers::Desk::new(&self.data, safe);
        self
    }

    /// After a start, before anybody can ask for something: puts to rest what a run before this one was in the middle of,
    /// and tells the pages what happened in the last jobs.
    pub fn wake(&self) {
        let Some(store) = &self.store else { return };
        let told = store.wake(now()).and_then(|_| {
            let mut jobs = store.jobs()?;
            jobs.truncate(RECENT);
            for job in jobs.into_iter().rev() {
                for Told { agent, at, body } in store.events(&job.id)? {
                    self.events.tell_at(at, Some(job.id.clone()), agent, body);
                }
            }
            Ok(())
        });
        if let Err(error) = told {
            self.log.error("jobs", error);
        }
        if let Err(error) = makers::again(self) {
            self.log.error("makers", error);
        }
    }

    /// Removes the folders of agents that nobody needs any more.
    pub fn clean_up(&self) {
        // Without the list, or with another server at work on it, nobody here knows which ones are needed.
        let Some(store) = self.store.as_ref().filter(|store| store.is_mine()) else {
            return;
        };
        let jobs = match store.jobs() {
            Ok(jobs) => jobs,
            Err(error) => return self.log.error("jobs", error),
        };
        // Work that was not accepted stays, also of a job that failed or was stopped. What was accepted lately may be undone
        // and accepted again, and the draft is needed for that.
        let failed = self.floors.sweep(|floor| {
            jobs.iter()
                .position(|job| job.id == floor.job)
                .is_some_and(|at| {
                    jobs[at].state != JobState::Accepted || (floor.agent == DRAFT && at < RECENT)
                })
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
        .route("/picture", get(projects::picture))
        .route("/entries", post(projects::make))
        .route("/entries/move", post(projects::shift))
        .route("/entries/trash", post(projects::trash))
        .route("/search", get(projects::search))
        .route(
            "/outside",
            get(projects::outside).put(projects::put_outside),
        )
        .route("/outside/try", post(projects::try_outside))
        .route("/code", get(projects::code).put(projects::put_code))
        .route("/code/places", post(projects::code_places))
        .route("/code/check", post(projects::code_check))
        .route("/search/live", get(projects::search_live))
        .route("/change", post(jobs::change))
        .route("/rules", get(projects::rules).put(projects::put_rules))
        .route("/git/{what}", post(projects::git));
    let dev = Router::new()
        .route("/health", get(health))
        .route("/events", get(events))
        .route("/projects", get(projects::list).post(projects::open))
        .route("/projects/copy", post(projects::copy))
        .route("/folders", get(projects::folders))
        .route(
            "/practice",
            get(projects::old_copies)
                .post(projects::practise)
                .delete(projects::tidy_copies),
        )
        .nest("/projects/{id}", project)
        .route("/terminals", get(terminals::list).post(terminals::open))
        .route("/terminals/{id}", delete(terminals::close))
        .route("/terminals/{id}/socket", get(terminals::socket))
        .route("/jobs", get(jobs::list).post(jobs::open))
        .route("/jobs/{id}/approve", post(jobs::approve))
        .route("/jobs/{id}/control", post(jobs::control))
        .route("/jobs/{id}/notes", post(jobs::notes))
        .route("/jobs/{id}/diff", get(jobs::diff))
        .route("/jobs/{id}/accept", post(jobs::accept))
        .route("/jobs/{id}/undo", post(jobs::undo))
        .route("/jobs/{id}/checkpoints/{n}", post(jobs::checkpoint))
        .route("/jobs/{id}/pictures/{n}", get(jobs::shot))
        .route("/asks/{id}", post(jobs::answer))
        .route("/crew", get(jobs::crew).put(jobs::put_crew))
        .route("/limit", get(jobs::limit).put(jobs::put_limit))
        .route("/pace", get(jobs::pace).put(jobs::put_pace))
        .route("/home", get(home))
        .route("/update", get(newer))
        .route("/makers", get(makers::list))
        .route(
            "/makers/claude",
            put(makers::put_claude).delete(makers::drop_claude),
        )
        .route("/makers/own", put(makers::put_own).delete(makers::drop_own))
        .route("/makers/own/models", post(makers::look))
        .route("/makers/try", post(makers::attempt));
    Router::new()
        .nest("/api/dev", dev)
        .route("/api/floor-six", any(office))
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

fn has(program: &str) -> bool {
    let mut asked = Command::new(program);
    asked.arg("--version").stdin(Stdio::null());
    asked.stdout(Stdio::null()).stderr(Stdio::null());
    asked.status().is_ok_and(|status| status.success())
}

async fn health(State(app): State<Arc<App>>) -> Json<Health> {
    // The first time it is set up and tried, which takes a moment.
    let asked = tokio::task::spawn_blocking(move || {
        let sandbox = match app.sandbox.get() {
            Ok(sandbox) => Sandbox {
                available: true,
                network: sandbox.blocks_network(),
                how: sandbox.how().into(),
            },
            Err(why) => Sandbox {
                available: false,
                network: false,
                how: why.into(),
            },
        };
        (sandbox, has("git"), has("node"))
    });
    let (sandbox, git, node) = asked.await.unwrap_or_else(|error| {
        let sandbox = Sandbox {
            available: false,
            network: false,
            how: error.to_string(),
        };
        (sandbox, false, false)
    });
    Json(Health {
        version: env!("CARGO_PKG_VERSION").into(),
        os: std::env::consts::OS.into(),
        git,
        node,
        sandbox,
    })
}

/// Apart from [`health`], which answers without a token: the path has the name of the person in it.
async fn home(State(app): State<Arc<App>>) -> Json<Home> {
    Json(Home {
        path: app.data.to_string_lossy().into_owned(),
    })
}

/// The office, for whoever has the token: it spends money as well.
async fn office(State(app): State<Arc<App>>, request: Request) -> Response {
    let Some(office) = app.office.as_ref().filter(|_| !app.fake) else {
        return Failure(ApiError::new(
            ErrorCode::NotAllowed,
            "This server asks no real model.",
        ))
        .into_response();
    };
    // Nobody else can reach it: it only listens on this computer, and the guard has looked at the rest.
    classic::handle(office.clone(), "127.0.0.1", app.stop.subscribe(), request).await
}

/// The only call that leaves this computer without a model or a project in it. The page makes it when the person asks for it.
async fn newer(
    State(app): State<Arc<App>>,
    Asked(Again { again }): Asked<Again>,
) -> reply::Answer<Update> {
    Ok(Json(app.news.get(update::ASK, again).await?))
}

#[derive(Deserialize)]
struct Again {
    #[serde(default)]
    again: bool,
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
