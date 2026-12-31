//! `3am --leave`: takes away what 3AM put on this computer outside of its own program, for whoever does not want it any
//! more. What a person may still miss goes to the bin of the computer and not for good.

use crate::{http::forget_keys, safe::Safe};
use floor_core::{
    store::Store,
    wire::{ApiError, ErrorCode},
};
use floor_repo::write::Bin;
use std::{fs, path::Path};

/// All that is ever in our folder, apart from `sandbox`. Only these go: somebody may have named a folder with other
/// things in it.
const OURS: &[&str] = &[
    "code.json",
    "crew.json",
    "floors",
    "jobs.db",
    "jobs.db-shm",
    "jobs.db-wal",
    "jobs.lock",
    "limit.json",
    "logs",
    "own.json",
    "pace.json",
    "practice",
    "projects.json",
    "rules",
    "work",
];

/// What the computer itself puts into a folder that somebody looked at. Nobody misses it.
const OF_THE_SYSTEM: &[&str] = &[".DS_Store", "Thumbs.db", "desktop.ini"];

/// Whether nobody works with this folder right now. A file that does not open any more holds nobody up.
pub fn is_free(data: &Path) -> bool {
    !data.join("jobs.db").exists() || Store::open(data).map_or(true, |store| store.is_mine())
}

/// Forgets the keys and throws our things into the bin. Goes on when one of them does not go, and says which.
pub fn leave(data: &Path, safe: &dyn Safe, bin: &dyn Bin) -> Vec<String> {
    let mut left = Vec::new();
    // First, because the name of one of the keys stands in a file.
    if let Err(error) = forget_keys(data, safe) {
        left.push(format!("The keys that were remembered: {error}"));
        return left;
    }
    for name in OURS {
        let path = data.join(name);
        if fs::symlink_metadata(&path).is_ok()
            && let Err(error) = bin.throw(&path)
        {
            left.push(format!("{}: {error}", path.display()));
        }
    }
    if !left.is_empty() || !data.is_dir() {
        return left;
    }
    let others = || -> Vec<String> {
        let entries = fs::read_dir(data).into_iter().flatten().flatten();
        let names = entries.map(|entry| entry.file_name().to_string_lossy().into_owned());
        names.collect()
    };
    if others()
        .iter()
        .all(|name| OF_THE_SYSTEM.contains(&name.as_str()))
    {
        for name in others() {
            let _ = fs::remove_file(data.join(name));
        }
    }
    // Only when it is empty.
    if let Err(error) = fs::remove_dir(data) {
        let mut others = others();
        others.sort();
        others.truncate(5);
        left.push(if others.is_empty() {
            format!("{}: {error}", data.display())
        } else {
            format!(
                "{}: there is something else in it: {}",
                data.display(),
                others.join(", ")
            )
        });
    }
    left
}

pub fn busy() -> ApiError {
    ApiError::new(ErrorCode::NotNow, "3AM is still running. Close it first.")
}
