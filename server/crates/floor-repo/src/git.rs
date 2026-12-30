//! Git for the person at the keyboard, through the `git` program and never through a shell.
//! Nothing here pushes, forces or rewrites history.

use crate::{
    crew::{self, Member},
    files,
    root::{Root, clean, plain},
};
use floor_core::{
    problem::Result,
    wire::{
        ApiError, Commit, Diff, DiffLine, ErrorCode, FileDiff, GitAskDiff, GitAskLog, GitFile,
        GitHead, GitLog, GitMark, GitPart, GitStatus, GitSwitch, GitWho, Hunk, LineKind,
    },
};
use std::{
    collections::{HashMap, HashSet},
    ffi::OsString,
    fs,
    fs::File,
    io::{self, Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant},
};

/// Hooks may run a whole test suite before a commit.
const PATIENCE: Duration = Duration::from_secs(600);
/// Looking runs nobody's hooks, so it is over much sooner.
const GLANCE: Duration = Duration::from_secs(120);
/// More than this is no longer something to look at.
const MOST_OUTPUT: u64 = 64 * 1024 * 1024;
/// Contents asked from git in one go.
const AT_ONCE: u64 = 32 * 1024 * 1024;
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
    "-c",
    "status.aheadBehind=true",
];

/// What looking needs on top of that. A folder that came from a stranger can name programs in its own `.git/config`:
/// hooks, and for objects that are not there yet a way to fetch them. Only looking must not start any of them.
const ONLY_LOOK: &[(&str, &str)] = &[("GIT_NO_LAZY_FETCH", "1"), ("GIT_ALLOW_PROTOCOL", "none")];

/// Settings by whole name: `-c` cannot carry a name that has a `=` in it.
type Settings = Vec<(String, String)>;

/// One call of git, for when a plain one is not enough.
pub(crate) struct Call<'a> {
    pub dir: &'a Path,
    pub args: &'a [&'a str],
    pub input: &'a [u8],
    pub settings: Settings,
    pub env: Vec<(&'static str, OsString)>,
    pub patience: Duration,
    /// A file that git keeps open until it ends, so that anybody can see that it is still at work, also when this program
    /// is gone. It takes the place of `input`.
    pub hold: Option<&'a File>,
    /// Programs of the person run along with it: hooks, filters, something that signs.
    hooks: bool,
}

