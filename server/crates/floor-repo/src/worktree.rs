//! A folder for every agent, away from the files of the person. Each is a worktree of git: it shares the history of the
//! project, and nothing else. The branch, the index and the files of the person are only ever read here.
//!
//! In the folder `floors` of the data folder there is `<key>.json`, the record, and `<key>`, the files. The record is
//! written first and goes last, so whatever is left after a crash has one and can be cleaned up, and a folder without
//! one is somebody else's.

use crate::{
    files::walker,
    git::{self, Call, Place},
    root::{Root, plain},
    write::replace,
};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use ignore::WalkState;
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File},
    hash::{BuildHasher, RandomState},
    io::{self, Write},
    path::{Path, PathBuf},
    sync::{Mutex, PoisonError},
};
use tempfile::NamedTempFile;

/// Branches live in `refs/heads`, so these are in no list of them.
const OURS: &str = "refs/floor-six";
/// How many floors may have the same job and agent.
const MOST_ALIKE: usize = 1000;

/// What the agents of a job begin with: the files as the person has them now, saved in git or not.
#[derive(Debug, Clone)]
pub struct Start {
    project: PathBuf,
    top: PathBuf,
    prefix: String,
    commit: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Floor {
    /// The name of its folder.
    pub key: String,
    pub job: String,
    pub agent: String,
    /// The project folder of the person.
    pub project: PathBuf,
    /// The top of the repository that the project is in.
    pub top: PathBuf,
    /// From there to the project: empty, or a path that ends in `/`.
    pub prefix: String,
    /// The commit it began with.
    pub start: String,
    /// Keeps that commit from being cleaned up by git.
    reference: String,
    /// Where git keeps the index of this worktree. Not read from the folder again: an agent can write there.
    admin: Option<PathBuf>,
}

pub struct Floors {
    dir: PathBuf,
}

fn not_ours(why: &str) -> ApiError {
    ApiError::new(ErrorCode::NotAllowed, why)
}

fn is_name(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 40
        && !text.starts_with('-')
        && text
            .bytes()
            .all(|one| one.is_ascii_lowercase() || one.is_ascii_digit() || one == b'-')
}

fn word(out: &[u8]) -> String {
    String::from_utf8_lossy(out).trim().to_owned()
}

fn quiet<'a>(dir: &'a Path, args: &'a [&'a str]) -> Call<'a> {
    let mut call = Call::new(dir, args).no_hooks();
    for (name, value) in [
        // The data folder is long already, and Windows counts letters.
        ("core.longpaths", "true"),
        // Would leave a second file of the index in the repository.
        ("core.splitIndex", "false"),
        ("core.safecrlf", "false"),
        ("advice.addEmbeddedRepo", "false"),
        ("worktree.useRelativePaths", "false"),
    ] {
        call.settings.push((name.into(), value.into()));
    }
    call
}

/// Links to folders that git would walk into. It knows links, but not the junctions of Windows: behind one it would take
/// along whatever is there, such as files outside the project. Elsewhere there is nothing like that.
fn doors(dir: &Path) -> Vec<String> {
    if !cfg!(windows) {
        return Vec::new();
    }
    let found = Mutex::new(Vec::new());
    walker(dir).build_parallel().run(|| {
        Box::new(|entry| {
            if let Ok(entry) = entry
                && entry.file_type().is_some_and(|kind| kind.is_symlink())
                && entry.path().is_dir()
                && let Ok(path) = entry.path().strip_prefix(dir)
            {
                let path = path.to_string_lossy().replace('\\', "/");
                found
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .push(format!(":(exclude,top,literal){path}"));
            }
            WalkState::Continue
        })
    });
    found.into_inner().unwrap_or_else(PoisonError::into_inner)
}

/// All files in `dir` that are not ignored, as a tree of git. `index` is only copied: it spares git reading every file.
fn tree(dir: &Path, place: &[&str], index: &Path) -> Result<String> {
    let desk = tempfile::tempdir()?;
    let copy = desk.path().join("index");
    match fs::copy(index, &copy) {
        // Nothing was ever added.
        Err(error) if error.kind() == io::ErrorKind::NotFound => {}
        done => {
            done?;
            // Git looks into a file that is as old as its index, for it may have changed in the same second without
            // becoming longer. A copy that looks newer would hide such a change.
            let made = fs::metadata(index)?.modified()?;
            File::options()
                .write(true)
                .open(&copy)?
                .set_modified(made)?;
        }
    }
    let ask = |words: &[&str]| {
        let args = [place, words].concat();
        let mut call = quiet(dir, &args);
        call.env.push(("GIT_INDEX_FILE", copy.clone().into()));
        git::start(&call)
    };
    let doors = doors(dir);
    if doors.is_empty() {
        ask(&["add", "-A", "--", "."])?;
    } else {
        let mut args = vec!["--no-literal-pathspecs", "add", "-A", "--", "."];
        args.extend(doors.iter().map(String::as_str));
        ask(&args)?;
    }
    Ok(word(&ask(&["write-tree"])?))
}

