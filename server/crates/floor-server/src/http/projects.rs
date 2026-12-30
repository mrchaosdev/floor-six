//! The addresses of projects: files, search and git.

use super::{
    App,
    reply::{Answer, Asked, Body, Done, Failure, Named, parse, unreadable, work},
};
use crate::watches::watch;
use axum::{
    Json,
    body::Bytes,
    extract::{State, rejection::BytesRejection},
    http::StatusCode,
    response::{IntoResponse, Response},
};
use floor_core::{
    problem::Result,
    wire::{
        ApiError, CopyProject, ErrorCode, EventBody, FileText, Folders, Found, GitCommit, GitPaths,
        Hits, JobState, MakeEntry, MoveEntry, OldCopies, OpenProject, Picture, Project,
        ProjectRules, PutRules, SaveFile, Saved, TrashEntry, Tree,
    },
};
use floor_repo::{
    files::{self, Search},
    folders, git, picture,
    root::Root,
    write,
};
use floor_team::practice;
use floor_tools::policy::{Rules, rules_file};
use serde::Deserialize;
use std::{
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard, PoisonError},
    thread,
    time::Duration,
};

type Here = State<Arc<App>>;

/// One change at a time, so that two saves of the same file cannot both be the first.
pub fn alone(turn: &Mutex<()>) -> MutexGuard<'_, ()> {
    turn.lock().unwrap_or_else(PoisonError::into_inner)
}

fn begin(app: &Arc<App>, path: &str) -> Result<Project> {
    let project = app.projects.open(path)?;
    watch(app, &project.id, &app.projects.root(&project.id)?);
    app.events.say(EventBody::Project {
        project: project.clone(),
    });
    Ok(project)
}

pub async fn open(State(app): Here, Body(wanted): Body<OpenProject>) -> Answer<Project> {
    Ok(Json(work(move || begin(&app, &wanted.path)).await?))
}

/// The folders of this computer, so that nobody has to type a path.
pub async fn folders(Asked(asked): Asked<Words>) -> Answer<Folders> {
    Ok(Json(work(move || folders::list(&asked.path)).await?))
}

/// Fetches a project from the internet and opens it.
pub async fn copy(State(app): Here, Body(wanted): Body<CopyProject>) -> Answer<Project> {
    let project = work(move || {
        let folder = folders::copy(&wanted.address, &wanted.into)?;
        begin(&app, &folder.to_string_lossy())
    });
    Ok(Json(project.await?))
}

/// A new copy of the small shop with mistakes in it, already open. Agents only work on such copies for now.
pub async fn practise(State(app): Here) -> Answer<Project> {
    let project = work(move || {
        let folder = practice::make(&app.data)?;
        begin(&app, &folder.to_string_lossy())
    });
    Ok(Json(project.await?))
}

/// The copies that can go. The one that was open last stays, and so does one with a job that is not over or with a terminal.
fn old(app: &App) -> Result<Vec<PathBuf>> {
    let copies = app.data.join("practice");
    let copies = Root::new(&copies).ok();
    let known = app.projects.list();
    let is_copy = |path: &str| {
        let root = Root::new(Path::new(path)).ok();
        root.zip(copies.as_ref())
            .is_some_and(|(root, copies)| root.dir().starts_with(copies.dir()))
    };
    let last = known.iter().find(|one| is_copy(&one.path));
    let mut busy: Vec<String> = last.map(|one| one.id.clone()).into_iter().collect();
    busy.extend(app.terminals.list().into_iter().map(|one| one.project));
    if let Some(store) = &app.store {
        let over = [JobState::Accepted, JobState::Stopped, JobState::Failed];
        let jobs = store.jobs()?.into_iter();
        busy.extend(
            jobs.filter(|job| !over.contains(&job.state))
                .map(|job| job.project),
        );
    }
    let keep: Vec<_> = known
        .iter()
        .filter(|one| busy.contains(&one.id))
        .map(|one| PathBuf::from(&one.path))
        .collect();
    Ok(practice::old(&app.data, &keep))
}

