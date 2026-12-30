//! Jobs, their steps, what happened and what it cost, in one file in the data folder.
//!
//! What happened is written in the same go as what follows from it, so whenever the program is killed, the state of a job
//! and its events say the same. Only one server at a time works on jobs: the one for which [`Store::is_mine`] is true.

mod tables;

use crate::{
    problem::Result,
    wire::{
        AgentState, ApiError, ErrorCode, EventBody, Job, JobState, MergeState, NewJob, RunState,
        Spend, Step, StepState,
    },
};
use rusqlite::{Connection, OptionalExtension, Row, Transaction, params};
use serde::{Serialize, de::DeserializeOwned};
use std::{
    collections::HashMap,
    fs::{self, File},
    io,
    path::Path,
    sync::{Mutex, MutexGuard, PoisonError},
    thread,
    time::{Duration, Instant},
};
use tables::broken;

const FILE: &str = "jobs.db";
/// How long to wait for another server to let go of the jobs.
const PATIENCE: Duration = Duration::from_secs(5);
/// What the commands of one job may print into the database, in bytes. The page still gets all of it.
const MOST_PRINTED: usize = 16 * 1024 * 1024;

/// Something that happened in a job, as it was told to the page.
#[derive(Debug, Clone, PartialEq)]
pub struct Told {
    pub agent: Option<String>,
    pub at: u64,
    pub body: EventBody,
}

pub struct Store {
    line: Mutex<Connection>,
    /// Held as long as the program runs. The computer lets go of it, however the program ends.
    _lock: File,
    mine: bool,
}

/// `askSome`, without the quotes of JSON.
fn word(value: &impl Serialize) -> Result<String> {
    match serde_json::to_value(value) {
        Ok(serde_json::Value::String(word)) => Ok(word),
        other => {
            Err(ApiError::new(ErrorCode::Internal, "That is no word.").with(format!("{other:?}")))
        }
    }
}

fn text(value: &impl Serialize) -> Result<String> {
    serde_json::to_string(value).map_err(|error| {
        ApiError::new(ErrorCode::Internal, "That cannot be written down.").with(error)
    })
}

/// A word that a newer version wrote gives an error for this row, never a guess.
fn read<T: DeserializeOwned>(json: &str) -> rusqlite::Result<T> {
    serde_json::from_str(json).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(error))
    })
}

fn read_word<T: DeserializeOwned>(word: String) -> rusqlite::Result<T> {
    serde_json::from_value(serde_json::Value::String(word)).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(0, rusqlite::types::Type::Text, Box::new(error))
    })
}

fn number(id: &str) -> Option<i64> {
    let number = id.strip_prefix('j')?;
    // `j+1` and `j01` are not the way it was given out.
    number
        .parse()
        .ok()
        .filter(|n: &i64| n.to_string() == number)
}

fn none() -> ApiError {
    ApiError::new(ErrorCode::NotFound, "There is no such job.")
}

/// The sum is not known when a part of it is not.
const SUMS: &str = "coalesce(sum(input), 0), coalesce(sum(cached), 0), coalesce(sum(output), 0), \
     CASE WHEN count(*) = count(usd) THEN coalesce(sum(usd), 0.0) END";

fn spend(row: &Row, from: usize) -> rusqlite::Result<Spend> {
    Ok(Spend {
        input: row.get(from)?,
        cached: row.get(from + 1)?,
        output: row.get(from + 2)?,
        usd: row.get(from + 3)?,
    })
}

fn job(line: &Connection, id: i64) -> rusqlite::Result<Option<Job>> {
    let ask = format!("SELECT {SUMS} FROM costs WHERE job = ?1");
    let spend = line
        .prepare_cached(&ask)?
        .query_row([id], |row| spend(row, 0))?;
    line.prepare_cached(
        "SELECT project, text, state, trust, budget, created FROM jobs WHERE id = ?1",
    )?
    .query_row([id], |row| {
        Ok(Job {
            id: format!("j{id}"),
            project: row.get(0)?,
            text: row.get(1)?,
            state: read_word(row.get(2)?)?,
            trust: read_word(row.get(3)?)?,
            budget: row.get(4)?,
            spend,
            created: row.get(5)?,
        })
    })
    .optional()
}