/// Files that stand still, as a commit that no branch has.
fn commit(top: &Path, tree: &str, after: Option<&str>) -> Result<String> {
    let mut args = vec!["commit-tree", tree, "-m", "The files as they were"];
    if let Some(after) = after {
        args.extend(["-p", after]);
    }
    let mut call = quiet(top, &args);
    // Not everybody has told git who they are, and nobody ever gets to see this one.
    for name in ["GIT_AUTHOR_NAME", "GIT_COMMITTER_NAME"] {
        call.env.push((name, "floor-six".into()));
    }
    for name in ["GIT_AUTHOR_EMAIL", "GIT_COMMITTER_EMAIL"] {
        call.env.push((name, "floor-six@localhost".into()));
    }
    Ok(word(&git::start(&call)?))
}

impl Start {
    /// From the files of a floor, as [`Floors::snapshot`] gave them, for whoever goes on from there.
    pub fn at(floor: &Floor, tree: &str) -> Result<Self> {
        Ok(Self {
            project: floor.project.clone(),
            top: floor.top.clone(),
            prefix: floor.prefix.clone(),
            commit: commit(&floor.top, tree, Some(&floor.start))?,
        })
    }

    /// Where the project is now. It writes objects into the store of git and changes nothing else.
    pub fn now(root: &Root) -> Result<Self> {
        let Place { top, prefix } = git::place(root)?;
        let ask = |args: &[&str]| git::start(&quiet(&top, args)).map(|out| word(&out));
        let index = top.join(ask(&["rev-parse", "--git-path", "index"])?);
        let tree = tree(&top, &[], &index)?;
        let head = ask(&["rev-parse", "--verify", "-q", "HEAD^{commit}"]);
        let commit = commit(&top, &tree, head.ok().as_deref())?;
        Ok(Self {
            project: root.dir().into(),
            top,
            prefix,
            commit,
        })
    }
}

/// Lies beside the floors. Node looks for a `package.json` all the way up, and what the person has up there must not
/// change what the project does.
pub const LAST_PACKAGE: &str = "{}\n";

impl Floors {
    /// In the folder `floors` of `data`, which is made with the first one.
    pub fn new(data: &Path) -> Self {
        Self {
            dir: data.join("floors"),
        }
    }

    /// The real path, which is the one that git writes down.
    fn dir(&self) -> PathBuf {
        fs::canonicalize(&self.dir).map_or_else(|_| self.dir.clone(), plain)
    }

    fn record(&self, key: &str) -> PathBuf {
        self.dir.join(format!("{key}.json"))
    }

    /// The top of the files, which is the top of the repository.
    pub fn files(&self, floor: &Floor) -> PathBuf {
        self.dir().join(&floor.key)
    }

    /// Where the agent works: the project inside those files.
    pub fn folder(&self, floor: &Floor) -> PathBuf {
        self.files(floor).join(floor.prefix.trim_end_matches('/'))
    }

    fn write(&self, floor: &Floor, new: bool) -> Result<()> {
        let mut file = NamedTempFile::new_in(&self.dir)?;
        file.write_all(&serde_json::to_vec_pretty(floor).map_err(io::Error::from)?)?;
        file.as_file().sync_all()?;
        let to = self.record(&floor.key);
        if new {
            file.persist_noclobber(to).map_err(|error| error.error)?;
        } else {
            replace(file, &to)?;
        }
        Ok(())
    }

