//! From the draft into the project of the person, and out again. Only ever called because the person pressed something.

use crate::{
    diff::{self, Changes, Pick},
    root::Root,
    worktree::{Floor, Floors},
};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use std::path::Path;

/// Everything that a floor has changed since it began.
pub fn made(floors: &Floors, floor: &Floor) -> Result<Changes> {
    Changes::between(floor, &floor.start, &floors.snapshot(floor)?)
}

/// All files of the draft, or only the ones that were picked. When one of them does not fit any more, because the
/// project moved on there, nothing goes in at all. Gives back the paths that changed.
pub fn accept(
    floors: &Floors,
    draft: &Floor,
    project: &Root,
    files: Option<&[String]>,
    keep: &Path,
) -> Result<Vec<String>> {
    if draft.project != project.dir() {
        return Err(ApiError::new(
            ErrorCode::Outside,
            "This work belongs to another project.",
        ));
    }
    if files.is_some_and(<[String]>::is_empty) {
        return Err(ApiError::new(ErrorCode::BadRequest, "No file was picked."));
    }
    let picks: Option<Vec<Pick>> = files.map(|files| {
        files
            .iter()
            .map(|path| Pick {
                path: path.clone(),
                hunks: None,
            })
            .collect()
    });
    made(floors, draft)?.apply(project, picks.as_deref(), keep)
}

pub fn undo(project: &Root, keep: &Path) -> Result<Vec<String>> {
    diff::undo(project, keep)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        merge::{Merged, merge, take_out},
        testing::{commit_all, git, put, repo, sample},
        worktree::Start,
    };
    use std::fs;

    #[test]
    fn work_comes_together_in_the_draft_and_goes_into_the_project_when_asked() {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("shop");
        repo(&dir);
        sample(&dir);
        commit_all(&dir, "Open the shop");
        let root = Root::new(&dir).unwrap();
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&root).unwrap();
        let make = |start: &Start, agent: &str| floors.make(start, "j1", agent).unwrap();
        let draft = make(&start, "draft");
        let (teo, tun, ti) = (make(&start, "teo"), make(&start, "tun"), make(&start, "ti"));
        let change = |floor: &Floor, path: &str, old: &str, new: &str| {
            let file = floors.folder(floor).join(path);
            let text = fs::read_to_string(&file).unwrap();
            assert!(text.contains(old));
            fs::write(file, text.replace(old, new)).unwrap();
        };
        change(&teo, "src/receipt.js", "\"Discount\"", "\"Coupons\"");
        change(&tun, "src/tax.js", "Math.floor", "Math.round");
        change(&ti, "src/receipt.js", "\"Discount\"", "\"Rebate\"");
        change(&ti, "src/money.js", "1250", "1251");
        let keep = |n: u32| all.path().join(format!("keep/{n}"));
        let Merged::Clean { paths, .. } = merge(&floors, &draft, &teo, &keep(1)).unwrap() else {
            panic!()
        };
        assert_eq!(paths, ["src/receipt.js"]);
        let Merged::Clean { tree, .. } = merge(&floors, &draft, &tun, &keep(2)).unwrap() else {
            panic!()
        };
        // It says which file, and leaves the draft alone, also the file that would have fitted.
        let clash = merge(&floors, &draft, &ti, &keep(3)).unwrap();
        assert_eq!(clash, Merged::Conflict(vec!["src/receipt.js".into()]));
        assert_eq!(floors.snapshot(&draft).unwrap(), tree);
        // Somebody who begins now sees the work of the others, and only their own work is theirs.
        let bom = make(&Start::at(&draft, &tree).unwrap(), "bom");
        change(&bom, "src/receipt.js", "\"Coupons\"", "\"Saved\"");
        assert_eq!(made(&floors, &bom).unwrap().shown().files.len(), 1);
        assert!(matches!(
            merge(&floors, &draft, &bom, &keep(4)),
            Ok(Merged::Clean { .. })
        ));
        take_out(&floors, &draft, &keep(4)).unwrap();
        assert_eq!(floors.snapshot(&draft).unwrap(), tree);
        // Up to here nobody touched the project.
        assert_eq!(git(&dir, &["status", "--porcelain"]), "");

        let picked = ["src/tax.js".to_owned()];
        let done = accept(&floors, &draft, &root, Some(&picked), &keep(5)).unwrap();
        assert_eq!(done, picked);
        assert_eq!(git(&dir, &["status", "--porcelain"]), " M src/tax.js\n");
        undo(&root, &keep(5)).unwrap();
        assert_eq!(git(&dir, &["status", "--porcelain"]), "");
        // The project moved on in the same place: nothing goes in.
        put(&dir, "src/tax.js", "export const taxOf = () => 0;\n");
        let error = accept(&floors, &draft, &root, None, &keep(6)).unwrap_err();
        assert_eq!(error.code, ErrorCode::Changed);
        assert_eq!(git(&dir, &["status", "--porcelain"]), " M src/tax.js\n");
        assert!(accept(&floors, &draft, &root, Some(&[]), &keep(7)).is_err());
    }
}
