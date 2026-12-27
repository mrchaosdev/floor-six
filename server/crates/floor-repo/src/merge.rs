//! The draft: a floor of its own in which the work of all agents comes together, one after the other. No command runs
//! in it, so it holds what they wrote and nothing else.

use crate::{
    diff::{self, Changes},
    root::Root,
    worktree::{Floor, Floors},
};
use floor_core::problem::Result;
use std::path::Path;

#[derive(Debug, Clone, PartialEq)]
pub enum Merged {
    /// The files that changed, and all files of the draft since then as a tree of git.
    Clean { paths: Vec<String>, tree: String },
    /// These say something else in the draft than the agent saw. The draft is as it was.
    Conflict(Vec<String>),
}

/// Puts the work of one floor into the draft. `keep` is a new folder of ours for the way back.
pub fn merge(floors: &Floors, draft: &Floor, work: &Floor, keep: &Path) -> Result<Merged> {
    let root = Root::new(&floors.folder(draft))?;
    let changes = Changes::between(work, &work.start, &floors.snapshot(work)?)?;
    let clashes = changes.clashes(&root)?;
    if !clashes.is_empty() {
        return Ok(Merged::Conflict(clashes));
    }
    let paths = changes.apply(&root, None, keep)?;
    let tree = floors.snapshot(draft)?;
    Ok(Merged::Clean { paths, tree })
}

/// Takes the last work out of the draft again.
pub fn take_out(floors: &Floors, draft: &Floor, keep: &Path) -> Result<()> {
    diff::undo(&Root::new(&floors.folder(draft))?, keep).map(drop)
}