fn write(deed: &Transaction, job: i64, told: &Told) -> Result<()> {
    if let EventBody::Output { text, .. } = &told.body {
        let printed = deed
            .prepare_cached("UPDATE jobs SET printed = printed + ?2 WHERE id = ?1 AND printed < ?3")
            .and_then(|mut ask| ask.execute(params![job, text.len(), MOST_PRINTED]))
            .map_err(broken)?;
        if printed == 0 {
            return Ok(());
        }
    }
    let body = text(&told.body)?;
    deed.prepare_cached("INSERT INTO events (job, agent, at, body) VALUES (?1, ?2, ?3, ?4)")
        .and_then(|mut ask| ask.execute(params![job, told.agent, told.at, body]))
        .map_err(broken)?;
    match &told.body {
        EventBody::Job { job: about } => {
            let (state, trust) = (word(&about.state)?, word(&about.trust)?);
            deed.prepare_cached(
                "UPDATE jobs SET state = ?2, trust = ?3, budget = ?4, changed = ?5 WHERE id = ?1",
            )
            .and_then(|mut ask| ask.execute(params![job, state, trust, about.budget, told.at]))
            .map_err(broken)?;
        }
        EventBody::Step { step } => {
            let (state, body) = (word(&step.state)?, text(step)?);
            deed.prepare_cached(
                "INSERT INTO steps (job, agent, n, at, state, body) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                 ON CONFLICT DO UPDATE SET state = excluded.state, body = excluded.body",
            )
            .and_then(|mut ask| {
                let agent = told.agent.as_deref().unwrap_or_default();
                ask.execute(params![job, agent, step.n, told.at, state, body])
            })
            .map_err(broken)?;
        }
        _ => {}
    }
    Ok(())
}

/// Takes the lock. One that is not free may be so in a moment: on Unix a program that was started right when the last
/// server ended has a copy of it until it runs, and a server that was told to stop may still be at it.
fn is_free(lock: &File) -> io::Result<bool> {
    let begun = Instant::now();
    loop {
        match lock.try_lock() {
            Ok(()) => return Ok(true),
            Err(fs::TryLockError::WouldBlock) if begun.elapsed() < PATIENCE => {
                thread::sleep(Duration::from_millis(50));
            }
            Err(fs::TryLockError::WouldBlock) => return Ok(false),
            Err(fs::TryLockError::Error(error)) => return Err(error),
        }
    }
}

impl Store {
    /// Opens the file in `folder`, or makes it, and brings it to the structure of today.
    pub fn open(folder: &Path) -> Result<Self> {
        fs::create_dir_all(folder)?;
        let lock = File::options()
            .create(true)
            .truncate(false)
            .write(true)
            .open(folder.join("jobs.lock"))?;
        let mine = is_free(&lock)?;
        let file = folder.join(FILE);
        let mut line = Connection::open(&file).map_err(broken)?;
        line.busy_timeout(Duration::from_secs(5)).map_err(broken)?;
        // Killing the program loses nothing in this mode. When the power goes, the last moment may be missing, but the file stays whole.
        for (name, value) in [
            ("journal_mode", "WAL"),
            ("synchronous", "NORMAL"),
            ("foreign_keys", "ON"),
        ] {
            line.pragma_update_and_check(None, name, value, |_| Ok(()))
                .or_else(|error| match error {
                    rusqlite::Error::QueryReturnedNoRows => Ok(()),
                    error => Err(error),
                })
                .map_err(broken)?;
        }
        tables::raise(&mut line, &file, tables::STEPS)?;
        Ok(Self {
            line: Mutex::new(line),
            _lock: lock,
            mine,
        })
    }

    /// Whether this is the server that works on the jobs. Another one can look, and nothing more.
    pub fn is_mine(&self) -> bool {
        self.mine
    }

    fn line(&self) -> MutexGuard<'_, Connection> {
        self.line.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn change<T>(&self, how: impl FnOnce(&Transaction) -> Result<T>) -> Result<T> {
        if !self.mine {
            return Err(ApiError::new(
                ErrorCode::NotNow,
                "Another Floor Six is working on the jobs.",
            ));
        }
        let mut line = self.line();
        let deed = line.transaction().map_err(broken)?;
        let given = how(&deed)?;
        deed.commit().map_err(broken)?;
        Ok(given)
    }

