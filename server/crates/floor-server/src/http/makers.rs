//! Connecting a model: Claude with a key, or any address that speaks like OpenAI.

use super::{
    App,
    jobs::team,
    reply::{Answer, unreadable, work},
};
use crate::safe::Safe;
use axum::{
    Json,
    body::Bytes,
    extract::{State, rejection::BytesRejection},
};
use floor_core::{
    problem::Result,
    wire::{
        ApiError, ErrorCode, KeyPlace, LookOwn, Makers, Own, OwnModel, PutKey, PutOwn, Tried,
        TryModel,
    },
};
use floor_model::{
    Asked, End, Maker, Message, Question, Tool, ask,
    claude::Claude,
    openai::{OpenAi, known_price},
};
use floor_team::Team;
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::json;
use std::{
    collections::HashSet,
    fs, io,
    path::{Path, PathBuf},
    sync::{Arc, Mutex, MutexGuard, PoisonError},
    time::Duration,
};

type Here = State<Arc<App>>;
type Raw = std::result::Result<Bytes, BytesRejection>;

const CLAUDE: &str = "claude";
const FILE: &str = "own.json";
const LONGEST_KEY: usize = 500;
const LONGEST_NAME: usize = 200;
const MOST_MODELS: usize = 100;
/// Dollars for a million tokens. More than this is a slip of the finger.
const DEAREST: f64 = 10_000.0;
/// For a question of a few words.
const PATIENCE: Duration = Duration::from_secs(60);

fn wrong(why: &str) -> ApiError {
    ApiError::new(ErrorCode::BadRequest, why)
}

/// What is on the disk about the address: everything but the key.
#[derive(Serialize, Deserialize)]
struct Kept {
    address: String,
    models: Vec<OwnModel>,
    /// Whether it had a key, so that a start without one knows that something is missing.
    key: bool,
}

struct Connected {
    kept: Kept,
    place: KeyPlace,
    /// Empty when the address needs none. Nothing when it is needed and lost.
    key: Option<String>,
}

#[derive(Default)]
struct Lines {
    claude: Option<KeyPlace>,
    own: Option<Connected>,
}

/// Which makers are connected, and where their keys are.
pub struct Desk {
    file: PathBuf,
    safe: Box<dyn Safe>,
    lines: Mutex<Lines>,
}

fn clean(key: &str) -> Result<String> {
    let key = key.trim();
    let good = key.len() <= LONGEST_KEY && key.bytes().all(|one| one.is_ascii_graphic());
    if !good {
        return Err(wrong("That is no key."));
    }
    Ok(key.to_owned())
}

fn check(models: &mut [OwnModel]) -> Result<()> {
    if models.is_empty() || models.len() > MOST_MODELS {
        return Err(wrong("Choose at least one model, and not more than 100."));
    }
    let mut names = HashSet::new();
    for one in models {
        one.name = one.name.trim().to_owned();
        if one.name.is_empty()
            || one.name.len() > LONGEST_NAME
            || one.name.chars().any(char::is_control)
            || !names.insert(one.name.clone())
        {
            return Err(
                wrong("This cannot be the name of a model, or it is there twice.").with(&one.name),
            );
        }
        let good = |usd: f64| (0.0..=DEAREST).contains(&usd);
        if let Some(price) = &one.price
            && ![price.input, price.output, price.cached]
                .into_iter()
                .all(good)
        {
            return Err(wrong("This cannot be a price.").with(&one.name));
        }
    }
    Ok(())
}

/// Never told back what was wrong with it: it has a key in it.
fn read<T: DeserializeOwned>(body: &[u8]) -> Result<T> {
    serde_json::from_slice(body).map_err(|_| wrong("The body is not what is expected here."))
}

fn entry(address: &str) -> String {
    format!("own {address}")
}

impl Desk {
    pub fn new(data: &Path, safe: Box<dyn Safe>) -> Self {
        Self {
            file: data.join(FILE),
            safe,
            lines: Mutex::default(),
        }
    }

    fn lines(&self) -> MutexGuard<'_, Lines> {
        self.lines.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn keep(&self, own: &Kept) -> Result<()> {
        if let Some(folder) = self.file.parent() {
            fs::create_dir_all(folder)?;
        }
        let new = self.file.with_extension("new");
        fs::write(
            &new,
            serde_json::to_vec_pretty(own).map_err(io::Error::other)?,
        )?;
        floor_repo::write::rename(&new, &self.file)?;
        Ok(())
    }
}

