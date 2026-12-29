//! The folders of this computer, for choosing one with the mouse, and bringing a project here from an address.

use crate::{git, root::plain};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, Folder, Folders},
};
use std::{
    fs,
    path::{Path, PathBuf},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

/// More than anybody reads. Whoever has more types the path.
const MOST: usize = 500;
/// A drive of a network that is gone answers after half a minute, or never.
const DRIVES: Duration = Duration::from_millis(400);

/// The way the page writes a path, also on Windows.
fn written(path: &Path) -> String {
    let text = path.to_string_lossy();
    if cfg!(windows) {
        text.replace('\\', "/")
    } else {
        text.into_owned()
    }
}

fn folder(path: &Path) -> Folder {
    let whole = written(path);
    Folder {
        name: path.file_name().map_or_else(
            || whole.trim_end_matches('/').to_owned(),
            |name| name.to_string_lossy().into_owned(),
        ),
        git: path.join(".git").exists(),
        path: whole,
    }
}

/// What the system itself keeps out of sight.
fn is_hidden(entry: &fs::DirEntry) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const HIDDEN: u32 = 0x2;
        if entry
            .metadata()
            .is_ok_and(|about| about.file_attributes() & HIDDEN != 0)
        {
            return true;
        }
    }
    entry.file_name().to_string_lossy().starts_with(['.', '$'])
}

/// The folders in one folder, by name. What cannot be read is left out. Without a path: the home of the person, together
/// with the places where projects usually are.
pub fn list(path: &str) -> Result<Folders> {
    let home = std::env::home_dir();
    let wanted = path.trim();
    let here = if wanted.is_empty() {
        home.clone()
            .ok_or_else(|| ApiError::new(ErrorCode::NotFound, "There is no home folder."))?
    } else {
        PathBuf::from(wanted)
    };
    if !here.is_absolute() {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "The whole path of the folder is needed.",
        ));
    }
    let here = plain(fs::canonicalize(here)?);
    if !here.is_dir() {
        return Err(ApiError::new(ErrorCode::BadRequest, "That is a file."));
    }
    let mut inside: Vec<PathBuf> = fs::read_dir(&here)?
        .flatten()
        .filter(|entry| !is_hidden(entry))
        .map(|entry| entry.path())
        .filter(|path| path.is_dir())
        .collect();
    inside.sort_by_cached_key(|path| {
        path.file_name()
            .map(|name| name.to_string_lossy().to_lowercase())
    });
    let more = inside.len() > MOST;
    inside.truncate(MOST);
    Ok(Folders {
        path: written(&here),
        up: here.parent().map(written),
        folders: inside.iter().map(|path| folder(path)).collect(),
        more,
        places: match home {
            Some(home) if wanted.is_empty() => places(&home),
            _ => Vec::new(),
        },
    })
}

fn places(home: &Path) -> Vec<Folder> {
    let mut found = vec![folder(home)];
    for name in ["Desktop", "Documents", "Downloads"] {
        // Windows moves these into OneDrive for many people, and may leave an empty one behind.
        let there = [home.join("OneDrive").join(name), home.join(name)];
        found.extend(
            there
                .iter()
                .find(|path| path.is_dir())
                .map(|path| folder(path)),
        );
    }
    found.extend(drives());
    found
}

fn drives() -> Vec<Folder> {
    if !cfg!(windows) {
        return Vec::new();
    }
    let (say, heard) = mpsc::channel();
    for letter in 'A'..='Z' {
        let say = say.clone();
        thread::spawn(move || {
            let path = PathBuf::from(format!("{letter}:\\"));
            if path.is_dir() {
                let _ = say.send(path);
            }
        });
    }
    drop(say);
    let until = Instant::now() + DRIVES;
    let mut found = Vec::new();
    while let Ok(path) = heard.recv_timeout(until.saturating_duration_since(Instant::now())) {
        found.push(path);
    }
    found.sort();
    found.iter().map(|path| folder(path)).collect()
}

/// The name of the folder that a project from this address gets.
fn name_of(address: &str) -> Result<&str> {
    let unclear = || {
        ApiError::new(
            ErrorCode::BadRequest,
            "That is not the address of a project.",
        )
    };
    let rest = address.strip_prefix("https://").ok_or_else(unclear)?;
    let (host, path) = rest.split_once('/').ok_or_else(unclear)?;
    // Git would write a password in the address into the settings of the project.
    if host.contains('@') {
        return Err(ApiError::new(
            ErrorCode::NotAllowed,
            "There is a name or a key in the address.",
        ));
    }
    let name = path.trim_end_matches('/').rsplit('/').next();
    let name = name.map(|name| name.strip_suffix(".git").unwrap_or(name));
    name.filter(|name| {
        !host.is_empty()
            && !name.is_empty()
            && !name.starts_with(['.', '-'])
            && !name.ends_with('.')
            && name
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || "._-".contains(c))
    })
    .ok_or_else(unclear)
}