fn count(copies: &[PathBuf]) -> OldCopies {
    OldCopies {
        count: u32::try_from(copies.len()).unwrap_or(u32::MAX),
    }
}

pub async fn old_copies(State(app): Here) -> Answer<OldCopies> {
    Ok(Json(work(move || Ok(count(&old(&app)?))).await?))
}

/// Into the bin of the computer, never for good. Tells how many did not go, because a program still holds them.
pub async fn tidy_copies(State(app): Here) -> Answer<OldCopies> {
    let left = work(move || {
        let _turn = alone(&app.files);
        // On Windows a virus scanner or git may hold a folder for a moment.
        for wait in [50, 150, 400, 1000] {
            let copies = old(&app)?;
            let held = copies.iter().filter(|copy| app.bin.throw(copy).is_err());
            if held.count() == 0 {
                break;
            }
            thread::sleep(Duration::from_millis(wait));
        }
        for copy in old(&app)? {
            if let Err(error) = app.bin.throw(&copy) {
                app.log.error("practice", error);
            }
        }
        Ok(count(&old(&app)?))
    });
    Ok(Json(left.await?))
}

pub async fn list(State(app): Here) -> Answer<Vec<Project>> {
    Ok(Json(work(move || Ok(app.projects.list())).await?))
}

#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Words {
    path: String,
    q: String,
    regex: String,
    case: String,
    word: String,
}

/// What the person decided for a project.
pub async fn rules(State(app): Here, Named(id): Named<String>) -> Answer<ProjectRules> {
    let found = work(move || {
        let tests = app.projects.tests(&id)?;
        let Rules {
            run,
            ask,
            never,
            show,
        } = Rules::read(&rules_file(&app.data, &id))?;
        Ok(ProjectRules {
            test: tests.own,
            found: tests.found,
            run,
            ask,
            never,
            show,
        })
    });
    Ok(Json(found.await?))
}