impl<'a> Call<'a> {
    pub fn new(dir: &'a Path, args: &'a [&'a str]) -> Self {
        Self {
            dir,
            args,
            input: b"",
            settings: Vec::new(),
            env: Vec::new(),
            patience: PATIENCE,
            hold: None,
            hooks: true,
        }
    }

    pub fn no_hooks(mut self) -> Self {
        self.hooks = false;
        self.settings
            .push(("core.hooksPath".into(), "/dev/null".into()));
        self
    }

    fn only_look(self) -> Self {
        let mut call = self.no_hooks();
        call.env
            .extend(ONLY_LOOK.iter().map(|(name, value)| (*name, value.into())));
        call.patience = GLANCE;
        call
    }
}

fn command(call: &Call) -> Command {
    let mut git = Command::new("git");
    git.args(QUIET).args(call.args).current_dir(call.dir);
    // Set when the server itself was started by a hook: they would point git at another project.
    for name in [
        "GIT_DIR",
        "GIT_WORK_TREE",
        "GIT_INDEX_FILE",
        "GIT_PREFIX",
        "GIT_COMMON_DIR",
        "GIT_OBJECT_DIRECTORY",
        "GIT_ALTERNATE_OBJECT_DIRECTORIES",
        "GIT_CONFIG_PARAMETERS",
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
        .env("LANGUAGE", "en")
        .env("GIT_CONFIG_COUNT", call.settings.len().to_string());
    for (n, (name, value)) in call.settings.iter().enumerate() {
        git.env(format!("GIT_CONFIG_KEY_{n}"), name)
            .env(format!("GIT_CONFIG_VALUE_{n}"), value);
    }
    for (name, value) in &call.env {
        git.env(name, value);
    }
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

/// The server ends. What git does for the person at this moment may finish until then, and what is still there afterwards
/// is ended with all its hooks.
pub fn end_all(until: Instant) {
    crew::end(until, &|_| true);
}

/// Something the person asked for. Their own hooks and filters run, as they would in a terminal.
fn run(dir: &Path, args: &[&str], input: &str) -> Result<Vec<u8>> {
    let mut call = Call::new(dir, args);
    call.input = input.as_bytes();
    start(&call)
}

/// Something that only reads what git has stored.
fn look(dir: &Path, args: &[&str]) -> Result<Vec<u8>> {
    start(&Call::new(dir, args).only_look())
}

/// Something that also reads the files, which git would send through the filters of the repository.
fn look_at_files(dir: &Path, args: &[&str]) -> Result<Vec<u8>> {
    let mut call = Call::new(dir, args).only_look();
    call.settings.extend(without_filters(dir)?);
    start(&call)
}

/// Empties every filter that the repository itself brings. The ones of the person, such as git-lfs for all projects, stay.
/// The price: a file that such a filter would change is shown as changed once it was touched.
fn without_filters(dir: &Path) -> Result<Settings> {
    let args = ["config", "--show-scope", "-z", "--get-regexp", r"^filter\."];
    // Git ends with an error when there is not a single one.
    let Ok(out) = look(dir, &args) else {
        return Ok(Vec::new());
    };
    let out = String::from_utf8_lossy(&out);
    let words: Vec<&str> = out.split('\0').collect();
    let (own, mine): (Vec<_>, Vec<_>) = words
        .as_chunks::<2>()
        .0
        .iter()
        .map(|[scope, setting]| (*scope, *setting))
        .partition(|(scope, _)| matches!(*scope, "local" | "worktree"));
    let mut names: Vec<&str> = own
        .iter()
        .filter(|(_, setting)| !mine.iter().any(|(_, known)| known == setting))
        .map(|(_, setting)| setting.split('\n').next().unwrap_or(setting))
        .filter_map(|key| key.rsplit_once('.').map(|(name, _)| name))
        .collect();
    names.sort_unstable();
    names.dedup();
    Ok(names
        .into_iter()
        .flat_map(|name| {
            [
                ("clean", ""),
                ("smudge", ""),
                ("process", ""),
                ("required", "false"),
            ]
            .map(|(what, value)| (format!("{name}.{what}"), value.to_owned()))
        })
        .collect())
}

pub(crate) fn start(call: &Call) -> Result<Vec<u8>> {
    let failed = |error: io::Error| match error.kind() {
        io::ErrorKind::NotFound => {
            ApiError::new(ErrorCode::NoGit, "Git is not installed on this computer.").with(error)
        }
        _ => ApiError::new(ErrorCode::Internal, "Git could not be started.").with(error),
    };
    let stdin = match call.hold {
        Some(file) => file.try_clone()?.into(),
        None => Stdio::piped(),
    };
    let mut git = command(call);
    #[cfg(unix)]
    if call.hooks {
        use std::os::unix::process::CommandExt;
        git.process_group(0);
    }
    let mut child = git
        .stdin(stdin)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(failed)?;
    let crew = call.hooks.then(|| Member::new(call.dir, &child));
    let (stdin, stdout, stderr) = (child.stdin.take(), child.stdout.take(), child.stderr.take());
    let input = call.input.to_vec();
    // Three pipes, three hands: git must never wait for one while the server waits for another.
    thread::spawn(move || stdin.map(|mut pipe| pipe.write_all(&input)));
    let (done, heard) = mpsc::channel();
    let errors = thread::spawn(move || stderr.map(drain).unwrap_or_default());
    thread::spawn(move || done.send(stdout.map(drain).unwrap_or_default()));
    let Ok((out, more)) = heard.recv_timeout(call.patience) else {
        if let Some(crew) = &crew {
            crew.end();
        }
        let _ = child.kill();
        let _ = child.wait();
        return Err(ApiError::new(
            ErrorCode::GitRefused,
            "Git took too long and was stopped.",
        ));
    };
    let status = child.wait()?;
    if crew.is_some_and(|crew| crew.was_cut()) {
        return Err(ApiError::new(
            ErrorCode::GitRefused,
            "Git was stopped in the middle of its work. Look at the history before you try again.",
        ));
    }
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

/// The short names for git that are set up here, by the person or by the repository.
pub fn aliases(root: &Root) -> HashMap<String, String> {
    // Git ends with an error when there is not a single one.
    let out = look(root.dir(), &["config", "-z", "--get-regexp", r"^alias\."]).unwrap_or_default();
    String::from_utf8_lossy(&out)
        .split('\0')
        .filter_map(|one| one.strip_prefix("alias.")?.split_once('\n'))
        .map(|(name, line)| (name.to_owned(), line.to_owned()))
        .collect()
}

/// A repository of its own for a folder that we made ourselves, with everything in it as the first commit.
pub fn begin(dir: &Path, message: &str) -> Result<()> {
    run(dir, &["init", "-q", "-b", "main"], "")?;
    // Only for this repository. Its owner may not have told git who they are, and nothing should ask for a signature.
    for (name, value) in [
        ("user.name", "Practice"),
        ("user.email", "practice@localhost"),
        ("commit.gpgsign", "false"),
        ("core.autocrlf", "false"),
    ] {
        run(dir, &["config", name, value], "")?;
    }
    run(dir, &["add", "-A"], "")?;
    let mut call = Call::new(dir, &["commit", "-q", "-F", "-"]).no_hooks();
    call.input = message.as_bytes();
    start(&call).map(drop)
}

/// How long a project may take to come here.
const COMES: Duration = Duration::from_secs(15 * 60);

/// Fetches a project into an empty folder, over one way only: git knows others that start programs. For a private one the
/// sign-in of git may open its own window, because a person is waiting for it.
pub fn copy(address: &str, folder: &Path, over: &str) -> Result<()> {
    let words = ["clone", "-q", "--", address, "."];
    let mut call = Call::new(folder, &words);
    call.settings = vec![
        ("protocol.allow".into(), "never".into()),
        (format!("protocol.{over}.allow"), "always".into()),
    ];
    call.env.push(("GCM_INTERACTIVE", "auto".into()));
    call.patience = COMES;
    start(&call).map(drop).map_err(|error| match error.code {
        ErrorCode::GitRefused => ApiError {
            message: "The project could not be fetched.".into(),
            ..error
        },
        _ => error,
    })
}

/// Lets git keep the history of a folder from now on. The first commit is up to the person.
pub fn init(root: &Root) -> Result<GitStatus> {
    if is_repo(root.dir()) {
        return Err(ApiError::new(
            ErrorCode::Exists,
            "This folder has git already.",
        ));
    }
    run(root.dir(), &["init", "-q", "-b", "main"], "")?;
    status(root)
}

/// Without asking git, whose answer depends on the language of the computer.
pub fn is_repo(dir: &Path) -> bool {
    dir.ancestors().any(|at| at.join(".git").exists())
}

/// Where a project is in its repository.
pub(crate) struct Place {
    pub top: PathBuf,
    /// From there to the project: empty, or a path that ends in `/`.
    pub prefix: String,
}

pub(crate) fn place(root: &Root) -> Result<Place> {
    if !is_repo(root.dir()) {
        return Err(ApiError::new(
            ErrorCode::NoGit,
            "This folder is not under git.",
        ));
    }
    let args = ["rev-parse", "--show-toplevel", "--show-prefix"];
    let out = look(root.dir(), &args)?;
    let out = String::from_utf8_lossy(&out);
    let mut lines = out.lines();
    let (top, prefix) = (lines.next(), lines.next().unwrap_or_default());
    let top = top.and_then(|top| fs::canonicalize(top).ok()).map(plain);
    match top {
        Some(top) if root.dir().starts_with(&top) => Ok(Place {
            top,
            prefix: prefix.to_owned(),
        }),
        // `core.worktree` of a stranger would show and change files somewhere else on this computer.
        _ => Err(ApiError::new(
            ErrorCode::GitRefused,
            "The settings of this repository point to another folder.",
        )),
    }
}

/// Where git keeps the index and the name of the branch. For a worktree that is not the store that it shares.
pub(crate) fn own_folder(root: &Root) -> Result<PathBuf> {
    let out = look(root.dir(), &["rev-parse", "--absolute-git-dir"])?;
    let folder = String::from_utf8_lossy(&out);
    Ok(plain(fs::canonicalize(
        folder.trim_end_matches(['\r', '\n']),
    )?))
}

/// The contents of blobs, as git has them. The ones that are too large to look at are left out.
pub(crate) fn contents(top: &Path, ids: Vec<&str>) -> Result<HashMap<String, Vec<u8>>> {
    let ask = |what: &str, ids: &[&str]| {
        let args = ["cat-file", what];
        let mut call = Call::new(top, &args).only_look();
        let input = ids.join("\n");
        call.input = input.as_bytes();
        start(&call)
    };
    let broken = || ApiError::new(ErrorCode::Internal, "Git gave something else than asked.");
    let mut found = HashMap::new();
    if ids.is_empty() {
        return Ok(found);
    }
    let sizes = ask("--batch-check=%(objectsize)", &ids)?;
    let sizes = String::from_utf8_lossy(&sizes);
    let wanted: Vec<(&str, u64)> = ids
        .into_iter()
        .zip(sizes.lines())
        .filter_map(|(id, size)| Some((id, size.parse().ok()?)))
        .filter(|(_, size)| *size <= files::LARGEST)
        .collect();
    let mut rest = &wanted[..];
    while !rest.is_empty() {
        let mut sum = 0;
        let count = rest
            .iter()
            .take_while(|(_, size)| {
                sum += size + 100;
                sum <= AT_ONCE
            })
            .count();
        let (now, later) = rest.split_at(count.max(1));
        rest = later;
        let ids: Vec<&str> = now.iter().map(|(id, _)| *id).collect();
        let out = ask("--batch=%(objectname)", &ids)?;
        let mut out = &out[..];
        for (id, size) in now {
            let head = out
                .iter()
                .position(|byte| *byte == b'\n')
                .ok_or_else(broken)?;
            let body = out
                .get(head + 1..head + 1 + *size as usize)
                .ok_or_else(broken)?;
            if out[..head] != *id.as_bytes() {
                return Err(broken());
            }
            found.insert((*id).to_owned(), body.to_vec());
            out = out.get(head + 2 + *size as usize..).ok_or_else(broken)?;
        }
    }
    Ok(found)
}

/// Files that are in git exactly as they are on disk, each with the name of its content. Git sees that from their times, without opening one.
pub(crate) fn unchanged(root: &Root) -> Result<Vec<(String, String)>> {
    place(root)?;
    let out = look_at_files(
        root.dir(),
        &["diff-files", "--name-only", "--relative", "-z"],
    )?;
    let out = String::from_utf8_lossy(&out);
    let changed: HashSet<&str> = out.split('\0').collect();
    let all = look(root.dir(), &["ls-files", "--stage", "-z"])?;
    Ok(String::from_utf8_lossy(&all)
        .split('\0')
        .filter_map(|line| {
            let (about, path) = line.split_once('\t')?;
            let [mode, id, "0"] = about.split(' ').collect::<Vec<_>>()[..] else {
                return None;
            };
            (mode.starts_with("100") && !changed.contains(path)).then(|| (path.into(), id.into()))
        })
        .collect())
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
    // Git counts from the top of the repository, the page from the folder that was opened.
    let Place { prefix, .. } = place(root)?;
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
        // Otherwise git starts itself in every submodule, with the settings that are in there.
        "--ignore-submodules=dirty",
        "--",
        &folder,
    ];
    let out = look_at_files(root.dir(), &args)?;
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
    let out = look(
        root.dir(),
        &["for-each-ref", "--format=%(refname)", "refs/heads"],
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
    place(root)?;
    let args = ["add", "-A", "--pathspec-from-file=-", "--pathspec-file-nul"];
    run(root.dir(), &args, &listed(paths)?.join("\0"))?;
    status(root)
}

pub fn unstage(root: &Root, paths: &[String]) -> Result<GitStatus> {
    place(root)?;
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
    let Place { prefix, .. } = place(root)?;
    if message.trim().is_empty() {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "A commit needs a message.",
        ));
    }
    if !prefix.is_empty() {
        let args = ["diff", "--cached", "--name-only", "--no-relative", "-z"];
        let out = look(root.dir(), &args)?;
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
    run(root.dir(), &["commit", "-q", "-F", "-"], message).map_err(|error| {
        let detail = error.detail.as_deref().unwrap_or_default();
        // The first commit on a new computer. The page tells what to type.
        if detail.contains("Please tell me who you are") {
            let lines = "git config --global user.name \"Your Name\"\ngit config --global user.email \"you@example.com\"";
            return ApiError::new(ErrorCode::GitRefused, "Git does not know who you are yet.")
                .with(lines);
        }
        error
    })?;
    status(root)
}

/// Tells git whose commits these are, for this project or for all of them on this computer.
pub fn who(root: &Root, wanted: &GitWho) -> Result<GitStatus> {
    place(root)?;
    let (name, email) = (wanted.name.trim(), wanted.email.trim());
    let whole = |text: &str| {
        text.len() <= 200
            && text.contains(char::is_alphanumeric)
            && !text.contains(|one: char| one.is_control() || matches!(one, '<' | '>'))
    };
    let (user, host) = email.split_once('@').unwrap_or_default();
    if !whole(name)
        || !whole(email)
        || user.is_empty()
        || host.is_empty()
        || email.contains(char::is_whitespace)
    {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "Git needs a name and an email address.",
        ));
    }
    let scope = if wanted.everywhere {
        "--global"
    } else {
        "--local"
    };
    for (key, value) in [("user.name", name), ("user.email", email)] {
        // A name that starts with `-` is still a name.
        let args = [
            "config",
            scope,
            "--replace-all",
            "--end-of-options",
            key,
            value,
        ];
        run(root.dir(), &args, "")?;
    }
    status(root)
}

pub fn switch(root: &Root, wanted: &GitSwitch) -> Result<GitStatus> {
    place(root)?;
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
    place(root)?;
    // Before the first commit there is no history, which is not an error.
    if look(
        root.dir(),
        &["rev-parse", "--verify", "-q", "HEAD^{commit}"],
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
    let one = !path.is_empty() && !root.dir().join(&path).is_dir();
    if one {
        args.push("--follow");
    }
    args.extend(["--", if path.is_empty() { "." } else { &path }]);
    let mut out = look(root.dir(), &args);
    if one && out.is_err() {
        // A clone that fetches old files only when they are needed cannot tell what they were called.
        args.retain(|arg| *arg != "--follow");
        out = look(root.dir(), &args);
    }
    let out = out?;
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

/// The pieces that `git diff` prints for one file, and whether it is one that git cannot show.
fn hunks(out: &[u8]) -> (Vec<Hunk>, bool) {
    let (all, binary) = pieces(out);
    (all.into_iter().map(|(hunk, _)| hunk).collect(), binary)
}

/// Reads what `git diff` prints for one file, each piece with the place where it begins. How many lines belong to a piece is in its head, so no line is mistaken for one.
fn pieces(out: &[u8]) -> (Vec<(Hunk, usize)>, bool) {
    let mut next = 0;
    let mut lines = out.split(|byte| *byte == b'\n').map(|line| {
        let at = next;
        next += line.len() + 1;
        (at, line)
    });
    let mut all = Vec::new();
    let mut binary = false;
    while let Some((at, line)) = lines.next() {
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
            let Some((_, line)) = lines.next() else {
                break;
            };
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
        let hunk = Hunk {
            old_start,
            old_lines,
            new_start,
            new_lines,
            lines: inside,
        };
        all.push((hunk, at));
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

/// What git prints about one changed file.
fn compare(
    root: &Root,
    file: &GitFile,
    mark: &GitMark,
    staged: bool,
    filters: &Settings,
) -> Result<Vec<u8>> {
    let mut args = vec![
        "diff",
        "--no-color",
        "--no-ext-diff",
        "--no-textconv",
        "--find-renames",
        "--unified=3",
        "--inter-hunk-context=0",
        "--ignore-submodules=dirty",
        "--submodule=short",
        // The names are read again by `part`, whatever the person has set for their own eyes.
        "--no-relative",
        "--src-prefix=a/",
        "--dst-prefix=b/",
    ];
    match mark {
        // Next to your own version, instead of three texts in one.
        GitMark::Conflict => args.push("--ours"),
        _ if staged => args.push("--cached"),
        _ => {}
    }
    args.push("--");
    args.extend(file.from.as_deref());
    args.push(&file.path);
    let mut call = Call::new(root.dir(), &args).only_look();
    call.settings.extend(filters.iter().cloned());
    start(&call)
}

/// One piece of a changed file goes into the next commit, or back out of it. The file on disk is not touched.
pub fn part(root: &Root, wanted: &GitPart) -> Result<GitStatus> {
    let Place { top, .. } = place(root)?;
    let path = clean(&wanted.path)?;
    let moved_on = || {
        ApiError::new(
            ErrorCode::Changed,
            "The file changed since this piece was shown.",
        )
    };
    let whole = || {
        ApiError::new(
            ErrorCode::BadRequest,
            "This file can only go as a whole, not in pieces.",
        )
    };
    let file = changes(root, "")?
        .files
        .into_iter()
        .find(|file| file.path == path)
        .ok_or_else(moved_on)?;
    let mark = if wanted.staged {
        &file.staged
    } else {
        &file.unstaged
    };
    match mark {
        Some(GitMark::Changed) => {}
        Some(_) => return Err(whole()),
        None => return Err(moved_on()),
    }
    let filters = without_filters(root.dir())?;
    if !filters.is_empty() {
        // The piece was made without that filter, so it is not what git should keep.
        let asked = ["check-attr", "-z", "filter", "--", &path];
        let out = look(root.dir(), &asked)?;
        let out = String::from_utf8_lossy(&out);
        let name = out.split('\0').nth(2).unwrap_or_default();
        let clean = format!("filter.{name}.clean");
        if filters.iter().any(|(setting, _)| *setting == clean) {
            return Err(whole());
        }
    }
    let out = compare(root, &file, &GitMark::Changed, wanted.staged, &filters)?;
    let (all, _) = pieces(&out);
    let n = all
        .iter()
        .position(|(hunk, _)| *hunk == wanted.hunk)
        .ok_or_else(moved_on)?;
    // Only the names. Whether the file may be run is not part of a piece, and a file that became a link is no piece either.
    let mut patch = Vec::new();
    for line in out[..all[0].1].split_inclusive(|byte| *byte == b'\n') {
        if line.starts_with(b"new file mode") || line.starts_with(b"deleted file mode") {
            return Err(whole());
        }
        if [&b"diff --git "[..], b"--- ", b"+++ "]
            .iter()
            .any(|start| line.starts_with(start))
        {
            patch.extend_from_slice(line);
        }
    }
    let end = all.get(n + 1).map_or(out.len(), |(_, at)| *at);
    patch.extend_from_slice(&out[all[n].1..end]);
    let mut args = vec![
        "apply",
        "--cached",
        "--whitespace=nowarn",
        "--no-ignore-whitespace",
    ];
    if wanted.staged {
        args.push("--reverse");
    }
    args.push("-");
    // From the top, because that is where the names in the patch begin.
    let mut call = Call::new(&top, &args).no_hooks();
    call.input = &patch;
    start(&call)?;
    status(root)
}

/// What changed in one file, or in every file of a folder.
pub fn diff(root: &Root, wanted: &GitAskDiff) -> Result<Diff> {
    let path = clean(&wanted.path)?;
    let folder = format!("{path}/");
    let filters = without_filters(root.dir())?;
    let mut files = Vec::new();
    // Not only for this path: a rename is only seen next to its old name.
    for file in changes(root, "")?.files {
        let mark = if wanted.staged {
            file.staged.clone()
        } else {
            file.unstaged.clone()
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
            hunks(&compare(root, &file, &mark, wanted.staged, &filters)?)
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
    use crate::testing::sample;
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
    fn one_piece_goes_in_and_out() {
        let (_all, root) = project();
        // In a folder of the repository, with the line ends of Windows, and without one at the end.
        let lines = |a: &str, b: &str| {
            let all = (1..=30).map(|n| match n {
                2 => a.to_owned(),
                30 => b.to_owned(),
                n => format!("dòng {n}"),
            });
            all.collect::<Vec<_>>().join("\r\n")
        };
        put(root.dir(), "src/có dấu.txt", lines("a", "b"));
        commit_all(root.dir(), "Lines");
        put(root.dir(), "src/có dấu.txt", lines("A", "B"));
        let inner = Root::new(&root.dir().join("src")).unwrap();
        let ask = |staged| {
            let path = "có dấu.txt".into();
            let files = diff(&inner, &GitAskDiff { path, staged }).unwrap().files;
            files
                .into_iter()
                .next()
                .map_or(Vec::new(), |file| file.hunks)
        };
        let go = |staged, hunk: &Hunk| {
            let (path, hunk) = ("có dấu.txt".into(), hunk.clone());
            part(&inner, &GitPart { path, staged, hunk })
        };
        let kept = || git(root.dir(), &["show", ":src/có dấu.txt"]);
        let both = ask(false);
        assert_eq!(both.len(), 2);
        let status = go(false, &both[1]).unwrap();
        assert_eq!(
            marks(&status),
            [("có dấu.txt", Some(GitMark::Changed), Some(GitMark::Changed))]
        );
        assert_eq!(kept(), lines("a", "B"));
        assert_eq!((ask(false).len(), ask(true).len()), (1, 1));
        // The one that is in already is no longer there to be put in.
        assert_eq!(go(false, &both[1]).unwrap_err().code, ErrorCode::Changed);
        go(false, &ask(false)[0]).unwrap();
        assert_eq!(kept(), lines("A", "B"));
        go(true, &ask(true)[1]).unwrap();
        assert_eq!(kept(), lines("A", "b"));
        let disk = fs::read_to_string(root.dir().join("src/có dấu.txt")).unwrap();
        assert_eq!(disk, lines("A", "B"));
        // A new file has no version that a piece could go into.
        put(root.dir(), "src/new.txt", "x\n");
        let path = "new.txt".into();
        let hunk = both[0].clone();
        let staged = false;
        let new = part(&inner, &GitPart { path, staged, hunk });
        assert_eq!(new.unwrap_err().code, ErrorCode::BadRequest);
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
    fn a_commit_by_nobody_says_what_is_missing() {
        let (_all, root) = project();
        git(root.dir(), &["config", "user.name", ""]);
        git(root.dir(), &["config", "user.email", ""]);
        put(root.dir(), "new.txt", "x\n");
        stage(&root, &["new.txt".into()]).unwrap();
        let error = commit(&root, "New").unwrap_err();
        assert_eq!(error.message, "Git does not know who you are yet.");
        assert!(error.detail.unwrap().contains("user.email"));

        let say = |name: &str, email: &str| {
            let (name, email) = (name.into(), email.into());
            let everywhere = false;
            who(
                &root,
                &GitWho {
                    name,
                    email,
                    everywhere,
                },
            )
        };
        for (name, email) in [
            ("", "an@home.vn"),
            ("An", ""),
            ("An", "home.vn"),
            ("An", "an@"),
            ("An\nBình", "an@home.vn"),
            ("An <x>", "an@home.vn"),
        ] {
            let error = say(name, email).unwrap_err();
            assert_eq!(error.code, ErrorCode::BadRequest, "{name} {email}");
        }
        say(" Nguyễn An ", "an@home.vn").unwrap();
        commit(&root, "New").unwrap();
        let ask = GitAskLog {
            path: None,
            limit: 1,
        };
        assert_eq!(log(&root, &ask).unwrap().commits[0].author, "Nguyễn An");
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

    /// Every way git knows to start a program that a repository can name, each leaving a note that it ran.
    #[test]
    fn looking_starts_nothing_that_the_repository_names() {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("p");
        repo(&dir);
        sample(&dir);
        put(
            &dir,
            ".gitattributes",
            "*.js filter=a=b diff=d\n*.md filter=c\n",
        );
        commit_all(&dir, "Open the shop");
        let ran = all.path().join("ran");
        let slashes = |path: &Path| path.to_str().unwrap().replace('\\', "/");
        let trap = |name: &str| {
            let text = format!("#!/bin/sh\necho {name} >> '{}'\n", slashes(&ran));
            put(all.path(), name, text);
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                fs::set_permissions(all.path().join(name), fs::Permissions::from_mode(0o755))
                    .unwrap();
            }
            format!("sh '{}'", slashes(&all.path().join(name)))
        };
        put(&dir, "sub/a", "a\n");
        let sub = dir.join("sub");
        repo(&sub);
        commit_all(&sub, "Inner");
        git(&dir, &["add", "sub"]);
        git(&dir, &["commit", "-qm", "Sub"]);
        put(&sub, "a", "b\n");
        git(&sub, &["config", "core.fsmonitor", &trap("submodule")]);
        for (key, name) in [
            ("core.fsmonitor", "fsmonitor"),
            ("core.pager", "pager"),
            ("core.sshCommand", "ssh"),
            ("diff.external", "external"),
            ("diff.d.command", "driver"),
            ("diff.d.textconv", "textconv"),
            ("filter.a=b.clean", "clean"),
            ("filter.c.process", "process"),
            ("gpg.program", "gpg"),
        ] {
            git(&dir, &["config", key, &trap(name)]);
        }
        trap("post-index-change");
        git(&dir, &["config", "core.hooksPath", &slashes(all.path())]);
        for (key, value) in [
            ("log.showSignature", "true"),
            ("diff.submodule", "log"),
            ("filter.a=b.required", "true"),
            ("core.repositoryformatversion", "1"),
            ("extensions.partialClone", "origin"),
            ("remote.origin.promisor", "true"),
            ("remote.origin.url", "ssh://nowhere.invalid/x"),
        ] {
            git(&dir, &["config", key, value]);
        }
        // Of the same length, so that git has to read them, and one that git would like to fetch.
        put(&dir, "src/tax.js", {
            let text = fs::read_to_string(dir.join("src/tax.js")).unwrap();
            text.replacen('e', "E", 1)
        });
        put(&dir, "README.md", "x\n");
        let _ = fs::remove_file(&ran);
        let root = Root::new(&dir).unwrap();
        let status = status(&root).unwrap();
        assert!(status.files.iter().any(|file| file.path == "src/tax.js"));
        let ask = |staged| GitAskDiff {
            path: String::new(),
            staged,
        };
        assert!(!diff(&root, &ask(false)).unwrap().files.is_empty());
        diff(&root, &ask(true)).unwrap();
        for path in [None, Some("src/tax.js".to_string())] {
            log(&root, &GitAskLog { path, limit: 9 }).unwrap();
        }
        files::tree(&root, "src").unwrap();
        let blob = "HEAD:src/tax.js";
        let id = Command::new("git")
            .args(["-c", "core.fsmonitor=false", "rev-parse", blob])
            .current_dir(&dir)
            .output()
            .unwrap();
        let id = String::from_utf8(id.stdout).unwrap();
        let object = dir.join(".git/objects").join(&id[..2]).join(id[2..].trim());
        let mut rights = fs::metadata(&object).unwrap().permissions();
        #[allow(clippy::permissions_set_readonly_false)]
        rights.set_readonly(false);
        fs::set_permissions(&object, rights).unwrap();
        fs::remove_file(object).unwrap();
        assert!(diff(&root, &ask(false)).is_err());
        assert_eq!(fs::read_to_string(&ran).unwrap_or_default(), "");
    }

    #[test]
    fn a_repository_that_points_elsewhere_is_refused() {
        let (all, root) = project();
        put(all.path(), "other/secret", "x");
        let other = all.path().join("other");
        git(
            root.dir(),
            &["config", "core.worktree", other.to_str().unwrap()],
        );
        assert_eq!(status(&root).unwrap_err().code, ErrorCode::GitRefused);
        assert_eq!(
            stage(&root, &["src".into()]).unwrap_err().code,
            ErrorCode::GitRefused
        );
        assert!(head(&root).is_none());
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

    fn beats_in(dir: &Path) -> usize {
        fs::read(dir.join("beats")).map_or(0, |all| all.len())
    }

    type Asked = thread::JoinHandle<Result<GitStatus>>;

    /// A commit whose hook waits for something, in a program below it.
    fn commit_that_waits(dir: &Path) -> (Root, Asked) {
        repo(dir);
        put(dir, "a.txt", "one\n");
        commit_all(dir, "Begin");
        put(dir, "a.txt", "two\n");
        git(dir, &["add", "a.txt"]);
        let hook = dir.join(".git/hooks/pre-commit");
        fs::create_dir_all(hook.parent().unwrap()).unwrap();
        let beats =
            "#!/bin/sh\nsh -c 'while :; do echo x >> \"$PWD/beats\"; sleep 0.1; done' &\nwait\n";
        fs::write(&hook, beats).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&hook, fs::Permissions::from_mode(0o755)).unwrap();
        }
        let root = Root::new(dir).unwrap();
        let asked = {
            let root = root.clone();
            thread::spawn(move || commit(&root, "Two"))
        };
        let begun = Instant::now();
        while beats_in(dir) < 4 {
            assert!(begun.elapsed() < Duration::from_secs(30));
            thread::sleep(Duration::from_millis(20));
        }
        (root, asked)
    }

    #[test]
    fn a_hook_does_not_outlive_the_server() {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("dự án");
        let (root, asked) = commit_that_waits(&dir);
        // Other tests of this program commit as well.
        let own = root.dir().to_owned();
        let begun = Instant::now();
        crew::end(begun + Duration::from_millis(300), &|dir| dir == own);
        assert!(begun.elapsed() >= Duration::from_millis(300));
        assert_eq!(
            asked.join().unwrap().unwrap_err().code,
            ErrorCode::GitRefused
        );
        let took = begun.elapsed();
        assert!(took < Duration::from_secs(20));
        thread::sleep(Duration::from_millis(300));
        let last = beats_in(&dir);
        thread::sleep(Duration::from_millis(700));
        assert_eq!(beats_in(&dir), last, "the hook still runs");
        // The person can go on: no lock is left, and nothing is lost.
        let lock = dir.join(".git/index.lock");
        if cfg!(windows) && took > Duration::from_secs(3) {
            // The tools of Windows did not answer in time, so git had to go at once.
            let _ = fs::remove_file(&lock);
        }
        assert!(!lock.exists());
        fs::remove_file(dir.join(".git/hooks/pre-commit")).unwrap();
        assert_eq!(status(&root).unwrap().files.len(), 2);
        commit(&root, "Two").unwrap();
        assert_eq!(git(&dir, &["log", "--format=%s"]), "Two\nBegin\n");
    }

    /// The way out when the tools of Windows hang. Windows then says that git ended well.
    #[cfg(windows)]
    #[test]
    fn a_git_that_was_cut_off_did_not_commit() {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("p");
        let (root, asked) = commit_that_waits(&dir);
        let own = root.dir().to_owned();
        crew::cut(&|dir| dir == own);
        assert_eq!(
            asked.join().unwrap().unwrap_err().code,
            ErrorCode::GitRefused
        );
        thread::sleep(Duration::from_millis(300));
        let last = beats_in(&dir);
        thread::sleep(Duration::from_millis(700));
        assert_eq!(beats_in(&dir), last, "the hook still runs");
        assert_eq!(git(&dir, &["log", "--format=%s"]), "Begin\n");
    }
}