/// Brings a project from the internet into a new folder in `into`, and says where it is.
pub fn copy(address: &str, into: &str) -> Result<PathBuf> {
    let address = address.trim();
    let name = name_of(address)?;
    let into = Path::new(into);
    if !into.is_absolute() {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "The whole path of the folder is needed.",
        ));
    }
    bring(address, &into.join(name), "https")
}

fn bring(address: &str, folder: &Path, over: &str) -> Result<PathBuf> {
    // Ours from here on, so it can go away again when nothing came.
    fs::create_dir(folder).map_err(|error| match error.kind() {
        std::io::ErrorKind::AlreadyExists => ApiError::new(
            ErrorCode::Exists,
            "A folder with this name is there already.",
        ),
        _ => error.into(),
    })?;
    if let Err(error) = git::copy(address, folder, over) {
        let _ = fs::remove_dir_all(folder);
        return Err(error);
    }
    Ok(folder.into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing;

    #[test]
    fn folders_are_listed_and_nothing_else() {
        let all = tempfile::tempdir().unwrap();
        testing::put(all.path(), "beta/a.txt", "");
        testing::put(all.path(), "Alpha/.git/HEAD", "");
        testing::put(all.path(), ".hidden/a.txt", "");
        testing::put(all.path(), "file.txt", "");
        let found = list(all.path().to_str().unwrap()).unwrap();
        let names: Vec<_> = found
            .folders
            .iter()
            .map(|one| (one.name.as_str(), one.git))
            .collect();
        assert_eq!(names, [("Alpha", true), ("beta", false)]);
        assert!(!found.more && found.places.is_empty());
        let inside = list(&found.folders[1].path).unwrap();
        assert_eq!(inside.up.as_ref(), Some(&found.path));
        let code = |path: &str| list(path).unwrap_err().code;
        assert_eq!(code("beta"), ErrorCode::BadRequest);
        assert_eq!(
            code(all.path().join("file.txt").to_str().unwrap()),
            ErrorCode::BadRequest
        );
        assert_eq!(
            code(all.path().join("nope").to_str().unwrap()),
            ErrorCode::NotFound
        );
    }

    #[test]
    fn without_a_path_it_begins_at_home() {
        let found = list("").unwrap();
        assert_eq!(found.places[0].name, found.path.rsplit('/').next().unwrap());
        assert!(!cfg!(windows) || found.places.iter().any(|one| one.path.ends_with(":/")));
    }

    #[test]
    fn only_addresses_of_projects_are_taken() {
        assert_eq!(
            name_of("https://github.com/a/floor-six").unwrap(),
            "floor-six"
        );
        assert_eq!(name_of("https://github.com/a/b.js.git/").unwrap(), "b.js");
        for address in [
            "",
            "http://github.com/a/b",
            "file:///etc",
            "git@github.com:a/b.git",
            "ext::sh -c x",
            "--upload-pack=x",
            "https://github.com",
            "https://github.com/",
            "https:///a",
            "https://github.com/a/..",
            "https://github.com/a/-x",
            "https://github.com/a/b?c",
            "https://github.com/a/.git",
        ] {
            assert_eq!(
                name_of(address).unwrap_err().code,
                ErrorCode::BadRequest,
                "{address}"
            );
        }
        assert_eq!(
            name_of("https://me:key@github.com/a/b").unwrap_err().code,
            ErrorCode::NotAllowed
        );
    }

    #[test]
    fn a_copy_comes_whole_or_leaves_nothing() {
        let all = tempfile::tempdir().unwrap();
        let from = all.path().join("from");
        testing::repo(&from);
        testing::put(&from, "a.txt", "a\n");
        testing::git(&from, &["add", "-A"]);
        testing::git(&from, &["commit", "-q", "-m", "one"]);
        let address = format!("file:///{}", written(&from).trim_start_matches('/'));
        let to = all.path().join("to");
        bring(&address, &to, "file").unwrap();
        assert!(to.join("a.txt").is_file());
        // What is there already stays.
        assert_eq!(
            bring(&address, &to, "file").unwrap_err().code,
            ErrorCode::Exists
        );
        assert!(to.join("a.txt").is_file());
        // Another way than the one that was meant is closed.
        let other = all.path().join("other");
        assert_eq!(
            bring(&address, &other, "https").unwrap_err().code,
            ErrorCode::GitRefused
        );
        assert!(!other.exists());
    }
}