    /// One more floor that begins at `start`.
    pub fn make(&self, start: &Start, job: &str, agent: &str) -> Result<Floor> {
        if !is_name(job) || !is_name(agent) {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "That is no name for a folder.",
            ));
        }
        fs::create_dir_all(&self.dir)?;
        if self.dir().starts_with(&start.top) {
            // Every floor would hold a copy of all the others.
            return Err(not_ours("The data folder is inside the project."));
        }
        let last = self.dir.join("package.json");
        if !last.exists() {
            fs::write(last, LAST_PACKAGE)?;
        }
        let floor = self.claim(start, job, agent)?;
        match self.fill(floor.clone()) {
            Ok(floor) => Ok(floor),
            Err(error) => {
                // What is left of it still has its record, for the next cleaning.
                let _ = self.remove(&floor);
                Err(error)
            }
        }
    }

    /// Takes a name that is free, in one step, by writing its record.
    fn claim(&self, start: &Start, job: &str, agent: &str) -> Result<Floor> {
        // Another data folder may have a job of the same name in the same repository.
        let chance = RandomState::new().hash_one(std::process::id());
        for n in 1..=MOST_ALIKE {
            let key = match n {
                1 => format!("{job}-{agent}"),
                n => format!("{job}-{agent}-{n}"),
            };
            if fs::symlink_metadata(self.dir.join(&key)).is_ok() {
                continue;
            }
            let floor = Floor {
                reference: format!("{OURS}/{key}-{chance:016x}"),
                key,
                job: job.into(),
                agent: agent.into(),
                project: start.project.clone(),
                top: start.top.clone(),
                prefix: start.prefix.clone(),
                start: start.commit.clone(),
                admin: None,
            };
            match self.write(&floor, true) {
                Err(error) if error.code == ErrorCode::Exists => {}
                done => return done.map(|()| floor),
            }
        }
        Err(ApiError::new(
            ErrorCode::Exists,
            "Too many folders of this job are left.",
        ))
    }

    fn fill(&self, mut floor: Floor) -> Result<Floor> {
        let files = self.files(&floor);
        let path = files.to_str().ok_or_else(|| {
            ApiError::new(
                ErrorCode::BadRequest,
                "The path of the data folder is not Unicode.",
            )
        })?;
        // When this program is killed now, its git goes on alone, and nobody may clean up before that one ends.
        let busy = self.hold(&floor.key)?;
        let ask = |args: &[&str]| {
            let mut call = quiet(&floor.top, args);
            call.hold = Some(&busy);
            git::start(&call)
        };
        // An empty old value: it must not be there yet.
        ask(&["update-ref", &floor.reference, &floor.start, ""])?;
        ask(&["worktree", "add", "-q", "--detach", path, &floor.start])?;
        let link = fs::read_to_string(files.join(".git"))?;
        let admin = link
            .strip_prefix("gitdir: ")
            .and_then(|path| fs::canonicalize(path.trim()).ok())
            .map(plain)
            .ok_or_else(|| ApiError::new(ErrorCode::Internal, "Git made no worktree."))?;
        floor.admin = Some(admin);
        self.write(&floor, false)?;
        // Git keeps no empty folders, and the project may be one.
        fs::create_dir_all(self.folder(&floor))?;
        drop(busy);
        // One that stays by chance goes with the floor.
        let _ = fs::remove_file(self.lock(&floor.key));
        Ok(floor)
    }

    fn lock(&self, key: &str) -> PathBuf {
        self.dir.join(format!("{key}.lock"))
    }

    /// Opens the lock of a floor so that nobody else can, until everybody who got it from here has closed it. That is an
    /// error while somebody else has it.
    fn hold(&self, key: &str) -> Result<File> {
        let mut how = File::options();
        how.write(true).create(true).truncate(false);
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            how.share_mode(0);
        }
        let busy = || ApiError::new(ErrorCode::NotNow, "This folder is still being made.");
        // Anything else is no reason to wait, such as a folder in which nobody may write.
        let file = how.open(self.lock(key)).map_err(|error| {
            // Windows: somebody else has it open.
            if cfg!(windows) && matches!(error.raw_os_error(), Some(32 | 33)) {
                busy()
            } else {
                error.into()
            }
        })?;
        #[cfg(unix)]
        file.try_lock().map_err(|error| match error {
            fs::TryLockError::WouldBlock => busy(),
            fs::TryLockError::Error(error) => error.into(),
        })?;
        Ok(file)
    }

    /// Every floor with a readable record, whether its files are still there or not.
    pub fn list(&self) -> Vec<Floor> {
        let Ok(entries) = fs::read_dir(&self.dir) else {
            return Vec::new();
        };
        let mut all: Vec<Floor> = entries
            .flatten()
            .filter_map(|entry| {
                let name = entry.file_name().into_string().ok()?;
                let key = name.strip_suffix(".json")?;
                let floor: Floor = serde_json::from_slice(&fs::read(entry.path()).ok()?).ok()?;
                let own = format!("{OURS}/{key}-");
                (floor.key == key && floor.reference.starts_with(&own)).then_some(floor)
            })
            .collect();
        all.sort_by(|a, b| a.key.cmp(&b.key));
        all
    }

    /// The files of the agent as they are now, as a tree of git that can be compared with `start`.
    pub fn snapshot(&self, floor: &Floor) -> Result<String> {
        let admin = floor.admin.as_deref().and_then(Path::to_str);
        let files = self.files(floor);
        let (Some(admin), Some(path)) = (admin, files.to_str()) else {
            return Err(ApiError::new(
                ErrorCode::NotFound,
                "This folder was never finished.",
            ));
        };
        // Told where the repository is, git does not believe a `.git` that the agent may have put there.
        let place = [format!("--git-dir={admin}"), format!("--work-tree={path}")];
        tree(
            &files,
            &[&place[0], &place[1]],
            &Path::new(admin).join("index"),
        )
    }

    /// Takes away the files of a floor and every trace of it in the repository. Can be done again when it stopped halfway.
    pub fn remove(&self, floor: &Floor) -> Result<()> {
        if !self.list().iter().any(|known| {
            known.key == floor.key && known.reference == floor.reference && is_name(&known.key)
        }) {
            return Err(not_ours("There is no record that this folder is ours."));
        }
        if self.lock(&floor.key).exists() {
            // The git of a program that was killed would make the rest of it after everything was cleaned up.
            drop(self.hold(&floor.key)?);
        }
        let files = self.files(floor);
        match fs::symlink_metadata(&files) {
            Ok(about) if about.is_symlink() || !about.is_dir() => {
                return Err(not_ours("Something else is where the folder was."));
            }
            // A worktree has a file there. This is a repository of its own, so somebody else made it.
            Ok(_) if files.join(".git").is_dir() => {
                return Err(not_ours("Another repository is where the folder was."));
            }
            // Not by git: this never walks through a link, such as the ones in `node_modules`.
            Ok(_) => fs::remove_dir_all(&files)?,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => return Err(error.into()),
        }
        // A project that is gone took its half along.
        if floor.top.is_dir() && floor.top.join(".git").exists() {
            self.forget(floor, &files)?;
        }
        let _ = fs::remove_file(self.lock(&floor.key));
        fs::remove_file(self.record(&floor.key))?;
        Ok(())
    }

    /// Only this one. `git worktree prune` would also take worktrees of the person that are on a disk that is not there now.
    fn forget(&self, floor: &Floor, files: &Path) -> Result<()> {
        let ask = |args: &[&str]| git::start(&quiet(&floor.top, args));
        let path = files.to_string_lossy();
        let out = ask(&["worktree", "list", "--porcelain", "-z"])?;
        let known = String::from_utf8_lossy(&out)
            .split('\0')
            .filter_map(|line| line.strip_prefix("worktree "))
            .any(|one| {
                if cfg!(windows) {
                    one.replace('\\', "/")
                        .eq_ignore_ascii_case(&path.replace('\\', "/"))
                } else {
                    one == path
                }
            });
        if known {
            ask(&["worktree", "remove", "--force", "--force", &path])?;
        }
        if !ask(&["for-each-ref", &floor.reference])?.is_empty() {
            ask(&["update-ref", "-d", &floor.reference])?;
        }
        Ok(())
    }

    /// Cleans up what a crash left behind: every floor that `needed` does not want. Gives back what could not be removed.
    /// Only for the one server that works in this data folder, or it takes the floors of another one away.
    pub fn sweep(&self, needed: impl Fn(&Floor) -> bool) -> Vec<(Floor, ApiError)> {
        self.list()
            .into_iter()
            .filter(|floor| !needed(floor))
            .filter_map(|floor| self.remove(&floor).err().map(|error| (floor, error)))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{commit_all, git, link_folder, put, repo, sample};
    use std::{
        collections::BTreeMap,
        process::{Command, Stdio},
        thread,
        time::{Duration, Instant},
    };
    use tempfile::TempDir;

    /// A project in the middle of something: staged, not staged, new, deleted, renamed, ignored.
    fn busy(crlf: bool) -> (TempDir, Root) {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("Dự án của tôi");
        repo(&dir);
        if crlf {
            git(&dir, &["config", "core.autocrlf", "true"]);
        }
        sample(&dir);
        put(&dir, "win.txt", "một\r\nhai\r\n");
        put(&dir, "old name.txt", "1\n2\n3\n4\n");
        put(&dir, "gone.txt", "x\n");
        commit_all(&dir, "Open the shop");
        put(&dir, "src/tax.js", "staged\n");
        git(&dir, &["add", "src/tax.js"]);
        put(&dir, "src/tax.js", "staged\nand more\n");
        put(&dir, "chưa thêm/mới.txt", "cà phê\r\n");
        fs::remove_file(dir.join("gone.txt")).unwrap();
        git(&dir, &["mv", "old name.txt", "new name.txt"]);
        put(&dir, "node_modules/x/index.js", "ignored");
        // A hook of the person has no business in the folder of an agent.
        put(
            &dir,
            ".git/hooks/post-checkout",
            "#!/bin/sh\ntouch hooked\n",
        );
        let root = Root::new(&dir).unwrap();
        (all, root)
    }

    /// Every file of the project, and of git everything that is not the store of objects or ours.
    fn everything(dir: &Path) -> BTreeMap<String, Vec<u8>> {
        fn walk(top: &Path, dir: &Path, all: &mut BTreeMap<String, Vec<u8>>) {
            for entry in fs::read_dir(dir).unwrap() {
                let path = entry.unwrap().path();
                let name = path.strip_prefix(top).unwrap().to_string_lossy();
                let name = name.replace('\\', "/");
                if [".git/objects", ".git/worktrees", ".git/refs/floor-six"].contains(&&*name) {
                    continue;
                }
                if path.is_dir() {
                    walk(top, &path, all);
                } else {
                    all.insert(name, fs::read(path).unwrap());
                }
            }
        }
        let mut all = BTreeMap::new();
        walk(dir, dir, &mut all);
        all
    }

    fn text(path: PathBuf) -> String {
        fs::read_to_string(path).unwrap()
    }

    /// On Linux the copy of the index used to look newer than it is, and the change was lost.
    #[test]
    fn a_change_in_the_same_second_and_as_long_as_before_is_seen() {
        let second = || {
            let now = std::time::SystemTime::now();
            now.duration_since(std::time::UNIX_EPOCH).unwrap()
        };
        let all = tempfile::tempdir().unwrap();
        let dir = all.path();
        repo(dir);
        let index = dir.join(".git/index");
        for _ in 0..20 {
            let left = 1_000_000_000 - second().subsec_nanos();
            std::thread::sleep(Duration::from_nanos(left.into()));
            let begun = second().as_secs();
            put(dir, "tax.js", "Math.floor");
            git(dir, &["add", "-A"]);
            let before = git(dir, &["write-tree"]);
            put(dir, "tax.js", "Math.round");
            if second().as_secs() != begun {
                // Too slow this time.
                continue;
            }
            std::thread::sleep(Duration::from_millis(1100));
            assert_ne!(tree(dir, &[], &index).unwrap(), before.trim());
            return;
        }
    }

    #[test]
    fn a_floor_begins_with_the_files_of_now_and_the_project_stays_as_it_is() {
        for crlf in [false, true] {
            let (all, root) = busy(crlf);
            let before = everything(root.dir());
            let floors = Floors::new(&all.path().join("dữ liệu"));
            let start = Start::now(&root).unwrap();
            let teo = floors.make(&start, "j1", "teo").unwrap();
            let tun = floors.make(&start, "j1", "tun").unwrap();
            let folder = floors.folder(&teo);
            for path in ["src/tax.js", "chưa thêm/mới.txt", "new name.txt", "win.txt"] {
                assert_eq!(
                    text(folder.join(path)).replace("\r\n", "\n"),
                    text(root.dir().join(path)).replace("\r\n", "\n"),
                    "{path}"
                );
            }
            assert_eq!(text(folder.join("win.txt")), "một\r\nhai\r\n");
            for path in ["gone.txt", "old name.txt", "node_modules", "hooked"] {
                assert!(!folder.join(path).exists(), "{path}");
            }
            assert_eq!(floors.list(), [teo.clone(), tun.clone()]);
            // Whatever an agent does there stays there.
            put(&folder, "src/tax.js", "mine");
            put(&folder, "made.txt", "mine");
            let tree = format!("{}^{{tree}}", teo.start);
            let tree = git(root.dir(), &["rev-parse", &tree]);
            assert_ne!(floors.snapshot(&teo).unwrap(), tree.trim());
            assert_eq!(floors.snapshot(&tun).unwrap(), tree.trim());
            assert!(everything(root.dir()) == before);
            assert_eq!(git::status(&root).unwrap().branches, ["main"]);

            floors.remove(&teo).unwrap();
            floors.remove(&tun).unwrap();
            assert!(everything(root.dir()) == before);
            assert!(floors.list().is_empty());
            // Only the last `package.json`.
            assert_eq!(fs::read_dir(&floors.dir).unwrap().count(), 1);
            assert_eq!(git(root.dir(), &["for-each-ref", OURS]), "");
            let list = git(root.dir(), &["worktree", "list", "--porcelain"]);
            assert_eq!(list.matches("worktree ").count(), 1);
        }
    }

    #[test]
    fn a_project_without_commits_and_one_inside_a_repository() {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("p");
        repo(&dir);
        put(&dir, "app/a.js", "a");
        put(&dir, "b.js", "b");
        let floors = Floors::new(&all.path().join("data"));
        let app = Root::new(&dir.join("app")).unwrap();
        let floor = floors
            .make(&Start::now(&app).unwrap(), "j1", "teo")
            .unwrap();
        assert_eq!(text(floors.folder(&floor).join("a.js")), "a");
        assert_eq!(text(floors.files(&floor).join("b.js")), "b");
        // The same names again get another folder.
        let start = Start::now(&app).unwrap();
        assert_eq!(floors.make(&start, "j1", "teo").unwrap().key, "j1-teo-2");
        for name in ["", "../x", "A", "a b", "-x"] {
            let error = floors.make(&start, name, "teo").unwrap_err();
            assert_eq!(error.code, ErrorCode::BadRequest, "{name}");
        }
        let inside = Floors::new(&dir.join("data"));
        assert_eq!(
            inside.make(&start, "j1", "teo").unwrap_err().code,
            ErrorCode::NotAllowed
        );
        let bare = Root::new(all.path()).unwrap();
        assert_eq!(Start::now(&bare).unwrap_err().code, ErrorCode::NoGit);
    }

    #[test]
    fn only_what_was_made_here_is_removed() {
        let (all, root) = busy(false);
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&root).unwrap();
        // Somebody else's folder, in our place and with a name we would like.
        put(&floors.dir, "j1-teo/diary.txt", "mine");
        let floor = floors.make(&start, "j1", "teo").unwrap();
        assert_eq!(floor.key, "j1-teo-2");
        assert!(floors.sweep(|_| false).is_empty());
        assert_eq!(text(floors.dir.join("j1-teo/diary.txt")), "mine");

        // A link out of the floor is taken away, what it points to is not.
        let floor = floors.make(&start, "j1", "tun").unwrap();
        put(all.path(), "other/keep.txt", "x");
        link_folder(
            &all.path().join("other"),
            &floors.files(&floor).join("link"),
        );
        floors.remove(&floor).unwrap();
        assert!(all.path().join("other/keep.txt").exists());
        assert_eq!(
            floors.remove(&floor).unwrap_err().code,
            ErrorCode::NotAllowed
        );

        // The folder was swapped for a link, or for a repository of somebody.
        let floor = floors.make(&start, "j1", "ti").unwrap();
        fs::remove_dir_all(floors.files(&floor)).unwrap();
        link_folder(&all.path().join("other"), &floors.files(&floor));
        assert_eq!(floors.sweep(|_| false).len(), 1);
        assert!(all.path().join("other/keep.txt").exists());
        #[cfg(windows)]
        fs::remove_dir(floors.files(&floor)).unwrap();
        #[cfg(unix)]
        fs::remove_file(floors.files(&floor)).unwrap();
        repo(&floors.files(&floor));
        assert_eq!(floors.sweep(|_| false).len(), 1);
        assert!(floors.files(&floor).join(".git").is_dir());
        fs::remove_dir_all(floors.files(&floor)).unwrap();
        assert!(floors.sweep(|_| false).is_empty());

        // A worktree of the person whose folder is not there now stays known.
        let own = all.path().join("own");
        git(
            root.dir(),
            &["worktree", "add", "-q", "--detach", own.to_str().unwrap()],
        );
        fs::rename(&own, all.path().join("unplugged")).unwrap();
        let floor = floors.make(&start, "j1", "ti").unwrap();
        floors.remove(&floor).unwrap();
        assert!(git(root.dir(), &["worktree", "list"]).contains("own"));
        // The project is gone altogether.
        let floor = floors.make(&start, "j1", "ti").unwrap();
        fs::remove_dir_all(root.dir()).unwrap();
        floors.remove(&floor).unwrap();
        assert!(!floors.files(&floor).exists());
    }

    /// What the git of a killed program does: it lives on with the lock.
    #[test]
    fn nothing_is_cleaned_up_while_somebody_still_makes_it() {
        let (all, root) = busy(false);
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&root).unwrap();
        let floor = floors.make(&start, "j1", "teo").unwrap();
        assert!(!floors.lock(&floor.key).exists());
        let lock = floors.hold(&floor.key).unwrap();
        // It waits for a word that never comes.
        let mut git = Command::new("git")
            .args(["cat-file", "--batch"])
            .current_dir(root.dir())
            .stdin(Stdio::piped())
            .stdout(lock)
            .spawn()
            .unwrap();
        let left = floors.sweep(|_| false);
        assert_eq!((left.len(), floors.list().len()), (1, 1));
        assert_eq!(left[0].1.code, ErrorCode::NotNow);
        assert!(floors.folder(&floor).is_dir());
        git.kill().unwrap();
        git.wait().unwrap();
        assert!(floors.sweep(|_| false).is_empty() && floors.list().is_empty());
        assert!(!floors.lock(&floor.key).exists());
    }

    #[test]
    fn a_lock_that_nobody_holds_is_in_nobodys_way() {
        let (all, root) = busy(false);
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&root).unwrap();
        // Left behind by a program that was killed, with a floor and without one.
        let floor = floors.make(&start, "j1", "teo").unwrap();
        put(&floors.dir, "j1-teo.lock", "");
        put(&floors.dir, "j1-tun.lock", "");
        assert!(floors.sweep(|_| false).is_empty());
        assert!(!floors.lock(&floor.key).exists());
        assert_eq!(floors.make(&start, "j1", "tun").unwrap().key, "j1-tun");
        assert!(!floors.lock("j1-tun").exists());

        // One that may not be written is told as that, and not as something to wait for.
        let floor = floors.make(&start, "j1", "teo").unwrap();
        put(&floors.dir, "j1-teo.lock", "");
        let lock = floors.lock(&floor.key);
        let rights = fs::metadata(&lock).unwrap().permissions();
        let mut closed = rights.clone();
        closed.set_readonly(true);
        fs::set_permissions(&lock, closed).unwrap();
        // Nothing holds back an administrator of Unix.
        if File::options().write(true).open(&lock).is_err() {
            let error = floors.remove(&floor).unwrap_err();
            assert_eq!(error.code, ErrorCode::NotAllowed, "{error}");
            assert!(floors.folder(&floor).is_dir() && floors.list().contains(&floor));
        }
        fs::set_permissions(&lock, rights).unwrap();
        floors.remove(&floor).unwrap();
    }

    #[test]
    fn two_programs_in_one_folder_take_nothing_from_each_other() {
        let (all, root) = busy(false);
        let start = Start::now(&root).unwrap();
        let data = all.path().join("data");
        let floors: Vec<_> = thread::scope(|scope| {
            let work = |_| {
                scope.spawn(|| {
                    let own = Floors::new(&data);
                    let mut kept = Vec::new();
                    for n in 0..4 {
                        let floor = own.make(&start, "j1", "teo").unwrap();
                        if n % 2 == 0 {
                            own.remove(&floor).unwrap();
                        } else {
                            kept.push(floor);
                        }
                    }
                    kept
                })
            };
            let all: Vec<_> = (0..2).map(work).collect();
            all.into_iter()
                .flat_map(|one| one.join().unwrap())
                .collect()
        });
        let own = Floors::new(&data);
        assert_eq!((floors.len(), own.list().len()), (4, 4));
        for floor in &floors {
            assert!(own.folder(floor).join("src/tax.js").exists());
            own.snapshot(floor).unwrap();
        }
        assert!(own.sweep(|_| false).is_empty());
        assert_eq!(git(root.dir(), &["for-each-ref", OURS]), "");
    }

    /// Not a test of its own: the program that the next one kills.
    #[test]
    fn makes_floors_until_it_is_killed() {
        let Some(at) = std::env::var_os("FLOOR_SIX_TEST_FLOORS") else {
            return;
        };
        let at = PathBuf::from(at);
        let root = Root::new(&at.join("Dự án của tôi")).unwrap();
        let floors = Floors::new(&at.join("data"));
        for n in 0..=u32::MAX {
            let start = Start::now(&root).unwrap();
            let floor = floors.make(&start, "j1", &format!("a{n}")).unwrap();
            if n % 2 == 0 {
                floors.remove(&floor).unwrap();
            }
        }
    }

    #[test]
    fn what_a_killed_program_left_is_cleaned_up() {
        let (all, root) = busy(false);
        let before = everything(root.dir());
        let floors = Floors::new(&all.path().join("data"));
        for wait in [400, 700, 950, 1300] {
            let mut other = Command::new(std::env::current_exe().unwrap())
                .args([
                    "--exact",
                    "worktree::tests::makes_floors_until_it_is_killed",
                ])
                .env("FLOOR_SIX_TEST_FLOORS", all.path())
                .arg("--nocapture")
                .stdout(Stdio::null())
                .stderr(fs::File::create(all.path().join("said.txt")).unwrap())
                .spawn()
                .unwrap();
            let start = Instant::now();
            // The second one, which it does not remove itself.
            let second = || floors.list().iter().any(|floor| floor.agent == "a1");
            while !second() && start.elapsed() < Duration::from_secs(30) {
                thread::sleep(Duration::from_millis(5));
            }
            thread::sleep(Duration::from_millis(wait));
            other.kill().unwrap();
            other.wait().unwrap();
            let said = fs::read_to_string(all.path().join("said.txt")).unwrap();
            assert!(said.is_empty(), "it stopped by itself: {said}");
            assert!(
                !floors.list().is_empty(),
                "nothing after {:?}",
                start.elapsed()
            );
            // The git that it started may still be busy for a moment.
            let start = Instant::now();
            while !floors.sweep(|_| false).is_empty() || !floors.list().is_empty() {
                assert!(start.elapsed() < Duration::from_secs(30));
                thread::sleep(Duration::from_millis(200));
            }
            assert_eq!(git(root.dir(), &["for-each-ref", OURS]), "");
            let list = git(root.dir(), &["worktree", "list", "--porcelain"]);
            assert_eq!(list.matches("worktree ").count(), 1, "{list}");
            assert!(everything(root.dir()) == before);
        }
    }

    #[test]
    fn what_is_behind_a_link_is_not_taken_along() {
        let (all, root) = busy(false);
        put(all.path(), "other/secret.txt", "x");
        let other = all.path().join("other");
        link_folder(&other, &root.dir().join("a [b]"));
        // One that leads in circles.
        link_folder(all.path(), &root.dir().join("src/round"));
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&root).unwrap();
        let floor = floors.make(&start, "j1", "teo").unwrap();
        let folder = floors.folder(&floor);
        assert!(folder.join("src/tax.js").exists());
        link_folder(&other, &folder.join("sneaky"));
        put(&folder, "made.txt", "x");
        let now = floors.snapshot(&floor).unwrap();
        for tree in [&floor.start, &now] {
            let names = git(root.dir(), &["ls-tree", "-r", "--name-only", tree]);
            assert!(!names.contains("secret"), "{names}");
            assert_eq!(names.contains("made.txt"), *tree == now);
        }
        floors.remove(&floor).unwrap();
        assert!(other.join("secret.txt").exists());
    }

    #[test]
    fn a_repository_that_the_agent_swapped_is_not_believed() {
        let (all, root) = busy(false);
        let floors = Floors::new(&all.path().join("data"));
        let floor = floors
            .make(&Start::now(&root).unwrap(), "j1", "teo")
            .unwrap();
        let files = floors.files(&floor);
        let evil = all.path().join("evil");
        repo(&evil);
        let ran = all.path().join("ran");
        let trap = format!("touch '{}'", ran.to_str().unwrap().replace('\\', "/"));
        git(&evil, &["config", "core.fsmonitor", &trap]);
        git(&evil, &["config", "filter.x.clean", &trap]);
        put(&files, ".gitattributes", "* filter=x\n");
        put(
            &files,
            ".git",
            format!("gitdir: {}\n", evil.join(".git").to_str().unwrap()),
        );
        floors.snapshot(&floor).unwrap();
        assert!(!ran.exists());
        floors.remove(&floor).unwrap();
    }
}
