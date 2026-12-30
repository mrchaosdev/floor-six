//! The work of an agent as a change: what is different between two trees of git, putting all or some of it into the files
//! of the person, and taking it back out. Nothing here touches the index or a branch.
//!
//! Text is compared without its line endings, because an agent often writes other ones than the file had. What goes into
//! the project keeps the endings and the encoding that the file there has.

use crate::{
    git::{self, Call},
    root::Root,
    text,
    worktree::Floor,
    write::{beside_as, replace},
};
use floor_core::{
    problem::Result,
    wire::{ApiError, Diff, DiffLine, ErrorCode, FileDiff, GitMark, Hunk, LineKind},
};
use serde::{Deserialize, Serialize};
use similar::{Algorithm, DiffOp, DiffTag, capture_diff_slices_deadline, group_diff_ops};
use std::{
    fs::{self, File},
    io::{self, Write},
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

/// Lines around a change that go along with it.
const AROUND: usize = 3;
/// How long one file may be compared. After that the answer is right, but not the shortest one.
const PATIENCE: Duration = Duration::from_secs(2);

#[derive(Debug, Clone, PartialEq)]
struct Blob {
    id: String,
    mode: u32,
}

impl Blob {
    /// Not a link and not another repository.
    fn is_file(&self) -> bool {
        self.mode & 0o170_000 == 0o100_000
    }

    fn runs(&self) -> bool {
        self.mode & 0o111 != 0
    }
}

/// Both sides with `\n` only.
#[derive(Debug, Clone)]
struct Texts {
    old: String,
    new: String,
}

#[derive(Debug, Clone)]
struct Change {
    path: String,
    from: Option<String>,
    mark: GitMark,
    old: Option<Blob>,
    new: Option<Blob>,
    /// Nothing for what cannot be shown as text.
    texts: Option<Texts>,
}

/// What is different between two trees, for the files of one project.
#[derive(Debug)]
pub struct Changes {
    top: PathBuf,
    prefix: String,
    files: Vec<Change>,
    /// Between two moments of the same folder, so its own bytes count and not the line endings of somebody else.
    exact: bool,
}

/// One file to put into the project, and which hunks of it by their place in the list. Nothing takes them all.
#[derive(Debug, Clone)]
pub struct Pick {
    pub path: String,
    pub hunks: Option<Vec<usize>>,
}

fn lines(text: &str) -> Vec<&str> {
    text.split_inclusive('\n').collect()
}

fn compare(old: &[&str], new: &[&str]) -> Vec<DiffOp> {
    capture_diff_slices_deadline(Algorithm::Myers, old, new, Some(Instant::now() + PATIENCE))
}

impl Texts {
    /// The pieces that can be picked, always in the same order for the same two texts.
    fn groups(&self) -> Vec<Vec<DiffOp>> {
        group_diff_ops(compare(&lines(&self.old), &lines(&self.new)), AROUND)
    }

    fn hunks(&self) -> Vec<Hunk> {
        let (old, new) = (lines(&self.old), lines(&self.new));
        let line = |kind, text: &str, old: Option<usize>, new: Option<usize>| DiffLine {
            kind,
            text: text.strip_suffix('\n').unwrap_or(text).into(),
            old: old.map(|n| n as u32 + 1),
            new: new.map(|n| n as u32 + 1),
        };
        let mut all = Vec::new();
        for group in self.groups() {
            let (Some(first), Some(last)) = (group.first(), group.last()) else {
                continue;
            };
            let from = (first.old_range().start, first.new_range().start);
            let to = (last.old_range().end, last.new_range().end);
            let mut inside = Vec::new();
            for op in &group {
                if op.tag() == DiffTag::Equal {
                    for (a, b) in op.old_range().zip(op.new_range()) {
                        inside.push(line(LineKind::Same, old[a], Some(a), Some(b)));
                    }
                } else {
                    let gone = op.old_range();
                    inside.extend(gone.map(|n| line(LineKind::Del, old[n], Some(n), None)));
                    let come = op.new_range();
                    inside.extend(come.map(|n| line(LineKind::Add, new[n], None, Some(n))));
                }
            }
            // As git counts: a side without lines names the line before it.
            let start = |from: usize, to: usize| from as u32 + u32::from(to > from);
            all.push(Hunk {
                old_start: start(from.0, to.0),
                old_lines: (to.0 - from.0) as u32,
                new_start: start(from.1, to.1),
                new_lines: (to.1 - from.1) as u32,
                lines: inside,
            });
        }
        all
    }

    /// `mine` with the picked hunks in it. It may have moved on elsewhere, but where a hunk goes, with the lines around
    /// it, it must still say what the agent saw. Otherwise there is nothing.
    fn put_into(&self, mine: &str, picked: Option<&[usize]>) -> Option<String> {
        let (old, new, own) = (lines(&self.old), lines(&self.new), lines(mine));
        let mut there = vec![None; old.len()];
        for op in compare(&old, &own) {
            if op.tag() == DiffTag::Equal {
                for (from, to) in op.old_range().zip(op.new_range()) {
                    there[from] = Some(to);
                }
            }
        }
        let mut out = String::with_capacity(mine.len());
        let mut done = 0;
        for (n, group) in self.groups().iter().enumerate() {
            if picked.is_some_and(|picked| !picked.contains(&n)) {
                continue;
            }
            let from = group.first()?.old_range().start;
            let to = group.last()?.old_range().end;
            let start = if from == to {
                // Only a file without a line gives nothing to hold on to.
                own.is_empty().then_some(0)?
            } else {
                there[from]?
            };
            if (from..to)
                .zip(start..)
                .any(|(line, at)| there[line] != Some(at))
            {
                return None;
            }
            out.extend(own[done..start].iter().copied());
            for op in group {
                let part = if op.tag() == DiffTag::Equal {
                    &old[op.old_range()]
                } else {
                    &new[op.new_range()]
                };
                out.extend(part.iter().copied());
            }
            done = start + (to - from);
        }
        out.extend(own[done..].iter().copied());
        Some(out)
    }
}

fn moved_on(path: &str) -> ApiError {
    ApiError::new(
        ErrorCode::Changed,
        "The project moved on since the agent began.",
    )
    .with(path)
}

impl Changes {
    /// From `from` to `to`, both trees or commits of the repository that `floor` belongs to.
    pub fn between(floor: &Floor, from: &str, to: &str) -> Result<Self> {
        let relative = format!("--relative={}", floor.prefix);
        let mut args = vec![
            "diff-tree",
            "-r",
            "-z",
            "--raw",
            "--no-abbrev",
            "--find-renames",
            "--no-ext-diff",
            "--no-textconv",
        ];
        if !floor.prefix.is_empty() {
            args.push(&relative);
        }
        args.extend([from, to, "--"]);
        let out = git::start(&Call::new(&floor.top, &args).no_hooks())?;
        let out = String::from_utf8_lossy(&out);
        let mut words = out.split('\0');
        let mut files = Vec::new();
        while let Some(head) = words.next() {
            let head: Vec<&str> = head.trim_start_matches(':').split(' ').collect();
            let ([old_mode, new_mode, old, new, letter], Some(path)) = (&head[..], words.next())
            else {
                break;
            };
            let blob = |mode: &str, id: &str| {
                let mode = u32::from_str_radix(mode, 8).unwrap_or(0);
                let id = id.to_owned();
                (mode != 0).then_some(Blob { id, mode })
            };
            let (from, path) = match letter.as_bytes().first() {
                Some(b'R' | b'C') => (Some(path), words.next().unwrap_or(path)),
                _ => (None, path),
            };
            files.push(Change {
                mark: match letter.as_bytes().first() {
                    Some(b'A') => GitMark::Added,
                    Some(b'D') => GitMark::Deleted,
                    Some(b'R') => GitMark::Renamed,
                    _ => GitMark::Changed,
                },
                path: path.into(),
                from: from.map(str::to_owned),
                old: blob(old_mode, old),
                new: blob(new_mode, new),
                texts: None,
            });
        }
        let mut changes = Self {
            top: floor.top.clone(),
            prefix: floor.prefix.clone(),
            files,
            exact: false,
        };
        changes.read()?;
        Ok(changes)
    }

    /// For putting a folder back to how it was itself: byte for byte, wherever git kept the bytes. Where the project lets
    /// git change line endings, a file with both kinds comes back with one kind.
    pub fn exactly(mut self) -> Self {
        self.exact = true;
        self
    }

    fn read(&mut self) -> Result<()> {
        let blobs = self
            .files
            .iter()
            .flat_map(|file| [&file.old, &file.new])
            .flatten()
            .filter(|blob| blob.is_file());
        let mut ids: Vec<&str> = blobs.map(|blob| blob.id.as_str()).collect();
        ids.sort_unstable();
        ids.dedup();
        let contents = git::contents(&self.top, ids)?;
        let read = |blob: &Option<Blob>| match blob {
            None => Some(String::new()),
            Some(blob) => {
                let (text, _) = text::decode(contents.get(&blob.id)?)?;
                Some(text::unify(&text))
            }
        };
        for file in &mut self.files {
            if let (Some(old), Some(new)) = (read(&file.old), read(&file.new)) {
                file.texts = Some(Texts { old, new });
            }
        }
        Ok(())
    }

    pub fn is_empty(&self) -> bool {
        self.files.is_empty()
    }

    /// For the page.
    pub fn shown(&self) -> Diff {
        let show = |file: &Change| {
            let hunks = file.texts.as_ref().map_or(Vec::new(), Texts::hunks);
            let count = |kind| {
                let lines = hunks.iter().flat_map(|hunk| &hunk.lines);
                lines.filter(|line| line.kind == kind).count() as u32
            };
            FileDiff {
                path: file.path.clone(),
                from: file.from.clone(),
                mark: file.mark.clone(),
                binary: file.texts.is_none(),
                added: count(LineKind::Add),
                removed: count(LineKind::Del),
                hunks,
            }
        };
        Diff {
            files: self.files.iter().map(show).collect(),
        }
    }

    /// A blob the way git would write it into the project, with the line endings that are usual there.
    fn as_file(&self, blob: &Blob, path: &str) -> Result<Vec<u8>> {
        let path = format!("--path={}{path}", self.prefix);
        let args = ["cat-file", "--filters", &path, &blob.id];
        git::start(&Call::new(&self.top, &args).no_hooks())
    }

    /// Whether `mine` is what the agent began with.
    fn is_old(&self, file: &Change, mine: &[u8]) -> Result<bool> {
        let Some(old) = &file.old else {
            return Ok(false);
        };
        if let Some(texts) = &file.texts
            && let Some((own, _)) = text::decode(mine)
        {
            return Ok(text::unify(&own) == texts.old);
        }
        Ok(self.as_file(old, file.from.as_deref().unwrap_or(&file.path))? == mine)
    }

    /// The new content of a file that is there on both sides.
    fn merged(&self, file: &Change, mine: &[u8], picked: Option<&[usize]>) -> Result<Vec<u8>> {
        if file.old.as_ref().map(|blob| &blob.id) == file.new.as_ref().map(|blob| &blob.id) {
            return Ok(mine.to_vec());
        }
        if self.exact
            && let (Some(old), Some(new)) = (&file.old, &file.new)
            && self.as_file(old, file.from.as_deref().unwrap_or(&file.path))? == mine
        {
            return self.as_file(new, &file.path);
        }
        if let Some(texts) = &file.texts
            && texts.old != texts.new
        {
            let (own, encoding) = text::decode(mine).ok_or_else(|| moved_on(&file.path))?;
            let new = texts
                .put_into(&text::unify(&own), picked)
                .ok_or_else(|| moved_on(&file.path))?;
            return Ok(text::encode(&text::restore(&own, &new), &encoding));
        }
        // Not text, or only the line endings are different: all of it or nothing.
        match &file.new {
            Some(new) if self.is_old(file, mine)? => self.as_file(new, &file.path),
            _ => Err(moved_on(&file.path)),
        }
    }

    /// Everything that would happen, without doing any of it.
    fn plan(&self, root: &Root, picks: Option<&[Pick]>) -> Result<Vec<Step>> {
        let mut chosen = Vec::new();
        match picks {
            None => chosen.extend(self.files.iter().map(|file| (file, None))),
            Some(picks) => {
                for pick in picks {
                    let file = self.files.iter().find(|file| file.path == pick.path);
                    let file = file.ok_or_else(|| {
                        ApiError::new(ErrorCode::NotFound, "That file was not changed.")
                            .with(&pick.path)
                    })?;
                    if chosen
                        .iter()
                        .any(|(one, _): &(&Change, _)| one.path == file.path)
                    {
                        continue;
                    }
                    chosen.push((file, pick.hunks.as_deref()));
                }
            }
        }
        let mut steps: Vec<Step> = Vec::new();
        let mut arrive = Vec::new();
        // A new file and a deleted one are one piece.
        let whole = |picked: Option<&[usize]>| picked.is_none_or(|picked| picked.contains(&0));
        // What goes away first, so that its name is free for something else.
        for (file, picked) in chosen {
            if [&file.old, &file.new]
                .into_iter()
                .flatten()
                .any(|blob| !blob.is_file())
            {
                return Err(ApiError::new(
                    ErrorCode::NotAllowed,
                    "Links and other repositories are not put into the project.",
                )
                .with(&file.path));
            }
            if let (Some(picked), Some(texts)) = (picked, &file.texts) {
                let there = texts.groups().len().max(1);
                if picked.iter().any(|n| *n >= there) {
                    let error = "That piece of the change is not there.";
                    return Err(ApiError::new(ErrorCode::BadRequest, error).with(&file.path));
                }
            }
            if (file.old.is_none() || file.new.is_none()) && !whole(picked) {
                continue;
            }
            let from = file.from.as_ref().unwrap_or(&file.path);
            let mine = content(root, from)?;
            // What a file that goes away needs to come back as it was.
            let leaves = |mine| {
                let mut step = Step::new(from, Some(mine), None);
                let ran = file.old.as_ref().is_some_and(Blob::runs);
                step.runs = ran.then_some(false);
                step
            };
            let Some(new) = &file.new else {
                match mine {
                    // Somebody was faster.
                    None => {}
                    Some(mine) if self.is_old(file, &mine)? => {
                        steps.push(leaves(mine));
                    }
                    Some(_) => return Err(moved_on(from)),
                }
                continue;
            };
            let runs = match &file.old {
                Some(old) if old.runs() == new.runs() => None,
                None if !new.runs() => None,
                _ => Some(new.runs()),
            };
            if file.old.is_none() {
                arrive.push((&file.path, self.as_file(new, &file.path)?, runs));
                continue;
            }
            let mine = mine.ok_or_else(|| moved_on(from))?;
            let after = self.merged(file, &mine, picked)?;
            if file.from.is_some() {
                steps.push(leaves(mine));
                arrive.push((&file.path, after, new.runs().then_some(true)));
            } else if after != mine || runs.is_some() {
                let mut step = Step::new(from, Some(mine), Some(after));
                step.runs = runs;
                steps.push(step);
            }
        }
        for (path, after, runs) in arrive {
            if let Some(step) = steps.iter_mut().find(|step| step.path == *path) {
                step.after = Some(after);
                step.runs = runs;
                continue;
            }
            match content(root, path)? {
                Some(mine) if mine == after => continue,
                Some(_) => return Err(moved_on(path)),
                None => {}
            }
            // `Tax.js` may be in the way of `tax.js`, unless it is the one that goes.
            let place = root.place(path)?;
            if let Ok(real) = fs::canonicalize(&place) {
                let goes = steps.iter().any(|step| {
                    step.after.is_none()
                        && root
                            .place(&step.path)
                            .and_then(|place| Ok(fs::canonicalize(place)?))
                            .is_ok_and(|other| other == real)
                });
                if !goes {
                    return Err(moved_on(path));
                }
            }
            let mut step = Step::new(path, None, Some(after));
            step.runs = runs;
            steps.push(step);
        }
        steps.sort_by_key(|step| step.after.is_some());
        Ok(steps)
    }

    /// The files that do not fit any more, because `root` says something else there than the agent saw. Changes nothing.
    pub fn clashes(&self, root: &Root) -> Result<Vec<String>> {
        let first = match self.plan(root, None) {
            Ok(_) => return Ok(Vec::new()),
            Err(error) if error.code == ErrorCode::Changed => error,
            Err(error) => return Err(error),
        };
        let mut all = Vec::new();
        for file in &self.files {
            let pick = Pick {
                path: file.path.clone(),
                hunks: None,
            };
            match self.plan(root, Some(&[pick])) {
                Err(error) if error.code == ErrorCode::Changed => all.push(file.path.clone()),
                Err(error) => return Err(error),
                Ok(_) => {}
            }
        }
        if all.is_empty() {
            // Each one fits alone, and together they do not.
            all.extend(first.detail);
        }
        Ok(all)
    }

    /// Puts the change into the project, all of it or only `picks`. Either everything goes in or nothing does.
    /// `keep` is a new folder of ours that then holds what is needed to undo it. Gives back the paths that changed.
    pub fn apply(&self, root: &Root, picks: Option<&[Pick]>, keep: &Path) -> Result<Vec<String>> {
        let steps = self.plan(root, picks)?;
        write_down(&steps, keep)?;
        for (n, step) in steps.iter().enumerate() {
            let Err(error) = step.go(root) else { continue };
            // What is not as it should be any more stays, and so does the way back.
            if steps[..n]
                .iter()
                .rev()
                .all(|step| step.back().go(root).is_ok())
            {
                forget(keep, steps.len())?;
            }
            return Err(error);
        }
        Ok(steps.into_iter().map(|step| step.path).collect())
    }
}

/// One file that changes, with everything it was and will be.
#[derive(Debug, Clone)]
struct Step {
    path: String,
    before: Option<Vec<u8>>,
    after: Option<Vec<u8>>,
    /// It becomes a program, or stops being one. Windows does not know the difference.
    runs: Option<bool>,
}

impl Step {
    fn new(path: &str, before: Option<Vec<u8>>, after: Option<Vec<u8>>) -> Self {
        Self {
            path: path.into(),
            before,
            after,
            runs: None,
        }
    }

    fn back(&self) -> Self {
        Self {
            path: self.path.clone(),
            before: self.after.clone(),
            after: self.before.clone(),
            runs: self.runs.map(|runs| !runs),
        }
    }

    fn go(&self, root: &Root) -> Result<()> {
        // Once more: somebody may have saved while the other files were written.
        if content(root, &self.path)? != self.before {
            return Err(moved_on(&self.path));
        }
        let place = root.place(&self.path)?;
        let rights = match &self.before {
            Some(_) => Some(fs::metadata(&place)?.permissions()),
            None => None,
        };
        if rights.as_ref().is_some_and(fs::Permissions::readonly) {
            return Err(
                ApiError::new(ErrorCode::NotAllowed, "The file is read-only.").with(&self.path),
            );
        }
        let Some(after) = &self.after else {
            fs::remove_file(&place)?;
            return Ok(());
        };
        if let Some(folder) = place.parent() {
            fs::create_dir_all(folder)?;
            root.still_inside(folder)?;
        }
        let file = beside_as(&place, after, PUT)?;
        let known = rights.is_some();
        if let Some(rights) = rights {
            fs::set_permissions(file.path(), rights)?;
        }
        #[cfg(unix)]
        if let Some(runs) = self.runs {
            use std::os::unix::fs::PermissionsExt;
            let mode = file.as_file().metadata()?.permissions().mode();
            // Whoever may read it may run it.
            let mode = if runs {
                mode | (mode & 0o444) >> 2
            } else {
                mode & !0o111
            };
            fs::set_permissions(file.path(), fs::Permissions::from_mode(mode))?;
        }
        if known {
            Ok(replace(file, &place)?)
        } else {
            file.persist_noclobber(&place)
                .map_err(|error| error.error)?;
            Ok(())
        }
    }
}

/// What the project has under exactly this name now.
fn content(root: &Root, path: &str) -> Result<Option<Vec<u8>>> {
    let place = match root.place(path) {
        Err(error) if error.code == ErrorCode::NotFound => return Ok(None),
        place => place?,
    };
    let about = match fs::symlink_metadata(&place) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(None),
        about => about?,
    };
    if !about.is_file() {
        return Err(moved_on(path));
    }
    // Where large and small letters are the same, this may be a file with another name.
    let real = fs::canonicalize(&place)?;
    if let (Some(real), Some(asked)) = (real.file_name(), place.file_name())
        && real != asked
        && real.to_string_lossy().to_lowercase() == asked.to_string_lossy().to_lowercase()
    {
        return Ok(None);
    }
    Ok(Some(fs::read(place)?))
}

