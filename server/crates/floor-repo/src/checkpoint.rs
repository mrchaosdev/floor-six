//! The way back: the files of an agent as they were before one of its changes. A checkpoint is a tree in the store of
//! git, as [`Floors::snapshot`] makes it, so it costs next to nothing.

use crate::{
    diff::{self, Changes},
    root::Root,
    worktree::{Floor, Floors},
};
use floor_core::problem::Result;
use std::path::Path;

/// Takes out what the floor changed since `tree`, and nothing else. `keep` is a new folder of ours for the way forward.
pub fn go_back(floors: &Floors, floor: &Floor, tree: &str, keep: &Path) -> Result<Vec<String>> {
    take_back(floors, floor, tree, floor, keep)
}

/// The same for work that is in the draft already: what `floor` changed since `tree` goes out of it, and what others did
/// stays. When somebody went on in the same lines, nothing changes at all.
pub fn take_back(
    floors: &Floors,
    floor: &Floor,
    tree: &str,
    from: &Floor,
    keep: &Path,
) -> Result<Vec<String>> {
    let changes = Changes::between(floor, &floors.snapshot(floor)?, tree)?;
    changes.apply(&Root::new(&floors.folder(from))?, None, keep)
}

/// Undoes a [`take_back`].
pub fn forward(floors: &Floors, floor: &Floor, keep: &Path) -> Result<()> {
    diff::undo(&Root::new(&floors.folder(floor))?, keep).map(drop)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        merge::{Merged, merge},
        testing::{commit_all, git, repo, sample},
        worktree::Start,
    };
    use floor_core::wire::ErrorCode;
    use std::fs;

    #[test]
    fn every_checkpoint_can_be_reached_and_only_this_work_goes_back() {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("shop");
        repo(&dir);
        sample(&dir);
        commit_all(&dir, "Open the shop");
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&Root::new(&dir).unwrap()).unwrap();
        let make = |agent: &str| floors.make(&start, "j1", agent).unwrap();
        let (draft, teo, tun) = (make("draft"), make("teo"), make("tun"));
        let read = |floor: &Floor, path: &str| {
            fs::read_to_string(floors.folder(floor).join(path)).unwrap_or_default()
        };
        let write = |floor: &Floor, path: &str, text: &str| {
            fs::write(floors.folder(floor).join(path), text).unwrap();
        };
        let keep = |n: u32| all.path().join(format!("keep/{n}"));

        let old = read(&teo, "src/tax.js");
        let mut trees = Vec::new();
        for n in 1..=3 {
            trees.push(floors.snapshot(&teo).unwrap());
            write(&teo, "src/tax.js", &format!("{old}// {n}\n"));
            write(&teo, &format!("src/new{n}.js"), "x\n");
        }
        let last = floors.snapshot(&teo).unwrap();
        write(&tun, "src/money.js", "export const money = 1;\n");
        for (n, work) in [(1, &teo), (2, &tun)] {
            let merged = merge(&floors, &draft, work, &keep(n)).unwrap();
            assert!(matches!(merged, Merged::Clean { .. }));
        }

        // In the draft: the work of the other one stays.
        take_back(&floors, &teo, &trees[1], &draft, &keep(3)).unwrap();
        assert_eq!(read(&draft, "src/tax.js"), format!("{old}// 1\n"));
        assert!(read(&draft, "src/money.js").contains("money = 1"));
        assert!(read(&draft, "src/new2.js").is_empty() && !read(&draft, "src/new1.js").is_empty());
        forward(&floors, &draft, &keep(3)).unwrap();
        assert!(read(&draft, "src/tax.js").ends_with("// 3\n"));

        // On its own floor, to any of them, one after the other.
        for (n, tree) in trees.iter().enumerate().rev() {
            go_back(&floors, &teo, tree, &keep(10 + n as u32)).unwrap();
            assert_eq!(floors.snapshot(&teo).unwrap(), *tree);
        }
        assert_eq!(read(&teo, "src/tax.js"), old);
        assert_ne!(floors.snapshot(&teo).unwrap(), last);
        assert_eq!(git(&dir, &["status", "--porcelain"]), "");
    }

    #[test]
    fn what_somebody_else_built_on_stays() {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("shop");
        repo(&dir);
        sample(&dir);
        commit_all(&dir, "Open the shop");
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&Root::new(&dir).unwrap()).unwrap();
        let make = |agent: &str| floors.make(&start, "j1", agent).unwrap();
        let (draft, teo) = (make("draft"), make("teo"));
        let before = floors.snapshot(&teo).unwrap();
        fs::write(floors.folder(&teo).join("src/tax.js"), "one\n").unwrap();
        merge(&floors, &draft, &teo, &all.path().join("1")).unwrap();
        let file = floors.folder(&draft).join("src/tax.js");
        fs::write(&file, "one and more\n").unwrap();
        let keep = all.path().join("2");
        let error = take_back(&floors, &teo, &before, &draft, &keep).unwrap_err();
        assert_eq!(error.code, ErrorCode::Changed);
        assert_eq!(fs::read_to_string(file).unwrap(), "one and more\n");
    }
}