    /// A new job, which begins with its plan, and the event that says so.
    pub fn new_job(&self, wanted: &NewJob, at: u64) -> Result<Job> {
        self.change(|deed| {
            deed.execute(
                "INSERT INTO jobs (project, text, state, trust, budget, files, created, changed) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
                params![
                    wanted.project,
                    wanted.text,
                    word(&JobState::Planning)?,
                    word(&wanted.trust)?,
                    wanted.budget,
                    text(&wanted.files)?,
                    at
                ],
            )
            .map_err(broken)?;
            let id = deed.last_insert_rowid();
            let made = job(deed, id).map_err(broken)?.ok_or_else(none)?;
            let body = EventBody::Job { job: made.clone() };
            write(deed, id, &Told { agent: None, at, body })?;
            Ok(made)
        })
    }

    /// Writes down what happened in a job, and what follows from it: its state, or the state of a step.
    pub fn tell(&self, id: &str, told: &Told) -> Result<()> {
        let id = number(id).ok_or_else(none)?;
        self.change(|deed| {
            let there = deed
                .prepare_cached("SELECT 1 FROM jobs WHERE id = ?1")
                .and_then(|mut ask| ask.exists([id]))
                .map_err(broken)?;
            if there {
                write(deed, id, told)
            } else {
                Err(none())
            }
        })
    }

    /// One answer of a model. Gives back what the job has cost by now.
    pub fn pay(&self, id: &str, agent: &str, model: &str, cost: &Spend, at: u64) -> Result<Spend> {
        let id = number(id).ok_or_else(none)?;
        self.change(|deed| {
            let paid = deed
                .execute(
                    "INSERT INTO costs (job, agent, model, at, input, cached, output, usd)
                     SELECT id, ?2, ?3, ?4, ?5, ?6, ?7, ?8 FROM jobs WHERE id = ?1",
                    params![
                        id,
                        agent,
                        model,
                        at,
                        cost.input,
                        cost.cached,
                        cost.output,
                        cost.usd
                    ],
                )
                .map_err(broken)?;
            if paid == 0 {
                return Err(none());
            }
            Ok(job(deed, id).map_err(broken)?.ok_or_else(none)?.spend)
        })
    }

    pub fn job(&self, id: &str) -> Result<Job> {
        let id = number(id).ok_or_else(none)?;
        job(&self.line(), id).map_err(broken)?.ok_or_else(none)
    }

    /// Newest first.
    pub fn jobs(&self) -> Result<Vec<Job>> {
        let line = self.line();
        let ask = || -> rusqlite::Result<Vec<Job>> {
            let mut ids = line.prepare_cached("SELECT id FROM jobs ORDER BY id DESC")?;
            let ids: Vec<i64> = ids
                .query_map([], |row| row.get(0))?
                .collect::<rusqlite::Result<_>>()?;
            let all: Vec<_> = ids
                .into_iter()
                .map(|id| job(&line, id))
                .collect::<rusqlite::Result<_>>()?;
            Ok(all.into_iter().flatten().collect())
        };
        ask().map_err(broken)
    }

    /// The files that the person pointed at.
    pub fn files(&self, id: &str) -> Result<Vec<String>> {
        let id = number(id).ok_or_else(none)?;
        let files = self
            .line()
            .query_row("SELECT files FROM jobs WHERE id = ?1", [id], |row| {
                read(&row.get::<_, String>(0)?)
            })
            .optional();
        files.map_err(broken)?.ok_or_else(none)
    }

    /// Everything that happened in a job, in order.
    pub fn events(&self, id: &str) -> Result<Vec<Told>> {
        let id = number(id).ok_or_else(none)?;
        let line = self.line();
        let ask = || {
            line.prepare_cached("SELECT agent, at, body FROM events WHERE job = ?1 ORDER BY n")?
                .query_map([id], |row| {
                    Ok(Told {
                        agent: row.get(0)?,
                        at: row.get(1)?,
                        body: read(&row.get::<_, String>(2)?)?,
                    })
                })?
                .collect::<rusqlite::Result<Vec<_>>>()
        };
        ask().map_err(broken)
    }

    /// The steps of one agent as they are now, in order.
    pub fn steps(&self, id: &str, agent: &str) -> Result<Vec<Step>> {
        let id = number(id).ok_or_else(none)?;
        let line = self.line();
        let ask = || {
            line.prepare_cached("SELECT body FROM steps WHERE job = ?1 AND agent = ?2 ORDER BY n")?
                .query_map(params![id, agent], |row| read(&row.get::<_, String>(0)?))?
                .collect::<rusqlite::Result<Vec<_>>>()
        };
        ask().map_err(broken)
    }

