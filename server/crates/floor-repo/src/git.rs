//! Git for the person at the keyboard, through the `git` program and never through a shell.
//! Nothing here pushes, forces or rewrites history.

use crate::{
    files,
    root::{Root, clean},
};
use floor_core::{
    problem::Result,
    wire::{
        ApiError, Commit, Diff, DiffLine, ErrorCode, FileDiff, GitAskDiff, GitAskLog, GitFile,
        GitHead, GitLog, GitMark, GitStatus, GitSwitch, Hunk, LineKind,
    },
};
use std::{
    io::{self, Read, Write},
    path::Path,
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::Duration,
};

/// Hooks may run a whole test suite before a commit.
const PATIENCE: Duration = Duration::from_secs(600);
/// More than this is no longer something to look at.
const MOST_OUTPUT: u64 = 64 * 1024 * 1024;
const MOST_DIFFS: usize = 200;

/// The settings that keep git from asking, paging, or starting a program that the project itself names.
const QUIET: &[&str] = &[
    "--no-pager",
    "--literal-pathspecs",
    "-c",
    "core.fsmonitor=false",
    "-c",
    "core.quotePath=false",
    "-c",
    "color.ui=false",
    "-c",
    "status.renames=true",
    "-c",
    "i18n.logOutputEncoding=UTF-8",
];

fn command(dir: &Path) -> Command {
    let mut git = Command::new("git");
    git.args(QUIET).current_dir(dir);
    // Set when the server itself was started by a hook: they would point git at another project.
    for name in [
        "GIT_DIR",
        "GIT_WORK_TREE",
        "GIT_INDEX_FILE",
        "GIT_PREFIX",
        "GIT_COMMON_DIR",
        "GIT_OBJECT_DIRECTORY",
        "GIT_NAMESPACE",
        "GIT_EXTERNAL_DIFF",
    ] {
        git.env_remove(name);
    }
    git.env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "never")
        .env("GIT_PAGER", "cat")
        .env("GIT_EDITOR", "true")
        .env("GIT_SEQUENCE_EDITOR", "true")
        .env("GIT_OPTIONAL_LOCKS", "0")
        .env("LANGUAGE", "en");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        git.creation_flags(CREATE_NO_WINDOW);
    }
    git
}

/// Reads to the end, so that whoever writes never waits, but keeps no more than `MOST_OUTPUT`.
fn drain(mut from: impl Read) -> (Vec<u8>, bool) {
    let mut kept = Vec::new();
    let _ = from.by_ref().take(MOST_OUTPUT).read_to_end(&mut kept);
    let more = io::copy(&mut from, &mut io::sink()).unwrap_or(0);
    (kept, more > 0)
}

fn run(dir: &Path, args: &[&str], input: &str) -> Result<Vec<u8>> {
    let failed = |error: io::Error| match error.kind() {
        io::ErrorKind::NotFound => {
            ApiError::new(ErrorCode::NoGit, "Git is not installed on this computer.").with(error)
        }
        _ => ApiError::new(ErrorCode::Internal, "Git could not be started.").with(error),
    };
    let mut child = command(dir)
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(failed)?;
    let (stdin, stdout, stderr) = (child.stdin.take(), child.stdout.take(), child.stderr.take());
    let input = input.as_bytes().to_vec();
    // Three pipes, three hands: git must never wait for one while the server waits for another.
    thread::spawn(move || stdin.map(|mut pipe| pipe.write_all(&input)));
    let (done, heard) = mpsc::channel();
    let errors = thread::spawn(move || stderr.map(drain).unwrap_or_default());
    thread::spawn(move || done.send(stdout.map(drain).unwrap_or_default()));
    let Ok((out, more)) = heard.recv_timeout(PATIENCE) else {
        let _ = child.kill();
        let _ = child.wait();
        return Err(ApiError::new(
            ErrorCode::GitRefused,
            "Git took too long and was stopped.",
        ));
    };
    let status = child.wait()?;
    if more {
        return Err(ApiError::new(
            ErrorCode::TooLarge,
            "Git had more to say than fits.",
        ));
    }
    if status.success() {
        return Ok(out);
    }
    let (errors, _) = errors.join().unwrap_or_default();
    // "Nothing to commit" is printed as if all went well.
    let words = if errors.trim_ascii().is_empty() {
        out
    } else {
        errors
    };
    let words = String::from_utf8_lossy(&words);
    Err(ApiError::new(ErrorCode::GitRefused, "Git refused.").with(words.trim()))
}