/// Without a server, for whoever takes 3AM off this computer.
pub fn forget_keys(data: &Path, safe: &dyn Safe) -> Result<()> {
    safe.forget(CLAUDE)?;
    match fs::read(data.join(FILE)) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        text => {
            let kept: Kept = serde_json::from_slice(&text?).map_err(io::Error::other)?;
            safe.forget(&entry(&kept.address))
        }
    }
}

fn state(app: &App) -> Makers {
    let lines = app.makers.lines();
    Makers {
        safe: app.makers.safe.name().map(ToOwned::to_owned),
        script: app.fake,
        claude: lines.claude.clone().unwrap_or(KeyPlace::None),
        own: lines.own.as_ref().map(|one| Own {
            address: one.kept.address.clone(),
            ready: one.key.is_some(),
            key: one.place.clone(),
            models: one.kept.models.clone(),
        }),
    }
}

fn may_change(app: &App) -> Result<()> {
    if app.fake {
        return Err(ApiError::new(
            ErrorCode::NotAllowed,
            "This server plays a script and asks no real model, so it takes no key.",
        ));
    }
    Ok(())
}

fn connect(team: &Team, own: Option<&Connected>) -> Result<()> {
    let line = match own {
        Some(Connected {
            kept,
            key: Some(key),
            ..
        }) => {
            let maker = OpenAi::at("own", &kept.address, key)?.with_prices(kept.models.clone());
            Some((Arc::new(maker) as Arc<dyn Maker>, kept.models.clone()))
        }
        _ => None,
    };
    team.makers().set_own(line);
    Ok(())
}

/// After a start: connects what was connected before, as far as its key was kept.
pub fn again(app: &App) -> Result<()> {
    let Some(team) = app.team.as_ref().filter(|_| !app.fake) else {
        return Ok(());
    };
    let mut lines = app.makers.lines();
    // One that fails does not stop the other.
    let claude = app.makers.safe.read(CLAUDE).and_then(|key| {
        if let Some(key) = key {
            app.log.hide(&key);
            team.set_maker(Some(Arc::new(Claude::new(&key)?)));
            lines.claude = Some(KeyPlace::Safe);
        }
        Ok(())
    });
    let kept: Kept = match fs::read(&app.makers.file) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return claude,
        text => serde_json::from_slice(&text?).map_err(io::Error::other)?,
    };
    let (key, place, lost) = if kept.key {
        match app.makers.safe.read(&entry(&kept.address)) {
            Ok(Some(key)) => {
                app.log.hide(&key);
                (Some(key), KeyPlace::Safe, Ok(()))
            }
            Ok(None) => (None, KeyPlace::None, Ok(())),
            Err(error) => (None, KeyPlace::None, Err(error)),
        }
    } else {
        (Some(String::new()), KeyPlace::None, Ok(()))
    };
    let own = Connected { kept, place, key };
    connect(team, Some(&own))?;
    lines.own = Some(own);
    claude.and(lost)
}

async fn change(
    app: Arc<App>,
    how: impl FnOnce(&App, &Team) -> Result<()> + Send + 'static,
) -> Answer<Makers> {
    let now = work(move || {
        let team = team(&app)?;
        may_change(&app)?;
        how(&app, team)?;
        Ok(state(&app))
    });
    Ok(Json(now.await?))
}

pub async fn list(State(app): Here) -> Json<Makers> {
    Json(state(&app))
}

pub async fn put_claude(State(app): Here, body: Raw) -> Answer<Makers> {
    let body = body.map_err(unreadable)?;
    change(app, move |app, team| {
        let PutKey { key, keep } = read(&body)?;
        let key = clean(&key)?;
        if key.is_empty() {
            return Err(wrong("That is no key."));
        }
        app.log.hide(&key);
        let maker = Claude::new(&key)?;
        let mut lines = app.makers.lines();
        if keep {
            app.makers.safe.write(CLAUDE, &key)?;
        } else {
            app.makers.safe.forget(CLAUDE)?;
        }
        team.set_maker(Some(Arc::new(maker)));
        lines.claude = Some(if keep {
            KeyPlace::Safe
        } else {
            KeyPlace::Memory
        });
        Ok(())
    })
    .await
}

pub async fn drop_claude(State(app): Here) -> Answer<Makers> {
    change(app, |app, team| {
        let mut lines = app.makers.lines();
        // Disconnected first, so that nobody is asked any more even when the safe does not open.
        team.set_maker(None);
        lines.claude = None;
        app.makers.safe.forget(CLAUDE)
    })
    .await
}