    /// What one agent has cost in a job, or all jobs together since a moment.
    pub fn spent_by(&self, id: &str, agent: &str) -> Result<Spend> {
        let id = number(id).ok_or_else(none)?;
        let ask = format!("SELECT {SUMS} FROM costs WHERE job = ?1 AND agent = ?2");
        self.line()
            .query_row(&ask, params![id, agent], |row| spend(row, 0))
            .map_err(broken)
    }

    /// One answer of a model that belongs to no job. It counts for the day.
    pub fn pay_aside(&self, model: &str, cost: &Spend, at: u64) -> Result<()> {
        self.change(|deed| {
            let row = params![model, at, cost.input, cost.cached, cost.output, cost.usd];
            deed.execute(
                "INSERT INTO asides (model, at, input, cached, output, usd) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                row,
            )
            .map_err(broken)?;
            Ok(())
        })
    }

    pub fn spent_since(&self, at: u64) -> Result<Spend> {
        let ask = format!(
            "SELECT {SUMS} FROM (SELECT input, cached, output, usd FROM costs WHERE at >= ?1 \
             UNION ALL SELECT input, cached, output, usd FROM asides WHERE at >= ?1)"
        );
        self.line()
            .query_row(&ask, [at], |row| spend(row, 0))
            .map_err(broken)
    }

    /// After a start: nobody works on what the last run left behind. A job that was busy waits, its agents wait too, and a
    /// command or a step that was going on did not get to its end. Written down as events, so the page sees it the same way.
    /// Gives back the jobs that this happened to.
    pub fn wake(&self, at: u64) -> Result<Vec<Job>> {
        let mut woken = Vec::new();
        if !self.mine {
            return Ok(woken);
        }
        for mut about in self.jobs()? {
            if !matches!(
                about.state,
                JobState::Planning | JobState::Working | JobState::Merging
            ) {
                continue;
            }
            let mut after = left_open(self.events(&about.id)?, at);
            about.state = JobState::Paused;
            let body = EventBody::Job { job: about.clone() };
            after.push(Told {
                agent: None,
                at,
                body,
            });
            let id = number(&about.id).ok_or_else(none)?;
            // All of it or nothing, or a second crash would leave a job that looks awake.
            self.change(|deed| after.iter().try_for_each(|told| write(deed, id, told)))?;
            woken.push(about);
        }
        Ok(woken)
    }
}

/// The events that close what is still open at the end of `events`.
fn left_open(events: Vec<Told>, at: u64) -> Vec<Told> {
    // The last version of everything that has versions.
    let mut last: HashMap<(Option<String>, String), (usize, Told)> = HashMap::new();
    for (n, told) in events.into_iter().enumerate() {
        let name = match &told.body {
            EventBody::Agent { agent } => format!("agent {}", agent.id),
            EventBody::Run { run } => format!("run {}", run.id),
            EventBody::Step { step } => format!("step {}", step.n),
            EventBody::Merge { merge } => format!("merge {}", merge.part),
            _ => continue,
        };
        let first = last
            .get(&(told.agent.clone(), name.clone()))
            .map_or(n, |(first, _)| *first);
        last.insert((told.agent.clone(), name), (first, told));
    }
    let mut last: Vec<_> = last.into_values().collect();
    last.sort_by_key(|(n, _)| *n);
    last.into_iter()
        .filter_map(|(_, mut told)| {
            let open = match &mut told.body {
                EventBody::Agent { agent } => {
                    let busy = matches!(
                        agent.state,
                        AgentState::Waiting
                            | AgentState::Thinking
                            | AgentState::Working
                            | AgentState::Asking
                    );
                    agent.state = AgentState::Paused;
                    busy
                }
                EventBody::Run { run } => {
                    std::mem::replace(&mut run.state, RunState::Stopped) == RunState::Running
                }
                EventBody::Step { step } => {
                    std::mem::replace(&mut step.state, StepState::Failed) == StepState::Running
                }
                // It is done again from the start, so it says neither clean nor conflict.
                EventBody::Merge { merge } => {
                    return (merge.state == MergeState::Running).then(|| Told {
                        body: EventBody::Trouble {
                            code: ErrorCode::NotNow,
                            message: "Putting the work together was interrupted.".into(),
                            retry_in: None,
                        },
                        agent: told.agent,
                        at,
                    });
                }
                _ => false,
            };
            told.at = at;
            open.then_some(told)
        })
        .collect()
}

#[cfg(test)]
mod tests;
