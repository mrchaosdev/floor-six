//! How an agent changes files: only in its own folder, and only what it has really seen. A passage that is not there,
//! or is there twice, is an error and never a guess.

use crate::policy::is_secret;
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, FileState, SaveFile},
};
use floor_repo::{
    files,
    root::{Root, clean},
    worktree::{Floor, Floors},
    write,
};

/// The folder of one agent. It can only be made from a floor, so the project of the person never gets here by mistake.
#[derive(Debug, Clone)]
pub struct Own(Root);

impl Own {
    pub fn new(floors: &Floors, floor: &Floor) -> Result<Self> {
        Root::new(&floors.folder(floor)).map(Self)
    }

    pub fn root(&self) -> &Root {
        &self.0
    }

    fn path(&self, path: &str) -> Result<String> {
        let path = clean(path)?;
        if is_secret(&path) {
            return Err(ApiError::new(
                ErrorCode::NotAllowed,
                "That file may hold keys, so agents do not touch it.",
            ));
        }
        Ok(path)
    }

    /// Puts `new` where `old` is. Gives back the path as the page writes it.
    pub fn replace(&self, path: &str, old: &str, new: &str) -> Result<String> {
        let path = self.path(path)?;
        let file = files::read(&self.0, &path)?;
        let (FileState::Text, Some(text)) = (file.state, file.text) else {
            return Err(ApiError::new(ErrorCode::NotText, "That file is not text."));
        };
        let unify = |text: &str| text.replace("\r\n", "\n");
        let (old, new) = (unify(old), unify(new));
        let wrong = |why: &str| Err(ApiError::new(ErrorCode::BadRequest, why));
        if old.is_empty() {
            return wrong("Say which passage should change.");
        }
        if old == new {
            return wrong("The new passage is the same as the old one.");
        }
        let Some(at) = text.find(&old) else {
            return Err(ApiError::new(
                ErrorCode::Changed,
                "That passage is not in the file. Read the file again and copy it exactly, without the line numbers.",
            ));
        };
        // From the next letter on, so that two that overlap count as two.
        let next = at + old.chars().next().map_or(1, char::len_utf8);
        if text[next..].contains(&old) {
            return wrong("That passage is there more than once. Take more lines around it.");
        }
        let text = [&text[..at], &new, &text[at + old.len()..]].concat();
        let wanted = SaveFile {
            path,
            text,
            stamp: Some(file.stamp),
        };
        Ok(write::save(&self.0, &wanted)?.path)
    }

    /// A new file. One that is there already is left as it is.
    pub fn create(&self, path: &str, text: &str) -> Result<String> {
        let wanted = SaveFile {
            path: self.path(path)?,
            text: text.into(),
            stamp: None,
        };
        write::save(&self.0, &wanted)
            .map(|saved| saved.path)
            .map_err(|error| match error.code {
                ErrorCode::Exists => ApiError::new(
                    ErrorCode::Exists,
                    "There is a file of that name. Change it with edit.",
                ),
                _ => error,
            })
    }

    /// One file, not a folder. It is still in git and in the project of the person.
    pub fn remove(&self, path: &str) -> Result<String> {
        let path = self.path(path)?;
        let place = self.0.place(&path)?;
        let about = std::fs::symlink_metadata(&place)?;
        if about.is_dir() {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "That is a folder. Remove its files one by one.",
            ));
        }
        std::fs::remove_file(place)?;
        Ok(path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use floor_repo::worktree::Start;
    use std::{fs, path::Path, process::Command};
    use tempfile::TempDir;

    fn floor() -> (TempDir, Own) {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("dự án");
        fs::create_dir_all(dir.join("src")).unwrap();
        fs::write(dir.join("src/a.js"), "one\r\ntwo\r\ntwo\r\naaa\r\n").unwrap();
        fs::write(dir.join("logo.png"), b"\x00\x01").unwrap();
        fs::write(dir.join("server.key"), "key").unwrap();
        let git = |args: &[&str]| {
            let done = Command::new("git").args(args).current_dir(&dir).output();
            assert!(done.unwrap().status.success());
        };
        git(&["init", "-q"]);
        git(&["config", "core.autocrlf", "false"]);
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&Root::new(&dir).unwrap()).unwrap();
        let own = Own::new(&floors, &floors.make(&start, "j1", "teo").unwrap()).unwrap();
        (all, own)
    }

    fn there(own: &Own, path: &str) -> String {
        fs::read_to_string(own.root().dir().join(path)).unwrap()
    }

    #[test]
    fn a_passage_changes_and_the_rest_stays_as_it_was() {
        let (all, own) = floor();
        assert_eq!(
            own.replace("./src/a.js", "one\ntwo", "1\n2\n3").unwrap(),
            "src/a.js"
        );
        assert_eq!(there(&own, "src/a.js"), "1\r\n2\r\n3\r\ntwo\r\naaa\r\n");
        own.create("src/new/b.js", "b\n").unwrap();
        assert_eq!(there(&own, "src/new/b.js"), "b\n");
        own.remove("src/new/b.js").unwrap();
        assert!(!own.root().dir().join("src/new/b.js").exists());
        // The files of the person did not notice.
        let mine = fs::read_to_string(all.path().join("dự án/src/a.js")).unwrap();
        assert!(mine.starts_with("one\r\n"));
    }

    #[test]
    fn what_does_not_fit_changes_nothing() {
        let (_all, own) = floor();
        for (path, old, code) in [
            ("src/a.js", "three", ErrorCode::Changed),
            ("src/a.js", "two", ErrorCode::BadRequest),
            // Overlapping counts too.
            ("src/a.js", "aa", ErrorCode::BadRequest),
            ("src/a.js", "", ErrorCode::BadRequest),
            ("src/a.js", "x", ErrorCode::Changed),
            ("logo.png", "x", ErrorCode::NotText),
            ("server.key", "key", ErrorCode::NotAllowed),
            ("src/none.js", "x", ErrorCode::NotFound),
            ("../dự án/src/a.js", "one", ErrorCode::Outside),
            (".git", "gitdir", ErrorCode::NotAllowed),
        ] {
            let error = own.replace(path, old, "y").unwrap_err();
            assert_eq!(error.code, code, "{path} {old}");
        }
        assert!(own.replace("src/a.js", "one", "one").is_err());
        assert_eq!(
            own.create("src/a.js", "x").unwrap_err().code,
            ErrorCode::Exists
        );
        for path in ["../x", "/x", ".git/hooks/x", "a/../../x", ".env"] {
            assert!(own.create(path, "x").is_err(), "{path}");
        }
        for path in [".git", "src", "..", "none"] {
            assert!(own.remove(path).is_err(), "{path}");
        }
        assert_eq!(there(&own, "src/a.js"), "one\r\ntwo\r\ntwo\r\naaa\r\n");
        assert!(Path::new(&own.root().dir().join(".git")).is_file());
    }
}
