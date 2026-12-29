//! The structure of the database, and how an older one becomes the one of today.

use crate::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use rusqlite::{Connection, TransactionBehavior};
use std::path::Path;

/// Every version is the one before plus one of these. A step that was ever on somebody's computer is never changed: add another one.
pub const STEPS: &[&str] = &[
    "
    CREATE TABLE jobs (
        -- Never given away twice, so that an old address never leads to another job.
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project TEXT NOT NULL,
        text TEXT NOT NULL,
        state TEXT NOT NULL,
        trust TEXT NOT NULL,
        budget REAL,
        files TEXT NOT NULL,
        created INTEGER NOT NULL,
        changed INTEGER NOT NULL,
        printed INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    -- What happened, in order. The state of a job is what you get by playing these.
    CREATE TABLE events (
        n INTEGER PRIMARY KEY AUTOINCREMENT,
        job INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        agent TEXT,
        at INTEGER NOT NULL,
        body TEXT NOT NULL
    ) STRICT;
    CREATE INDEX events_of_a_job ON events(job, n);
    -- The last version of every step.
    CREATE TABLE steps (
        job INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        agent TEXT NOT NULL,
        n INTEGER NOT NULL,
        at INTEGER NOT NULL,
        state TEXT NOT NULL,
        body TEXT NOT NULL,
        PRIMARY KEY (job, agent, n)
    ) STRICT, WITHOUT ROWID;
    -- One line for every answer of a model.
    CREATE TABLE costs (
        n INTEGER PRIMARY KEY AUTOINCREMENT,
        job INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        agent TEXT NOT NULL,
        model TEXT NOT NULL,
        at INTEGER NOT NULL,
        input INTEGER NOT NULL,
        cached INTEGER NOT NULL,
        output INTEGER NOT NULL,
        usd REAL
    ) STRICT;
    CREATE INDEX costs_of_a_job ON costs(job);
    CREATE INDEX costs_by_time ON costs(at);
",
    "
    -- Answers of a model that belong to no job.
    CREATE TABLE asides (
        n INTEGER PRIMARY KEY AUTOINCREMENT,
        model TEXT NOT NULL,
        at INTEGER NOT NULL,
        input INTEGER NOT NULL,
        cached INTEGER NOT NULL,
        output INTEGER NOT NULL,
        usd REAL
    ) STRICT;
    CREATE INDEX asides_by_time ON asides(at);
",
];

pub(super) fn broken(error: rusqlite::Error) -> ApiError {
    ApiError::new(ErrorCode::Internal, "The list of jobs could not be used.").with(error)
}

fn version(line: &Connection) -> rusqlite::Result<usize> {
    line.query_row("PRAGMA user_version", [], |row| row.get(0))
}

/// Brings `line` to the version of `steps`. Each step happens completely or not at all. Before the first one, a database that
/// already holds something is copied to `<file>.v<number>`.
pub fn raise(line: &mut Connection, file: &Path, steps: &[&str]) -> Result<()> {
    let before = version(line).map_err(broken)?;
    if before > steps.len() {
        return Err(ApiError::new(
            ErrorCode::Internal,
            "The list of jobs was made by a newer Floor Six, so this one leaves it alone.",
        ));
    }
    if before > 0 && before < steps.len() {
        let mut copy = file.as_os_str().to_owned();
        copy.push(format!(".v{before}"));
        // From an attempt that did not get to the end: the original is still as it was.
        let _ = std::fs::remove_file(&copy);
        line.execute("VACUUM INTO ?1", [copy.to_string_lossy()])
            .map_err(broken)?;
    }
    for (n, step) in steps.iter().enumerate().skip(before) {
        // Another server may be doing the same at this moment.
        let deed = line
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(broken)?;
        if version(&deed).map_err(broken)? == n {
            deed.execute_batch(step).map_err(broken)?;
            deed.pragma_update(None, "user_version", n + 1)
                .map_err(broken)?;
        }
        deed.commit().map_err(broken)?;
    }
    Ok(())
}
