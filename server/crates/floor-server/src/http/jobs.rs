//! The addresses of jobs and of keys. What they do is in `floor-team`.

use super::{
    App,
    projects::alone,
    reply::{Answer, Asked, Body, Done, Named, unreadable, work},
};
use axum::{
    Json,
    body::Bytes,
    extract::{State, rejection::BytesRejection},
    http::StatusCode,
};
use floor_core::{
    problem::Result,
    store::Store,
    wire::{
        Accept, AnswerAsk, ApiError, Approve, Control, DayLimit, Diff, ErrorCode, EventBody, Job,
        KeyState, NewJob, NewNotes, Note, PutKey, PutLimit,
    },
};
use floor_model::claude::Claude;
use floor_team::Team;
use serde::Deserialize;
use std::sync::{Arc, atomic::Ordering};

type Here = State<Arc<App>>;

/// The only maker for now.
const CLAUDE: &str = "claude";
const LONGEST_KEY: usize = 500;

fn team(app: &App) -> Result<&Team> {
    app.team.as_ref().ok_or_else(|| {
        ApiError::new(
            ErrorCode::NotNow,
            "The list of jobs cannot be opened, so there are no jobs. The log says why.",
        )
    })
}

async fn done(app: Arc<App>, how: impl FnOnce(&App, &Team) -> Result<()> + Send + 'static) -> Done {
    work(move || how(&app, team(&app)?)).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn list(State(app): Here) -> Answer<Vec<Job>> {
    let jobs = work(move || app.store.as_deref().map_or(Ok(Vec::new()), Store::jobs));
    Ok(Json(jobs.await?))
}

pub async fn open(State(app): Here, Body(wanted): Body<NewJob>) -> Answer<Job> {
    Ok(Json(work(move || team(&app)?.new_job(wanted)).await?))
}

pub async fn approve(
    State(app): Here,
    Named(id): Named<String>,
    Body(Approve { plan }): Body<Approve>,
) -> Done {
    done(app, move |_, team| team.approve(&id, plan)).await
}

pub async fn control(
    State(app): Here,
    Named(id): Named<String>,
    Body(wanted): Body<Control>,
) -> Done {
    done(app, move |_, team| team.control(&id, &wanted)).await
}

pub async fn notes(
    State(app): Here,
    Named(id): Named<String>,
    Body(wanted): Body<NewNotes>,
) -> Answer<Vec<Note>> {
    Ok(Json(work(move || team(&app)?.notes(&id, wanted)).await?))
}

pub async fn answer(
    State(app): Here,
    Named(id): Named<String>,
    Body(answer): Body<AnswerAsk>,
) -> Done {
    done(app, move |_, team| team.answer(&id, &answer)).await
}

#[derive(Deserialize)]
pub struct Whose {
    agent: Option<String>,
}

pub async fn diff(
    State(app): Here,
    Named(id): Named<String>,
    Asked(Whose { agent }): Asked<Whose>,
) -> Answer<Diff> {
    let agent = agent.filter(|agent| !agent.is_empty());
    let diff = work(move || team(&app)?.diff(&id, agent.as_deref()));
    Ok(Json(diff.await?))
}

/// Nobody saves a file of the project while this goes on, and every page hears which ones changed.
async fn into_project(
    app: Arc<App>,
    how: impl FnOnce(&Team) -> Result<(String, Vec<String>)> + Send + 'static,
) -> Done {
    done(app, move |app, team| {
        let _turn = alone(&app.files);
        let (project, paths) = how(team)?;
        app.events.say(EventBody::Disk {
            project,
            paths,
            all: false,
        });
        Ok(())
    })
    .await
}

pub async fn accept(
    State(app): Here,
    Named(id): Named<String>,
    Body(Accept { files }): Body<Accept>,
) -> Done {
    into_project(app, move |team| team.accept(&id, files.as_deref())).await
}

pub async fn undo(State(app): Here, Named(id): Named<String>) -> Done {
    into_project(app, move |team| team.undo(&id)).await
}

pub async fn checkpoint(State(app): Here, Named((id, n)): Named<(String, u32)>) -> Done {
    done(app, move |_, team| team.go_back(&id, n)).await
}

// ---- money ----

pub async fn limit(State(app): Here) -> Answer<DayLimit> {
    Ok(Json(work(move || team(&app)?.budget().now()).await?))
}

pub async fn put_limit(State(app): Here, Body(PutLimit { usd }): Body<PutLimit>) -> Done {
    done(app, move |_, team| team.budget().set(usd)).await
}

// ---- keys ----

pub async fn keys(State(app): Here) -> Json<Vec<KeyState>> {
    Json(vec![KeyState {
        maker: CLAUDE.into(),
        saved: app.has_key.load(Ordering::Relaxed),
    }])
}

fn known(app: &App, maker: &str) -> Result<()> {
    if maker != CLAUDE {
        return Err(ApiError::new(
            ErrorCode::NotFound,
            "This maker is not known here yet.",
        ));
    }
    if app.fake {
        return Err(ApiError::new(
            ErrorCode::NotAllowed,
            "This server plays a script and asks no real model, so it takes no key.",
        ));
    }
    Ok(())
}

/// The key stays in the memory of this program and is gone when it ends. Nothing of the body is ever told back, also not
/// when it is wrong.
pub async fn put_key(
    State(app): Here,
    Named(maker): Named<String>,
    body: std::result::Result<Bytes, BytesRejection>,
) -> Done {
    let body = body.map_err(unreadable)?;
    done(app, move |app, team| {
        known(app, &maker)?;
        let key = serde_json::from_slice(&body).map(|PutKey { key }| key.trim().to_owned());
        let good = |key: &String| {
            !key.is_empty()
                && key.len() <= LONGEST_KEY
                && key.bytes().all(|one| one.is_ascii_graphic())
        };
        let Some(key) = key.ok().filter(good) else {
            return Err(ApiError::new(ErrorCode::BadRequest, "That is no key."));
        };
        app.log.hide(&key);
        team.set_maker(Some(Arc::new(Claude::new(&key)?)));
        app.has_key.store(true, Ordering::Relaxed);
        Ok(())
    })
    .await
}

pub async fn drop_key(State(app): Here, Named(maker): Named<String>) -> Done {
    done(app, move |app, team| {
        known(app, &maker)?;
        team.set_maker(None);
        app.has_key.store(false, Ordering::Relaxed);
        Ok(())
    })
    .await
}