#[derive(Serialize, Deserialize)]
struct Kept {
    path: String,
    before: bool,
    after: bool,
    runs: Option<bool>,
}

const RECORD: &str = "undo.json";
/// How the files begin that are about to take the place of others.
const PUT: &str = ".floor-six-put-";

/// A program that is killed between writing a file and putting it in place leaves it lying next to the old one, where it
/// would count as work of somebody.
fn sweep(root: &Root, kept: &[Kept]) {
    for one in kept {
        let Ok(place) = root.place(&one.path) else {
            continue;
        };
        let found = place.parent().map(fs::read_dir);
        for entry in found.into_iter().flatten().flatten().flatten() {
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if name.starts_with(PUT)
                && name.ends_with(".tmp")
                && entry.file_type().is_ok_and(|kind| kind.is_file())
            {
                let _ = fs::remove_file(entry.path());
            }
        }
    }
}

/// Both versions of every file, on the disk before the first one is changed. The record comes last: without it nothing was done yet.
fn write_down(steps: &[Step], keep: &Path) -> Result<()> {
    if let Some(above) = keep.parent() {
        fs::create_dir_all(above)?;
    }
    fs::create_dir(keep)?;
    let put = |name: &str, bytes: &[u8]| -> io::Result<()> {
        let mut file = File::create_new(keep.join(name))?;
        file.write_all(bytes)?;
        file.sync_all()
    };
    let mut kept = Vec::new();
    for (n, step) in steps.iter().enumerate() {
        if let Some(before) = &step.before {
            put(&format!("{n}.before"), before)?;
        }
        if let Some(after) = &step.after {
            put(&format!("{n}.after"), after)?;
        }
        kept.push(Kept {
            path: step.path.clone(),
            before: step.before.is_some(),
            after: step.after.is_some(),
            runs: step.runs,
        });
    }
    let text = serde_json::to_vec_pretty(&kept).map_err(io::Error::from)?;
    put("undo.tmp", &text)?;
    crate::write::rename(&keep.join("undo.tmp"), &keep.join(RECORD))?;
    Ok(())
}