/// Without asking git, whose answer depends on the language of the computer.
pub fn is_repo(dir: &Path) -> bool {
    dir.ancestors().any(|at| at.join(".git").exists())
}

fn needs_repo(root: &Root) -> Result<()> {
    if is_repo(root.dir()) {
        Ok(())
    } else {
        Err(ApiError::new(
            ErrorCode::NoGit,
            "This folder is not under git.",
        ))
    }
}

/// Where the project is in its repository: empty, or a path that ends in `/`.
fn prefix(root: &Root) -> Result<String> {
    let out = run(root.dir(), &["rev-parse", "--show-prefix"], "")?;
    Ok(String::from_utf8_lossy(&out)
        .trim_end_matches(['\r', '\n'])
        .to_owned())
}

fn mark(letter: u8) -> Option<GitMark> {
    match letter {
        b'M' | b'T' => Some(GitMark::Changed),
        b'A' | b'C' => Some(GitMark::Added),
        b'D' => Some(GitMark::Deleted),
        b'R' => Some(GitMark::Renamed),
        b'U' => Some(GitMark::Conflict),
        _ => None,
    }
}

/// `git status` for one folder of the project, without the list of branches. The page has that in `status`.
pub fn changes(root: &Root, folder: &str) -> Result<GitStatus> {
    needs_repo(root)?;
    let folder = match clean(folder)? {
        folder if folder.is_empty() => ".".into(),
        folder => folder,
    };
    let args = [
        "status",
        "--porcelain=v2",
        "--branch",
        "-z",
        "--untracked-files=all",
        "--",
        &folder,
    ];
    let out = run(root.dir(), &args, "")?;
    // Git counts from the top of the repository, the page from the folder that was opened.
    let prefix = prefix(root)?;
    let ours = |path: &str| path.strip_prefix(prefix.as_str()).map(str::to_owned);
    let mut status = GitStatus {
        branch: None,
        branches: Vec::new(),
        ahead: 0,
        behind: 0,
        files: Vec::new(),
    };
    let out = String::from_utf8_lossy(&out);
    let mut lines = out.split('\0');
    while let Some(line) = lines.next() {
        let Some((kind, rest)) = line.split_once(' ') else {
            continue;
        };
        match kind {
            "#" => match rest.split_once(' ') {
                Some(("branch.head", "(detached)")) => {}
                Some(("branch.head", name)) => status.branch = Some(name.into()),
                Some(("branch.ab", counts)) => {
                    let mut counts = counts.split(' ').map(|n| n[1..].parse().unwrap_or(0));
                    status.ahead = counts.next().unwrap_or(0);
                    status.behind = counts.next().unwrap_or(0);
                }
                _ => {}
            },
            "?" => status.files.extend(ours(rest).map(|path| GitFile {
                path,
                from: None,
                staged: None,
                unstaged: Some(GitMark::Untracked),
            })),
            "1" | "2" | "u" => {
                let fields = match kind {
                    "1" => 7,
                    "2" => 8,
                    _ => 9,
                };
                let from = (kind == "2").then(|| lines.next()).flatten();
                let marks = rest.as_bytes();
                let (Some(path), [x, y, ..]) = (rest.splitn(fields + 1, ' ').nth(fields), marks)
                else {
                    continue;
                };
                let (staged, unstaged) = match kind {
                    "u" => (None, Some(GitMark::Conflict)),
                    _ => (mark(*x), mark(*y)),
                };
                status.files.extend(ours(path).map(|path| GitFile {
                    path,
                    // A file that came from outside the opened folder is new for this project.
                    from: from.and_then(ours),
                    staged,
                    unstaged,
                }));
            }
            _ => {}
        }
    }
    Ok(status)
}

