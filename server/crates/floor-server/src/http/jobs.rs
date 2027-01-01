//! The addresses of jobs. What they do is in `floor-team`.

use super::{
    App,
    projects::alone,
    reply::{Answer, Asked, Body, Done, Named, work},
};
use axum::{Json, extract::State, http::StatusCode};
use floor_core::{
    problem::Result,
    store::Store,
    wire::{
        Accept, AnswerAsk, ApiError, Approve, ChangeLines, ChangedLines, Control, Crew, DayLimit,
        Diff, ErrorCode, EventBody, Job, NewJob, NewNotes, Note, Pace, Picture, PutCrew, PutLimit,
    },
};
use floor_team::Team;
use serde::Deserialize;
use std::sync::Arc;

type Here = State<Arc<App>>;

pub fn team(app: &App) -> Result<&Team> {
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

pub async fn shot(State(app): Here, Named((id, n)): Named<(String, u32)>) -> Answer<Picture> {
    Ok(Json(work(move || team(&app)?.shot(&id, n)).await?))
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
            project: project.clone(),
            paths,
            all: false,
        });
        // Now there is something to commit, or no longer.
        if let Ok(project) = app.projects.now(&project) {
            app.events.say(EventBody::Project { project });
        }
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

// ---- a few lines at once ----

/// Whoever hangs up stops the model as well.
pub async fn change(
    State(app): Here,
    Named(id): Named<String>,
    Body(wanted): Body<ChangeLines>,
) -> Answer<ChangedLines> {
    let stop = app.stop.subscribe();
    let change = work(move || team(&app)?.change(&app.projects.root(&id)?, &wanted)).await?;
    Ok(Json(change.go(stop).await?))
}

// ---- the team ----

pub async fn crew(State(app): Here) -> Answer<Crew> {
    Ok(Json(work(move || team(&app)?.crew()).await?))
}

pub async fn put_crew(State(app): Here, Body(wanted): Body<PutCrew>) -> Answer<Crew> {
    Ok(Json(work(move || team(&app)?.put_crew(wanted)).await?))
}

// ---- money ----

pub async fn limit(State(app): Here) -> Answer<DayLimit> {
    Ok(Json(work(move || team(&app)?.budget().now()).await?))
}

pub async fn put_limit(State(app): Here, Body(PutLimit { usd }): Body<PutLimit>) -> Done {
    done(app, move |_, team| team.budget().set(usd)).await
}

pub async fn pace(State(app): Here) -> Answer<Pace> {
    Ok(Json(work(move || Ok(team(&app)?.paces().now())).await?))
}

pub async fn put_pace(State(app): Here, Body(wanted): Body<Pace>) -> Done {
    done(app, move |_, team| team.paces().set(wanted)).await
}
