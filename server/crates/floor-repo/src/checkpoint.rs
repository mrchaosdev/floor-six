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
/// The files get the very bytes they had. See [`Changes::exactly`] for the one case in which only the text is the same.
pub fn go_back(floors: &Floors, floor: &Floor, tree: &str, keep: &Path) -> Result<Vec<String>> {
    let changes = Changes::between(floor, &floors.snapshot(floor)?, tree)?.exactly();
    changes.apply(&Root::new(&floors.folder(floor))?, None, keep)
}

/// The same for work that is in the draft already: what `floor` changed since `tree` goes out of it, and what others did
/// stays, with the line endings that the draft has. When somebody went on in the same lines, nothing changes at all.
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
    use std::{collections::BTreeMap, fs};

    /// All files of a folder, without git.
    fn everything(dir: &Path) -> BTreeMap<String, Vec<u8>> {
        fn walk(top: &Path, dir: &Path, all: &mut BTreeMap<String, Vec<u8>>) {
            for entry in fs::read_dir(dir).unwrap() {
                let path = entry.unwrap().path();
                if path.file_name().is_some_and(|name| name == ".git") {
                    continue;
                }
                if path.is_dir() {
                    walk(top, &path, all);
                } else {
                    let name = path.strip_prefix(top).unwrap().to_string_lossy();
                    all.insert(name.replace('\\', "/"), fs::read(&path).unwrap());
                }
            }
        }
        let mut all = BTreeMap::new();
        walk(dir, dir, &mut all);
        all
    }

    /// The sample with these line endings, whatever git made of it when it was checked out here.
    fn shop(dir: &Path, ends: &str, converts: bool) {
        repo(dir);
        git(
            dir,
            &[
                "config",
                "core.autocrlf",
                if converts { "true" } else { "false" },
            ],
        );
        sample(dir);
        for (path, bytes) in everything(dir) {
            if let Ok(text) = String::from_utf8(bytes) {
                let text = text.replace("\r\n", "\n").replace('\n', ends);
                fs::write(dir.join(path), text).unwrap();
            }
        }
        commit_all(dir, "Open the shop");
    }

    const WAYS: [(&str, bool); 4] = [("\n", false), ("\r\n", false), ("\r\n", true), ("\n", true)];

    #[test]
    fn every_checkpoint_can_be_reached_and_only_this_work_goes_back() {
        for (ends, converts) in WAYS {
            let all = tempfile::tempdir().unwrap();
            let dir = all.path().join("shop");
            shop(&dir, ends, converts);
            let before = everything(&dir);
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

            // An agent writes `\n` whatever the file has, so there are both kinds in it.
            let old = read(&teo, "src/tax.js");
            let mut trees = Vec::new();
            for n in 1..=3 {
                let tree = floors.snapshot(&teo).unwrap();
                trees.push((tree, everything(&floors.folder(&teo))));
                write(&teo, "src/tax.js", &format!("{old}// {n}\n"));
                write(&teo, &format!("src/new{n}.js"), "x\n");
            }
            let last = floors.snapshot(&teo).unwrap();
            write(&tun, "src/money.js", "export const money = 1;\n");
            for (n, work) in [(1, &teo), (2, &tun)] {
                let merged = merge(&floors, &draft, work, &keep(n)).unwrap();
                assert!(matches!(merged, Merged::Clean { .. }));
            }

            // In the draft: the work of the other one stays, and a file has the endings that it had there.
            let end = if old.contains("\r\n") { "\r\n" } else { "\n" };
            take_back(&floors, &teo, &trees[1].0, &draft, &keep(3)).unwrap();
            assert_eq!(read(&draft, "src/tax.js"), format!("{old}// 1{end}"));
            assert!(read(&draft, "src/money.js").contains("money = 1"));
            assert!(
                read(&draft, "src/new2.js").is_empty() && !read(&draft, "src/new1.js").is_empty()
            );
            forward(&floors, &draft, &keep(3)).unwrap();
            assert!(read(&draft, "src/tax.js").ends_with(&format!("// 3{end}")));

            // On its own floor, to any of them, one after the other.
            for (n, (tree, files)) in trees.iter().enumerate().rev() {
                go_back(&floors, &teo, tree, &keep(10 + n as u32)).unwrap();
                assert_eq!(floors.snapshot(&teo).unwrap(), *tree);
                let now = everything(&floors.folder(&teo));
                if converts {
                    // Git kept only one kind of ending, so what is sure is the text.
                    assert_eq!(texts(&now), texts(files));
                } else {
                    assert!(now == *files, "{ends:?} {n}");
                }
            }
            assert_eq!(read(&teo, "src/tax.js"), old);
            assert_ne!(floors.snapshot(&teo).unwrap(), last);
            assert_eq!(git(&dir, &["status", "--porcelain"]), "");
            assert!(everything(&dir) == before);
        }
    }

    fn texts(files: &BTreeMap<String, Vec<u8>>) -> BTreeMap<&str, String> {
        let text = |bytes: &[u8]| String::from_utf8_lossy(bytes).replace("\r\n", "\n");
        files
            .iter()
            .map(|(path, bytes)| (path.as_str(), text(bytes)))
            .collect()
    }

    /// Everything that can happen to a file, there and back again.
    #[test]
    fn renamed_deleted_and_new_files_go_back_as_well() {
        for (ends, converts) in WAYS {
            let all = tempfile::tempdir().unwrap();
            let dir = all.path().join("cửa hàng");
            shop(&dir, ends, converts);
            // Of the person, and in no commit.
            fs::write(dir.join("chưa thêm.txt"), format!("một{ends}hai{ends}")).unwrap();
            fs::write(dir.join("logo.bin"), b"\x00\r\n\x01\n").unwrap();
            let mine = everything(&dir);
            let floors = Floors::new(&all.path().join("data"));
            let start = Start::now(&Root::new(&dir).unwrap()).unwrap();
            let teo = floors.make(&start, "j1", "teo").unwrap();
            let tun = floors.make(&start, "j1", "tun").unwrap();
            let folder = floors.folder(&teo);
            let files = everything(&folder);
            let first = floors.snapshot(&teo).unwrap();

            fs::rename(folder.join("src/tax.js"), folder.join("src/thuế.js")).unwrap();
            fs::remove_file(folder.join("README.md")).unwrap();
            fs::remove_file(folder.join("chưa thêm.txt")).unwrap();
            fs::write(folder.join("logo.bin"), b"\x00\x02").unwrap();
            // All of it anew, with the other line endings.
            let money = fs::read_to_string(folder.join("src/money.js")).unwrap();
            let money = money.replace("\r\n", "\n") + "// more\n";
            let other = if ends == "\n" { "\r\n" } else { "\n" };
            fs::write(folder.join("src/money.js"), money.replace('\n', other)).unwrap();
            fs::create_dir(folder.join("deep")).unwrap();
            fs::write(folder.join("deep/new.js"), format!("a{ends}")).unwrap();
            let changed = everything(&folder);
            let second = floors.snapshot(&teo).unwrap();

            // Back, forward again, and back.
            for (n, (tree, wanted)) in [(&first, &files), (&second, &changed), (&first, &files)]
                .into_iter()
                .enumerate()
            {
                go_back(&floors, &teo, tree, &all.path().join(n.to_string())).unwrap();
                let now = everything(&folder);
                if converts {
                    assert_eq!(texts(&now), texts(wanted));
                } else {
                    assert!(now == *wanted, "{ends:?} {converts} {n}");
                }
            }
            assert!(everything(&floors.folder(&tun)) == files);
            assert!(everything(&dir) == mine);
        }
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