pub fn status(root: &Root) -> Result<GitStatus> {
    let mut status = changes(root, "")?;
    let out = run(
        root.dir(),
        &["for-each-ref", "--format=%(refname)", "refs/heads"],
        "",
    )?;
    status.branches = String::from_utf8_lossy(&out)
        .lines()
        .filter_map(|name| name.strip_prefix("refs/heads/"))
        .map(str::to_owned)
        .collect();
    // A branch without a commit is not in any list yet.
    if let Some(branch) = &status.branch
        && !status.branches.contains(branch)
    {
        status.branches.insert(0, branch.clone());
    }
    Ok(status)
}

pub fn head(root: &Root) -> Option<GitHead> {
    let status = changes(root, "").ok()?;
    Some(GitHead {
        branch: status.branch,
        dirty: status.files.len() as u64,
    })
}

/// Paths for git, one after the other. None at all would mean everything, so that is refused.
fn listed(paths: &[String]) -> Result<Vec<String>> {
    if paths.is_empty() {
        return Err(ApiError::new(ErrorCode::BadRequest, "No file was named."));
    }
    paths
        .iter()
        .map(|path| match clean(path)? {
            path if path.is_empty() => Ok(".".into()),
            path => Ok(path),
        })
        .collect()
}

pub fn stage(root: &Root, paths: &[String]) -> Result<GitStatus> {
    needs_repo(root)?;
    let args = ["add", "-A", "--pathspec-from-file=-", "--pathspec-file-nul"];
    run(root.dir(), &args, &listed(paths)?.join("\0"))?;
    status(root)
}

pub fn unstage(root: &Root, paths: &[String]) -> Result<GitStatus> {
    needs_repo(root)?;
    let mut paths = listed(paths)?;
    // A renamed file is two changes for git: the old name goes along.
    for file in changes(root, "")?.files {
        if let Some(from) = file.from
            && paths.contains(&file.path)
        {
            paths.push(from);
        }
    }
    let args = [
        "reset",
        "-q",
        "--pathspec-from-file=-",
        "--pathspec-file-nul",
    ];
    run(root.dir(), &args, &paths.join("\0"))?;
    status(root)
}

pub fn commit(root: &Root, message: &str) -> Result<GitStatus> {
    needs_repo(root)?;
    if message.trim().is_empty() {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "A commit needs a message.",
        ));
    }
    let prefix = prefix(root)?;
    if !prefix.is_empty() {
        let args = ["diff", "--cached", "--name-only", "--no-relative", "-z"];
        let out = run(root.dir(), &args, "")?;
        let out = String::from_utf8_lossy(&out);
        let hidden: Vec<&str> = out
            .split('\0')
            .filter(|path| !path.is_empty() && !path.starts_with(&prefix))
            .collect();
        // They would go along without having been on the screen.
        if !hidden.is_empty() {
            return Err(ApiError::new(
                ErrorCode::GitRefused,
                "Files outside this folder are staged too.",
            )
            .with(hidden.join("\n")));
        }
    }
    run(root.dir(), &["commit", "-q", "-F", "-"], message)?;
    status(root)
}

pub fn switch(root: &Root, wanted: &GitSwitch) -> Result<GitStatus> {
    needs_repo(root)?;
    let branch = wanted.branch.as_str();
    let full = format!("refs/heads/{branch}");
    if branch.starts_with('-') || run(root.dir(), &["check-ref-format", &full], "").is_err() {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "That is no name for a branch.",
        ));
    }
    let mut args = vec!["switch", "-q", "--no-guess", "--no-overwrite-ignore"];
    if wanted.create {
        args.push("-c");
    }
    args.push(branch);
    run(root.dir(), &args, "")?;
    status(root)
}