/// Only what `write_down` made. When somebody put something else there, the folder stays.
fn forget(keep: &Path, steps: usize) -> Result<()> {
    fs::remove_file(keep.join(RECORD))?;
    for n in 0..steps {
        for end in ["before", "after"] {
            let _ = fs::remove_file(keep.join(format!("{n}.{end}")));
        }
    }
    let _ = fs::remove_dir(keep);
    Ok(())
}

/// Takes out what `apply` put in, byte for byte, also when that was stopped halfway. When one of the files was changed since, nothing happens.
pub fn undo(root: &Root, keep: &Path) -> Result<Vec<String>> {
    let kept: Vec<Kept> = match fs::read(keep.join(RECORD)) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return Err(ApiError::new(
                ErrorCode::NotNow,
                "There is nothing to undo.",
            ));
        }
        text => serde_json::from_slice(&text?).map_err(|error| {
            ApiError::new(ErrorCode::Internal, "The way back cannot be read.").with(error)
        })?,
    };
    sweep(root, &kept);
    let count = kept.len();
    let mut steps = Vec::new();
    for (n, one) in kept.into_iter().enumerate() {
        let read = |there: bool, end: &str| -> Result<Option<Vec<u8>>> {
            if !there {
                return Ok(None);
            }
            Ok(Some(fs::read(keep.join(format!("{n}.{end}")))?))
        };
        let step = Step {
            before: read(one.before, "before")?,
            after: read(one.after, "after")?,
            path: one.path,
            runs: one.runs,
        };
        let now = content(root, &step.path)?;
        if now == step.after {
            steps.push(step.back());
        } else if now != step.before {
            return Err(moved_on(&step.path));
        }
    }
    steps.sort_by_key(|step| step.after.is_some());
    for step in &steps {
        step.go(root)?;
    }
    forget(keep, count)?;
    Ok(steps.into_iter().map(|step| step.path).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        testing::{commit_all, git as run, put, repo, sample},
        worktree::{Floors, Start},
    };
    use floor_core::wire::Encoding;
    use std::collections::BTreeMap;
    use tempfile::TempDir;

    struct Desk {
        all: TempDir,
        root: Root,
        floors: Floors,
        floor: Floor,
    }

    const LONG: &str = "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n11\n12\n13\n14\n15\n16\n17\n18\n19\n20\n";

    /// The sample with a few files that are hard to get right, and an agent that has its own floor.
    fn desk(crlf: bool) -> Desk {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("Dự án của tôi");
        repo(&dir);
        if crlf {
            run(&dir, &["config", "core.autocrlf", "true"]);
        }
        sample(&dir);
        put(&dir, "win.txt", LONG.replace('\n', "\r\n"));
        put(&dir, "tiếng Việt.md", "Cà phê\nsữa đá\nkhông đường");
        put(
            &dir,
            "wide.txt",
            text::encode("một\r\nhai\r\n", &Encoding::Utf16le),
        );
        put(&dir, "old name.txt", LONG);
        put(&dir, "gone.txt", "bye\n");
        put(&dir, "logo.png", b"\x89PNG\0\x01\x02");
        put(&dir, "long.txt", LONG);
        commit_all(&dir, "Open the shop");
        // Never saved in git, and still what the agent begins with.
        put(&dir, "notes.txt", "a\r\nb\r\n");
        put(&dir, "src/tax.js", "export const RATE = 0.1;\n");
        let root = Root::new(&dir).unwrap();
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&root).unwrap();
        let floor = floors.make(&start, "j1", "teo").unwrap();
        Desk {
            all,
            root,
            floors,
            floor,
        }
    }

    impl Desk {
        fn folder(&self) -> PathBuf {
            self.floors.folder(&self.floor)
        }

        fn changes(&self) -> Changes {
            let now = self.floors.snapshot(&self.floor).unwrap();
            Changes::between(&self.floor, &self.floor.start, &now).unwrap()
        }

        fn keep(&self) -> PathBuf {
            self.all.path().join("data/undo/j1")
        }

        fn files(&self) -> BTreeMap<String, Vec<u8>> {
            fn walk(top: &Path, dir: &Path, all: &mut BTreeMap<String, Vec<u8>>) {
                for entry in fs::read_dir(dir).unwrap() {
                    let path = entry.unwrap().path();
                    let name = path.strip_prefix(top).unwrap().to_string_lossy();
                    if path.is_dir() {
                        // The store of git is allowed to grow.
                        if name != ".git" {
                            walk(top, &path, all);
                        }
                    } else {
                        all.insert(name.replace('\\', "/"), fs::read(&path).unwrap());
                    }
                }
            }
            let mut all = BTreeMap::new();
            walk(self.root.dir(), self.root.dir(), &mut all);
            let index = fs::read(self.root.dir().join(".git/index")).unwrap();
            all.insert("the index".into(), index);
            all
        }

        fn work(&self) {
            let folder = self.folder();
            // An agent that knows only one kind of line ending.
            put(&folder, "win.txt", LONG.replace("10\n", "ten\n"));
            put(&folder, "tiếng Việt.md", "Cà phê\nsữa nóng\nkhông đường\n");
            put(
                &folder,
                "wide.txt",
                text::encode("một\r\nba\r\n", &Encoding::Utf16le),
            );
            fs::remove_file(folder.join("old name.txt")).unwrap();
            put(&folder, "tên mới.txt", LONG.replace("20\n", "twenty\n"));
            fs::remove_file(folder.join("gone.txt")).unwrap();
            put(&folder, "logo.png", b"\x89PNG\0\x03");
            put(&folder, "sâu/hơn/new.js", "one\ntwo\n");
            put(&folder, "empty", "");
            put(&folder, "notes.txt", "a\nB\n");
            put(&folder, "src/tax.js", "export const RATE = 0.08;\n");
        }
    }

    fn pick(path: &str, hunks: Option<&[usize]>) -> Pick {
        Pick {
            path: path.into(),
            hunks: hunks.map(<[usize]>::to_vec),
        }
    }

    #[test]
    fn every_kind_of_change_goes_in_and_comes_out_again() {
        for crlf in [false, true] {
            let desk = desk(crlf);
            assert!(desk.changes().is_empty());
            let before = desk.files();
            desk.work();
            let changes = desk.changes();
            let shown = changes.shown();
            let seen: Vec<_> = shown
                .files
                .iter()
                .map(|file| {
                    let from = file.from.as_deref();
                    (
                        &*file.path,
                        from,
                        file.mark.clone(),
                        file.binary,
                        file.added,
                        file.removed,
                    )
                })
                .collect();
            assert_eq!(
                seen,
                [
                    ("empty", None, GitMark::Added, false, 0, 0),
                    ("gone.txt", None, GitMark::Deleted, false, 0, 1),
                    ("logo.png", None, GitMark::Changed, true, 0, 0),
                    ("notes.txt", None, GitMark::Changed, false, 1, 1),
                    ("src/tax.js", None, GitMark::Changed, false, 1, 1),
                    ("sâu/hơn/new.js", None, GitMark::Added, false, 2, 0),
                    ("tiếng Việt.md", None, GitMark::Changed, false, 2, 2),
                    (
                        "tên mới.txt",
                        Some("old name.txt"),
                        GitMark::Renamed,
                        false,
                        1,
                        1
                    ),
                    ("wide.txt", None, GitMark::Changed, false, 1, 1),
                    ("win.txt", None, GitMark::Changed, false, 1, 1),
                ]
            );
            let win = &shown.files[9].hunks[0];
            assert_eq!((win.old_start, win.old_lines, win.new_start), (7, 7, 7));
            assert_eq!(
                (win.lines[3].kind.clone(), &*win.lines[3].text),
                (LineKind::Del, "10")
            );
            assert_eq!((win.lines[4].new, &*win.lines[4].text), (Some(10), "ten"));

            let paths = changes.apply(&desk.root, None, &desk.keep()).unwrap();
            assert_eq!(paths.len(), 11);
            let read = |path: &str| fs::read(desk.root.dir().join(path)).unwrap();
            let end = if crlf { "\r\n" } else { "\n" };
            assert_eq!(
                read("win.txt"),
                LONG.replace("10\n", "ten\n")
                    .replace('\n', "\r\n")
                    .as_bytes()
            );
            assert_eq!(
                read("tiếng Việt.md"),
                "Cà phê\nsữa nóng\nkhông đường\n".as_bytes()
            );
            assert_eq!(
                read("wide.txt"),
                text::encode("một\r\nba\r\n", &Encoding::Utf16le)
            );
            assert_eq!(
                read("tên mới.txt"),
                LONG.replace("20\n", "twenty\n").as_bytes()
            );
            assert_eq!(read("logo.png"), b"\x89PNG\0\x03");
            assert_eq!(
                read("sâu/hơn/new.js"),
                "one\ntwo\n".replace('\n', end).as_bytes()
            );
            assert_eq!(read("notes.txt"), b"a\r\nB\r\n");
            for gone in ["gone.txt", "old name.txt"] {
                assert!(!desk.root.dir().join(gone).exists());
            }
            assert_eq!(desk.files()["the index"], before["the index"]);

            assert_eq!(undo(&desk.root, &desk.keep()).unwrap().len(), 11);
            assert!(desk.files() == before);
            assert!(!desk.keep().exists());
            assert_eq!(
                undo(&desk.root, &desk.keep()).unwrap_err().code,
                ErrorCode::NotNow
            );
        }
    }

    #[test]
    fn pieces_go_in_one_after_the_other_and_around_the_work_of_the_person() {
        let desk = desk(false);
        put(
            &desk.folder(),
            "long.txt",
            LONG.replace("2\n3\n", "two\n3\n")
                .replace("19\n", "nineteen\nand a half\n"),
        );
        desk.work();
        let changes = desk.changes();
        // In the meantime the person wrote at the top.
        put(desk.root.dir(), "long.txt", format!("top\n{LONG}"));
        let go = |picks: &[Pick], name: &str| {
            changes.apply(&desk.root, Some(picks), &desk.all.path().join(name))
        };
        let long = || fs::read_to_string(desk.root.dir().join("long.txt")).unwrap();
        assert_eq!(
            go(&[pick("long.txt", Some(&[1]))], "one").unwrap(),
            ["long.txt"]
        );
        let half = format!("top\n{}", LONG.replace("19\n", "nineteen\nand a half\n"));
        assert_eq!(long(), half);
        assert!(desk.root.dir().join("gone.txt").exists());
        // The same piece twice is no longer the same file.
        let again = go(&[pick("long.txt", Some(&[1]))], "x").unwrap_err();
        assert_eq!(
            (again.code, again.detail.as_deref()),
            (ErrorCode::Changed, Some("long.txt"))
        );
        go(
            &[pick("long.txt", Some(&[0])), pick("gone.txt", None)],
            "two",
        )
        .unwrap();
        assert_eq!(long(), half.replace("2\n3\n", "two\n3\n"));
        undo(&desk.root, &desk.all.path().join("two")).unwrap();
        assert_eq!(long(), half);
        for (picks, code) in [
            (pick("long.txt", Some(&[2])), ErrorCode::BadRequest),
            (pick("README.md", None), ErrorCode::NotFound),
        ] {
            assert_eq!(go(&[picks], "x").unwrap_err().code, code);
        }
        assert!(!desk.all.path().join("x").exists());
    }

    #[test]
    fn when_one_file_moved_on_none_is_changed() {
        let desk = desk(false);
        desk.work();
        let changes = desk.changes();
        for (path, text) in [
            ("win.txt", Some("other\n")),
            ("logo.png", Some("other")),
            ("gone.txt", Some("still needed\n")),
            ("sâu/hơn/new.js", Some("mine\n")),
            ("tên mới.txt", Some("mine\n")),
            ("old name.txt", None),
        ] {
            let place = desk.root.dir().join(path);
            let old = fs::read(&place).ok();
            match text {
                Some(text) => put(desk.root.dir(), path, text),
                None => fs::remove_file(&place).unwrap(),
            }
            let before = desk.files();
            let error = changes.apply(&desk.root, None, &desk.keep()).unwrap_err();
            assert_eq!(
                (error.code, error.detail.as_deref()),
                (ErrorCode::Changed, Some(path))
            );
            assert!(desk.files() == before && !desk.keep().exists());
            match old {
                Some(old) => put(desk.root.dir(), path, old),
                None => fs::remove_file(&place).unwrap(),
            }
        }
        changes.apply(&desk.root, None, &desk.keep()).unwrap();
        put(desk.root.dir(), "win.txt", "I went on from here\n");
        let before = desk.files();
        assert_eq!(
            undo(&desk.root, &desk.keep()).unwrap_err().code,
            ErrorCode::Changed
        );
        assert!(desk.files() == before && desk.keep().exists());
    }

    #[test]
    fn what_fails_or_stops_halfway_is_put_back() {
        let desk = desk(false);
        desk.work();
        let changes = desk.changes();
        let before = desk.files();
        // The last file but one cannot be written.
        let file = desk.root.dir().join("wide.txt");
        let free = fs::metadata(&file).unwrap().permissions();
        let mut locked = free.clone();
        locked.set_readonly(true);
        fs::set_permissions(&file, locked).unwrap();
        let error = changes.apply(&desk.root, None, &desk.keep()).unwrap_err();
        assert_eq!(error.code, ErrorCode::NotAllowed);
        fs::set_permissions(&file, free).unwrap();
        assert!(desk.files() == before && !desk.keep().exists());
        // The computer stops after every possible number of files.
        let steps = changes.plan(&desk.root, None).unwrap();
        for done in 0..=steps.len() {
            write_down(&steps, &desk.keep()).unwrap();
            for step in &steps[..done] {
                step.go(&desk.root).unwrap();
            }
            // And the next one was written, but not yet in place.
            if let Some(Step {
                path,
                after: Some(after),
                ..
            }) = steps.get(done)
            {
                let place = desk.root.dir().join(path);
                fs::create_dir_all(place.parent().unwrap()).unwrap();
                beside_as(&place, after, PUT).unwrap().keep().unwrap();
            }
            assert_eq!(undo(&desk.root, &desk.keep()).unwrap().len(), done);
            assert!(desk.files() == before, "after {done}");
        }
    }

    #[test]
    fn only_the_case_of_a_name_changes_and_names_are_swapped() {
        let desk = desk(false);
        let folder = desk.folder();
        // In two steps, because git may not see the difference otherwise.
        fs::rename(folder.join("README.md"), folder.join("x")).unwrap();
        desk.floors.snapshot(&desk.floor).unwrap();
        fs::rename(folder.join("x"), folder.join("Readme.md")).unwrap();
        fs::rename(folder.join("long.txt"), folder.join("x")).unwrap();
        fs::rename(folder.join("logo.png"), folder.join("long.txt")).unwrap();
        fs::rename(folder.join("x"), folder.join("logo.png")).unwrap();
        let changes = desk.changes();
        let before = desk.files();
        changes.apply(&desk.root, None, &desk.keep()).unwrap();
        let names: Vec<_> = desk.files().into_keys().collect();
        if !changes.files.iter().any(|file| file.path == "Readme.md") {
            // A git that does not see it has nothing to put in.
            assert!(names.contains(&"README.md".into()));
        } else {
            assert!(names.contains(&"Readme.md".into()), "{names:?}");
        }
        assert_eq!(
            fs::read(desk.root.dir().join("logo.png")).unwrap(),
            LONG.as_bytes()
        );
        undo(&desk.root, &desk.keep()).unwrap();
        assert!(desk.files() == before);
    }

    #[test]
    fn links_and_other_repositories_are_shown_and_not_put_in() {
        let desk = desk(false);
        let folder = desk.folder();
        // A link as git stores it, which works without the right to make one.
        put(&folder, "target", "../../secret");
        let id = run(&folder, &["hash-object", "-w", "target"]);
        let entry = format!("120000,{},link", id.trim());
        let inner = folder.join("inner");
        repo(&inner);
        put(&inner, "a", "a");
        commit_all(&inner, "Inner");
        run(&folder, &["add", "inner"]);
        fs::remove_file(folder.join("target")).unwrap();
        run(&folder, &["update-index", "--add", "--cacheinfo", &entry]);
        let tree = run(&folder, &["write-tree"]);
        let changes = Changes::between(&desk.floor, &desk.floor.start, tree.trim()).unwrap();
        let shown = changes.shown();
        let seen: Vec<_> = shown.files.iter().map(|f| (&*f.path, f.binary)).collect();
        assert_eq!(seen, [("inner", true), ("link", true)]);
        for path in ["inner", "link"] {
            let picks = [pick(path, None)];
            let error = changes
                .apply(&desk.root, Some(&picks), &desk.keep())
                .unwrap_err();
            assert_eq!(error.code, ErrorCode::NotAllowed);
        }
        assert!(!desk.root.dir().join("link").exists());
    }

    #[test]
    fn a_change_of_only_the_line_endings_is_a_change() {
        let desk = desk(false);
        put(&desk.folder(), "win.txt", LONG);
        let changes = desk.changes();
        assert_eq!(changes.shown().files[0].hunks.len(), 0);
        changes.apply(&desk.root, None, &desk.keep()).unwrap();
        assert_eq!(
            fs::read(desk.root.dir().join("win.txt")).unwrap(),
            LONG.as_bytes()
        );
        undo(&desk.root, &desk.keep()).unwrap();
        assert!(desk.changes().apply(&desk.root, None, &desk.keep()).is_ok());
    }

    #[cfg(unix)]
    #[test]
    fn a_program_stays_a_program() {
        use std::os::unix::fs::PermissionsExt;
        let desk = desk(false);
        let folder = desk.folder();
        let mode = |dir: &Path, path: &str| {
            fs::metadata(dir.join(path)).unwrap().permissions().mode() & 0o111
        };
        let set = |path: &str| {
            fs::set_permissions(folder.join(path), fs::Permissions::from_mode(0o755)).unwrap()
        };
        put(&folder, "run.sh", "x\n");
        set("run.sh");
        set("long.txt");
        desk.changes()
            .apply(&desk.root, None, &desk.keep())
            .unwrap();
        assert_ne!(mode(desk.root.dir(), "run.sh"), 0);
        assert_ne!(mode(desk.root.dir(), "long.txt"), 0);
        undo(&desk.root, &desk.keep()).unwrap();
        assert_eq!(mode(desk.root.dir(), "long.txt"), 0);
    }

    #[test]
    fn pieces_of_random_texts_add_up() {
        let mut seed = 7_u64;
        let mut next = |most: u64| {
            seed = seed.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1);
            (seed >> 33) % most
        };
        let mut whole = 0;
        for _ in 0..500 {
            let mut make = |from: &str| {
                let mut out = String::new();
                for line in lines(from) {
                    match next(8) {
                        0 => {}
                        1 => out.push_str("new\n"),
                        2 => out.push_str(&format!("{line}more\n")),
                        _ => out.push_str(line),
                    }
                }
                if next(4) == 0 {
                    out.trim_end().to_owned()
                } else {
                    out
                }
            };
            let old = make(&LONG.repeat(2));
            let new = make(&old);
            let texts = Texts {
                old: old.clone(),
                new: new.clone(),
            };
            assert_eq!(texts.put_into(&old, None).as_deref(), Some(&*new));
            // One at a time from the end, so that the places of the others stay.
            let mut mine = old;
            let all = (0..texts.groups().len()).rev().all(|n| {
                let next = texts.put_into(&mine, Some(&[n]));
                let there = next.is_some();
                mine = next.unwrap_or_default();
                there
            });
            // A piece may be refused when lines repeat, but it never lands in the wrong place.
            assert!(!all || mine == new);
            whole += usize::from(all);
            let hunks = texts.hunks();
            for hunk in &hunks {
                let count =
                    |kind: LineKind| hunk.lines.iter().filter(|line| line.kind != kind).count();
                assert_eq!(count(LineKind::Add), hunk.old_lines as usize);
                assert_eq!(count(LineKind::Del), hunk.new_lines as usize);
            }
        }
        assert!(whole > 400, "{whole}");
    }
}