/// The key that goes with an address: the new one, or the one from before when the address is still the same.
fn key_for(lines: &Lines, address: &str, key: Option<&str>) -> Result<String> {
    if let Some(key) = key {
        return clean(key);
    }
    let own = lines.own.as_ref().filter(|own| own.kept.address == address);
    own.and_then(|own| own.key.clone()).ok_or_else(|| {
        ApiError::new(
            ErrorCode::BadKey,
            "The key for this address is not here. Type it again.",
        )
    })
}

pub async fn put_own(State(app): Here, body: Raw) -> Answer<Makers> {
    let body = body.map_err(unreadable)?;
    change(app, move |app, team| {
        let PutOwn {
            address,
            key,
            keep,
            mut models,
        } = read(&body)?;
        check(&mut models)?;
        // Only to see whether it is one, and how it looks when it is tidy.
        let address = OpenAi::at("own", &address, "")?.address().to_owned();
        for model in &mut models {
            model.price = model
                .price
                .take()
                .or_else(|| known_price(&address, &model.name));
        }
        let mut lines = app.makers.lines();
        let key = key_for(&lines, &address, key.as_deref())?;
        app.log.hide(&key);
        let place = match (key.is_empty(), keep) {
            (true, _) => KeyPlace::None,
            (false, true) => KeyPlace::Safe,
            (false, false) => KeyPlace::Memory,
        };
        let safe = &app.makers.safe;
        if place == KeyPlace::Safe {
            safe.write(&entry(&address), &key)?;
        } else {
            safe.forget(&entry(&address))?;
        }
        if let Some(old) = &lines.own
            && old.kept.address != address
        {
            safe.forget(&entry(&old.kept.address))?;
        }
        let own = Connected {
            kept: Kept {
                address,
                models,
                key: !key.is_empty(),
            },
            place,
            key: Some(key),
        };
        app.makers.keep(&own.kept)?;
        connect(team, Some(&own))?;
        lines.own = Some(own);
        Ok(())
    })
    .await
}

pub async fn drop_own(State(app): Here) -> Answer<Makers> {
    change(app, |app, team| {
        let mut lines = app.makers.lines();
        connect(team, None)?;
        let old = lines.own.take();
        match fs::remove_file(&app.makers.file) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error.into()),
            _ => {}
        }
        old.map_or(Ok(()), |old| {
            app.makers.safe.forget(&entry(&old.kept.address))
        })
    })
    .await
}

/// Which models an address has. Costs nothing.
pub async fn look(State(app): Here, body: Raw) -> Answer<Vec<OwnModel>> {
    let body = body.map_err(unreadable)?;
    let maker = work(move || {
        may_change(&app)?;
        let LookOwn { address, key } = read(&body)?;
        let address = OpenAi::at("own", &address, "")?.address().to_owned();
        let key = key_for(&app.makers.lines(), &address, key.as_deref())?;
        app.log.hide(&key);
        OpenAi::at("own", &address, &key)
    });
    Ok(Json(maker.await?.models().await?))
}

/// One short question with a tool in it. An agent is of no use when its model cannot take one.
pub async fn attempt(State(app): Here, body: Raw) -> Answer<Tried> {
    let body = body.map_err(unreadable)?;
    let here = app.clone();
    let (maker, model) = work(move || {
        may_change(&here)?;
        let TryModel { model } = read(&body)?;
        let team = team(&here)?;
        team.budget().may_spend()?;
        Ok((team.makers().of(&model)?, model))
    })
    .await?;
    let question = Question {
        thread: "try".into(),
        model: model.clone(),
        system: "You help to test a connection. Use the tool that you have.".into(),
        tools: vec![Tool {
            name: "ring".into(),
            about: "Rings the bell, which shows that the connection works.".into(),
            input: json!({"type": "object", "properties": {"times": {"type": "integer", "description": "How often."}}, "required": ["times"]}),
        }],
        messages: vec![Message::us("Ring the bell once.")],
        // Some think for a while before they do anything.
        most: 2000,
    };
    let mut stop = app.stop.subscribe();
    let mut hear = |_| ();
    let asked = ask(maker.as_ref(), &question, &mut stop, &mut hear);
    let late = || ApiError::new(ErrorCode::Offline, "The maker did not answer in time.");
    let (asked, count) = tokio::time::timeout(PATIENCE, asked)
        .await
        .map_err(|_| late())?;
    let reply = match asked {
        Asked::Reply(reply) => reply,
        Asked::Failed(error) => return Err(error.into()),
        Asked::Stopped => return Err(late().into()),
    };
    Ok(Json(Tried {
        tools: reply.end == End::Calls,
        spend: count.spend(maker.price(&model, &count)),
    }))
}