pub fn log(root: &Root, wanted: &GitAskLog) -> Result<GitLog> {
    needs_repo(root)?;
    // Before the first commit there is no history, which is not an error.
    if run(
        root.dir(),
        &["rev-parse", "--verify", "-q", "HEAD^{commit}"],
        "",
    )
    .is_err()
    {
        return Ok(GitLog {
            commits: Vec::new(),
            cut: false,
        });
    }
    let limit = wanted.limit.clamp(1, 1000) as usize;
    let most = format!("--max-count={}", limit + 1);
    let mut args = vec![
        "log",
        "-z",
        "--no-show-signature",
        "--abbrev=8",
        "--format=%h%x00%s%x00%an%x00%at",
        &most,
    ];
    let path = clean(wanted.path.as_deref().unwrap_or_default())?;
    if path.is_empty() {
        args.extend(["--", "."]);
    } else {
        if !root.dir().join(&path).is_dir() {
            args.push("--follow");
        }
        args.extend(["--", &path]);
    }
    let out = run(root.dir(), &args, "")?;
    let out = String::from_utf8_lossy(&out);
    let fields: Vec<&str> = out.split('\0').collect();
    let mut commits: Vec<Commit> = fields
        .as_chunks::<4>()
        .0
        .iter()
        .map(|[id, subject, author, at]| Commit {
            id: id.trim().to_string(),
            subject: subject.to_string(),
            author: author.to_string(),
            at: at.trim().parse::<u64>().unwrap_or(0) * 1000,
        })
        .collect();
    let cut = commits.len() > limit;
    commits.truncate(limit);
    Ok(GitLog { commits, cut })
}

/// `-3,2` or `+7`: where a piece starts and how many lines it has.
fn range(text: &str) -> Option<(u32, u32)> {
    let text = text.get(1..)?;
    match text.split_once(',') {
        Some((start, lines)) => Some((start.parse().ok()?, lines.parse().ok()?)),
        None => Some((text.parse().ok()?, 1)),
    }
}

/// Reads what `git diff` prints for one file. How many lines belong to a piece is in its head, so no line is mistaken for one.
fn hunks(out: &[u8]) -> (Vec<Hunk>, bool) {
    let mut lines = out.split(|byte| *byte == b'\n');
    let mut all = Vec::new();
    let mut binary = false;
    while let Some(line) = lines.next() {
        if all.is_empty() && line.starts_with(b"Binary files ") {
            binary = true;
        }
        let head = String::from_utf8_lossy(line);
        let mut words = head.split(' ');
        if words.next() != Some("@@") {
            continue;
        }
        let (Some((old_start, old_lines)), Some((new_start, new_lines))) =
            (words.next().and_then(range), words.next().and_then(range))
        else {
            continue;
        };
        let (mut old, mut new) = (old_start, new_start);
        let mut inside = Vec::new();
        while old < old_start + old_lines || new < new_start + new_lines {
            let Some(line) = lines.next() else { break };
            let (kind, rest) = match line.split_first() {
                Some((b'+', rest)) => (LineKind::Add, rest),
                Some((b'-', rest)) => (LineKind::Del, rest),
                Some((b'\\', _)) => continue,
                Some((_, rest)) => (LineKind::Same, rest),
                None => (LineKind::Same, line),
            };
            let text = String::from_utf8_lossy(rest.strip_suffix(b"\r").unwrap_or(rest));
            let numbers = match kind {
                LineKind::Add => (None, Some(new)),
                LineKind::Del => (Some(old), None),
                LineKind::Same => (Some(old), Some(new)),
            };
            old += u32::from(numbers.0.is_some());
            new += u32::from(numbers.1.is_some());
            inside.push(DiffLine {
                kind,
                text: text.into_owned(),
                old: numbers.0,
                new: numbers.1,
            });
        }
        all.push(Hunk {
            old_start,
            old_lines,
            new_start,
            new_lines,
            lines: inside,
        });
    }
    (all, binary)
}