/// Counts for jobs that begin from now on.
pub async fn put_rules(
    State(app): Here,
    Named(id): Named<String>,
    Body(wanted): Body<PutRules>,
) -> Done {
    work(move || {
        let PutRules {
            test,
            run,
            ask,
            never,
            show,
        } = wanted;
        let rules = Rules {
            run,
            ask,
            never,
            show,
        }
        .tidy()?;
        let _turn = alone(&app.files);
        // First of all because it also knows whether there is such a project.
        app.projects.set_test(&id, test.as_deref())?;
        rules.write(&rules_file(&app.data, &id))?;
        app.events.say(EventBody::Project {
            project: app.projects.now(&id)?,
        });
        Ok(())
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn tree(
    State(app): Here,
    Named(id): Named<String>,
    Asked(asked): Asked<Words>,
) -> Answer<Tree> {
    let tree = work(move || {
        let root = app.projects.root(&id)?;
        // A page that was open before the server started again does not open its project a second time.
        watch(&app, &id, &root);
        files::tree(&root, &asked.path)
    });
    Ok(Json(tree.await?))
}

pub async fn find(
    State(app): Here,
    Named(id): Named<String>,
    Asked(asked): Asked<Words>,
) -> Answer<Found> {
    let found = work(move || Ok(files::find(&app.projects.root(&id)?, &asked.q)));
    Ok(Json(found.await?))
}

pub async fn read(
    State(app): Here,
    Named(id): Named<String>,
    Asked(asked): Asked<Words>,
) -> Answer<FileText> {
    let file = work(move || files::read(&app.projects.root(&id)?, &asked.path));
    Ok(Json(file.await?))
}

pub async fn picture(
    State(app): Here,
    Named(id): Named<String>,
    Asked(asked): Asked<Words>,
) -> Answer<Picture> {
    let picture = work(move || picture::picture(&app.projects.root(&id)?, &asked.path));
    Ok(Json(picture.await?))
}

pub async fn search(
    State(app): Here,
    Named(id): Named<String>,
    Asked(asked): Asked<Words>,
) -> Answer<Hits> {
    let wanted = Search {
        words: asked.q,
        regex: asked.regex == "1",
        case: asked.case == "1",
        word: asked.word == "1",
    };
    let hits = work(move || files::search(&app.projects.root(&id)?, &wanted));
    Ok(Json(hits.await?))
}

/// Does one change to the files of a project and tells every page which ones.
async fn change<T: Send + 'static>(
    app: Arc<App>,
    id: String,
    how: impl FnOnce(&App, &Root) -> Result<(T, Vec<String>)> + Send + 'static,
) -> std::result::Result<T, Failure> {
    work(move || {
        let root = app.projects.root(&id)?;
        let _turn = alone(&app.files);
        let (given, paths) = how(&app, &root)?;
        app.events.say(EventBody::Disk {
            project: id,
            paths,
            all: false,
        });
        Ok(given)
    })
    .await
}

pub async fn save(
    State(app): Here,
    Named(id): Named<String>,
    Body(wanted): Body<SaveFile>,
) -> Answer<Saved> {
    let saved = change(app, id, move |_, root| {
        let saved = write::save(root, &wanted)?;
        let path = saved.path.clone();
        Ok((saved, vec![path]))
    });
    Ok(Json(saved.await?))
}

pub async fn make(
    State(app): Here,
    Named(id): Named<String>,
    Body(wanted): Body<MakeEntry>,
) -> Done {
    let how = move |_: &App, root: &Root| Ok(((), vec![write::make(root, &wanted)?]));
    change(app, id, how).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn shift(
    State(app): Here,
    Named(id): Named<String>,
    Body(wanted): Body<MoveEntry>,
) -> Done {
    let how = move |_: &App, root: &Root| Ok(((), write::shift(root, &wanted)?.into()));
    change(app, id, how).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn trash(
    State(app): Here,
    Named(id): Named<String>,
    Body(wanted): Body<TrashEntry>,
) -> Done {
    let how =
        move |app: &App, root: &Root| Ok(((), vec![write::trash(root, &wanted.path, &*app.bin)?]));
    change(app, id, how).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `status`, `log` and `diff` only look. The others change something, one after the other.
pub async fn git(
    State(app): Here,
    Named((id, what)): Named<(String, String)>,
    body: std::result::Result<Bytes, BytesRejection>,
) -> std::result::Result<Response, Failure> {
    let body = body.map_err(unreadable)?;
    work(move || {
        let root = app.projects.root(&id)?;
        match what.as_str() {
            "status" => return Ok(Json(git::status(&root)?).into_response()),
            "log" => return Ok(Json(git::log(&root, &parse(&body)?)?).into_response()),
            "diff" => return Ok(Json(git::diff(&root, &parse(&body)?)?).into_response()),
            _ => {}
        }
        let _turn = alone(&app.index);
        let status = match what.as_str() {
            "init" => git::init(&root)?,
            "stage" => git::stage(&root, &parse::<GitPaths>(&body)?.paths)?,
            "unstage" => git::unstage(&root, &parse::<GitPaths>(&body)?.paths)?,
            "part" => git::part(&root, &parse(&body)?)?,
            "commit" => git::commit(&root, &parse::<GitCommit>(&body)?.message)?,
            "who" => git::who(&root, &parse(&body)?)?,
            "switch" => {
                let _files = alone(&app.files);
                let status = git::switch(&root, &parse(&body)?)?;
                app.events.say(EventBody::Disk {
                    project: id.clone(),
                    paths: Vec::new(),
                    all: true,
                });
                status
            }
            _ => {
                return Err(ApiError::new(
                    ErrorCode::NotFound,
                    "There is nothing at this address.",
                ));
            }
        };
        if let Ok(project) = app.projects.now(&id) {
            app.events.say(EventBody::Project { project });
        }
        Ok(Json(status).into_response())
    })
    .await
}