/// Git does not compare a file it does not know, so every line of it is new.
fn untracked(root: &Root, path: &str) -> (Vec<Hunk>, bool) {
    let Some(text) = files::read(root, path).ok().and_then(|file| file.text) else {
        return (Vec::new(), true);
    };
    let lines: Vec<DiffLine> = text
        .strip_suffix('\n')
        .unwrap_or(&text)
        .split('\n')
        .zip(1..)
        .map(|(line, n)| DiffLine {
            kind: LineKind::Add,
            text: line.into(),
            old: None,
            new: Some(n),
        })
        .collect();
    if text.is_empty() {
        return (Vec::new(), false);
    }
    let hunk = Hunk {
        old_start: 0,
        old_lines: 0,
        new_start: 1,
        new_lines: lines.len() as u32,
        lines,
    };
    (vec![hunk], false)
}

/// What changed in one file, or in every file of a folder.
pub fn diff(root: &Root, wanted: &GitAskDiff) -> Result<Diff> {
    let path = clean(&wanted.path)?;
    let folder = format!("{path}/");
    let mut files = Vec::new();
    // Not only for this path: a rename is only seen next to its old name.
    for file in changes(root, "")?.files {
        let mark = if wanted.staged {
            file.staged
        } else {
            file.unstaged
        };
        let Some(mark) = mark else { continue };
        if !(path.is_empty() || file.path == path || file.path.starts_with(&folder)) {
            continue;
        }
        if files.len() == MOST_DIFFS {
            break;
        }
        let (hunks, binary) = if mark == GitMark::Untracked {
            untracked(root, &file.path)
        } else {
            let mut args = vec![
                "diff",
                "--no-color",
                "--no-ext-diff",
                "--no-textconv",
                "--find-renames",
                "--unified=3",
                "--inter-hunk-context=0",
            ];
            match mark {
                // Next to your own version, instead of three texts in one.
                GitMark::Conflict => args.push("--ours"),
                _ if wanted.staged => args.push("--cached"),
                _ => {}
            }
            args.push("--");
            args.extend(file.from.as_deref());
            args.push(&file.path);
            hunks(&run(root.dir(), &args, "")?)
        };
        let count = |kind| {
            let lines = hunks.iter().flat_map(|hunk| &hunk.lines);
            lines.filter(|line| line.kind == kind).count() as u32
        };
        files.push(FileDiff {
            added: count(LineKind::Add),
            removed: count(LineKind::Del),
            path: file.path,
            from: file.from.filter(|_| mark == GitMark::Renamed),
            mark: match mark {
                GitMark::Untracked => GitMark::Added,
                mark => mark,
            },
            binary,
            hunks,
        });
    }
    Ok(Diff { files })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{commit_all, git, put, repo};
    use std::fs;
    use tempfile::TempDir;

    fn project() -> (TempDir, Root) {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("Dự án của tôi");
        repo(&dir);
        put(&dir, "src/tax.js", "export const RATE = 0.1;\nmore\n");
        put(&dir, "src/old name.js", "1\n2\n3\n4\n5\n");
        put(&dir, "[a].txt", "x\n");
        commit_all(&dir, "Open the shop");
        let root = Root::new(&dir).unwrap();
        (all, root)
    }

    fn marks(status: &GitStatus) -> Vec<(&str, Option<GitMark>, Option<GitMark>)> {
        status
            .files
            .iter()
            .map(|file| {
                (
                    file.path.as_str(),
                    file.staged.clone(),
                    file.unstaged.clone(),
                )
            })
            .collect()
    }

    #[test]
    fn a_change_goes_from_disk_to_a_commit() {
        let (_all, root) = project();
        put(
            root.dir(),
            "src/tax.js",
            "export const RATE = 0.08;\nmore\n",
        );
        put(root.dir(), "mới có dấu.txt", "một\nhai");
        let status = status(&root).unwrap();
        assert_eq!(status.branch.as_deref(), Some("main"));
        assert_eq!(
            marks(&status),
            [
                ("src/tax.js", None, Some(GitMark::Changed)),
                ("mới có dấu.txt", None, Some(GitMark::Untracked)),
            ]
        );
        let ask = |path: &str, staged| {
            let path = path.into();
            diff(&root, &GitAskDiff { path, staged }).unwrap().files
        };
        let files = ask("src/tax.js", false);
        assert_eq!((files[0].added, files[0].removed), (1, 1));
        let lines = &files[0].hunks[0].lines;
        assert_eq!(lines[0].text, "export const RATE = 0.1;");
        assert_eq!((lines[0].old, lines[0].new), (Some(1), None));
        assert_eq!((lines[2].old, lines[2].new), (Some(2), Some(2)));
        let files = ask("mới có dấu.txt", false);
        assert_eq!((files[0].added, files[0].mark.clone()), (2, GitMark::Added));
        assert_eq!(ask("", false).len(), 2);
        assert_eq!(ask("src", true).len(), 0);

        let status = stage(&root, &["src/tax.js".into(), "mới có dấu.txt".into()]).unwrap();
        assert_eq!(status.files[1].staged, Some(GitMark::Changed));
        assert_eq!(ask("src/tax.js", true)[0].added, 1);
        let status = unstage(&root, &["mới có dấu.txt".into()]).unwrap();
        assert_eq!(status.files.len(), 2);
        let status = commit(&root, "# Làm tròn thuế\n\nOnce.").unwrap();
        assert_eq!(
            marks(&status),
            [("mới có dấu.txt", None, Some(GitMark::Untracked))]
        );
        // The message is what was typed, and nothing was added to it.
        assert_eq!(
            git(root.dir(), &["log", "-1", "--format=%B"]).trim(),
            "# Làm tròn thuế\n\nOnce."
        );
        let path = Some("src/tax.js".into());
        let found = log(&root, &GitAskLog { path, limit: 1 }).unwrap();
        assert_eq!(found.commits[0].subject, "# Làm tròn thuế");
        assert_eq!(found.commits[0].id.len(), 8);
        assert!(found.cut && found.commits[0].at > 1_700_000_000_000);
    }

    #[test]
    fn renamed_deleted_and_oddly_named_files_are_right() {
        let (_all, root) = project();
        fs::rename(
            root.dir().join("src/old name.js"),
            root.dir().join("new.js"),
        )
        .unwrap();
        fs::remove_file(root.dir().join("src/tax.js")).unwrap();
        let status = stage(&root, &["src".into(), "new.js".into()]).unwrap();
        assert_eq!(
            marks(&status),
            [
                ("new.js", Some(GitMark::Renamed), None),
                ("src/tax.js", Some(GitMark::Deleted), None),
            ]
        );
        assert_eq!(status.files[0].from.as_deref(), Some("src/old name.js"));
        let path = "new.js".to_string();
        let files = diff(&root, &GitAskDiff { path, staged: true })
            .unwrap()
            .files;
        assert_eq!((files.len(), files[0].added), (1, 0));
        assert_eq!(files[0].from.as_deref(), Some("src/old name.js"));
        let status = unstage(&root, &["new.js".into()]).unwrap();
        assert!(
            status
                .files
                .iter()
                .all(|file| file.staged.is_none() || file.path == "src/tax.js"),
            "{status:?}"
        );
        // Named with signs that git would read as a pattern.
        put(root.dir(), "[a].txt", "y\n");
        put(root.dir(), "a.txt", "y\n");
        let status = stage(&root, &["[a].txt".into()]).unwrap();
        assert_eq!(
            status.files.iter().filter(|f| f.staged.is_some()).count(),
            2
        );
    }

    #[test]
    fn branches_change_only_when_nothing_is_lost() {
        let (_all, root) = project();
        let to = |branch: &str, create| {
            switch(
                &root,
                &GitSwitch {
                    branch: branch.into(),
                    create,
                },
            )
        };
        let status = to("night", true).unwrap();
        assert_eq!(status.branch.as_deref(), Some("night"));
        assert_eq!(status.branches, ["main", "night"]);
        put(root.dir(), "src/tax.js", "night\n");
        commit_all(root.dir(), "Night");
        put(root.dir(), "src/tax.js", "not saved in git\n");
        let error = to("main", false).unwrap_err();
        assert_eq!(error.code, ErrorCode::GitRefused);
        assert!(error.detail.unwrap().contains("src/tax.js"));
        assert_eq!(
            to("nowhere", false).unwrap_err().code,
            ErrorCode::GitRefused
        );
        for name in ["-f", "--force", "a b", "", "@{-1}", "a..b"] {
            assert_eq!(
                to(name, false).unwrap_err().code,
                ErrorCode::BadRequest,
                "{name}"
            );
        }
    }

    #[test]
    fn a_folder_without_git_and_one_without_commits() {
        let all = tempfile::tempdir().unwrap();
        let root = Root::new(all.path()).unwrap();
        assert_eq!(status(&root).unwrap_err().code, ErrorCode::NoGit);
        repo(root.dir());
        put(root.dir(), "a", "a\n");
        let ask = GitAskLog {
            path: None,
            limit: 5,
        };
        assert_eq!(log(&root, &ask).unwrap().commits.len(), 0);
        assert_eq!(status(&root).unwrap().branches, ["main"]);
        assert_eq!(
            commit(&root, "Nothing").unwrap_err().code,
            ErrorCode::GitRefused
        );
        stage(&root, &["a".into()]).unwrap();
        let status = unstage(&root, &["a".into()]).unwrap();
        assert_eq!(marks(&status), [("a", None, Some(GitMark::Untracked))]);
        assert_eq!(stage(&root, &[]).unwrap_err().code, ErrorCode::BadRequest);
        assert_eq!(
            stage(&root, &["../x".into()]).unwrap_err().code,
            ErrorCode::Outside
        );
    }

    #[test]
    fn a_folder_inside_a_repository_sees_only_itself() {
        let (_all, root) = project();
        put(root.dir(), "src/tax.js", "x\n");
        put(root.dir(), "top.txt", "x\n");
        let inner = Root::new(&root.dir().join("src")).unwrap();
        assert_eq!(
            marks(&status(&inner).unwrap()),
            [("tax.js", None, Some(GitMark::Changed))]
        );
        stage(&inner, &["tax.js".into()]).unwrap();
        stage(&root, &["top.txt".into()]).unwrap();
        let error = commit(&inner, "Half").unwrap_err();
        assert_eq!(error.detail.as_deref(), Some("top.txt"));
        unstage(&root, &["top.txt".into()]).unwrap();
        assert!(commit(&inner, "Mine").unwrap().files.is_empty());
    }

    #[test]
    fn a_conflict_is_shown_as_one() {
        let (_all, root) = project();
        git(root.dir(), &["switch", "-qc", "other"]);
        put(root.dir(), "src/tax.js", "theirs\n");
        commit_all(root.dir(), "Theirs");
        git(root.dir(), &["switch", "-q", "main"]);
        put(root.dir(), "src/tax.js", "ours\n");
        commit_all(root.dir(), "Ours");
        let _ = Command::new("git")
            .args(["merge", "-q", "other"])
            .current_dir(root.dir())
            .output();
        assert_eq!(
            marks(&status(&root).unwrap()),
            [("src/tax.js", None, Some(GitMark::Conflict))]
        );
        let ask = GitAskDiff {
            path: "src/tax.js".into(),
            staged: false,
        };
        let files = diff(&root, &ask).unwrap().files;
        assert_eq!(files[0].mark, GitMark::Conflict);
        assert!(files[0].hunks[0].lines.iter().any(|l| l.text == "theirs"));
    }

    #[test]
    fn a_line_that_looks_like_a_head_is_a_line() {
        let out = b"diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1,2 +1,2 @@ fn\n--- a\n+@@ -1 +1 @@\r\n same\n\\ No newline at end of file\n@@ -9 +9 @@\n-a\n+b\n";
        let (all, binary) = hunks(out);
        assert!(!binary);
        assert_eq!(all.len(), 2);
        assert_eq!(all[0].lines[0].text, "-- a");
        assert_eq!(all[0].lines[1].text, "@@ -1 +1 @@");
        assert_eq!(all[1].old_start, 9);
        assert!(hunks(b"Binary files a/x and b/x differ\n").1);
    }
}
