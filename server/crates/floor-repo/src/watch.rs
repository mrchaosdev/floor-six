//! Notices files that somebody else changes: an editor, a build, git in a terminal.
//! What git ignores is left out, and many changes at once become one piece of news.

use crate::{
    files::walker,
    git::{self, Place},
    root::Root,
};
use ignore::{
    Match,
    gitignore::{Gitignore, GitignoreBuilder},
};
use notify::{ErrorKind, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use std::{
    collections::{BTreeSet, HashMap},
    path::{Path, PathBuf},
    sync::mpsc::{self, Receiver, RecvTimeoutError, Sender},
    thread,
    time::{Duration, Instant},
};

/// So long nothing may happen before it is told. A save is often three changes.
const QUIET: Duration = Duration::from_millis(100);
/// When it does not get quiet it is told after this, and then after twice as long each time, up to `SELDOM`.
const SOON: Duration = Duration::from_millis(500);
const SELDOM: Duration = Duration::from_secs(8);
/// More paths than this are not worth naming.
const MOST: usize = 200;
/// Nobody waits longer than this for the watching to begin. The tests run many programs at once and mean what comes after.
const READY: Duration = Duration::from_secs(if cfg!(test) { 60 } else { 2 });
/// Folders of which it is remembered whether they are ignored.
const REMEMBERED: usize = 50_000;

/// What changed since the last time.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Seen {
    pub paths: Vec<String>,
    /// More than fits in `paths`, or nobody knows what exactly.
    pub all: bool,
    /// Another branch or another index: the marks of git are different.
    pub git: bool,
}

pub enum News {
    Changed(Seen),
    /// Not everything can be watched on this computer. For the log.
    Blind(String),
}

enum Word {
    Changed(notify::Result<Event>),
    Stop,
}

/// Watches as long as it is kept.
pub struct Watch {
    stop: Sender<Word>,
}

impl Drop for Watch {
    fn drop(&mut self) {
        let _ = self.stop.send(Word::Stop);
    }
}

impl Watch {
    /// Comes back when it watches, or after two seconds when the project is so large that this takes longer. What changed
    /// in between is not known then, and that is told as well.
    pub fn new(root: &Root, tell: impl Fn(News) + Send + 'static) -> Self {
        Self::with(root, false, READY, tell)
    }

    fn with(
        root: &Root,
        by_folder: bool,
        longest: Duration,
        tell: impl Fn(News) + Send + 'static,
    ) -> Self {
        // Linux watches single folders and has a limit for them, so there only the ones that matter are watched. And it
        // never tells what was written into a new folder before that was watched: `below` looks for that itself.
        let by_folder = by_folder || cfg!(target_os = "linux");
        let (stop, words) = mpsc::channel();
        let (ready, is_ready) = mpsc::channel();
        let (root, hand) = (root.clone(), stop.clone());
        let begun = Instant::now();
        thread::spawn(move || {
            let hear = move |event| drop(hand.send(Word::Changed(event)));
            match Eye::open(&root, by_folder, hear) {
                Ok(mut eye) => {
                    let is_late = ready.send(()).is_err() || begun.elapsed() >= longest;
                    if is_late {
                        tell(News::Changed(Seen {
                            all: true,
                            git: true,
                            ..Seen::default()
                        }));
                    }
                    eye.look(&words, &tell);
                }
                Err(error) => tell(News::Blind(error.to_string())),
            }
        });
        let _ = is_ready.recv_timeout(longest);
        Self { stop }
    }
}

/// The same answer as the walk through the project gives, for one path.
struct Ignored {
    /// The top of the repository, or the project when it has none.
    top: PathBuf,
    /// Of the person, and of this copy of the repository.
    general: [Gitignore; 2],
    files: HashMap<PathBuf, Gitignore>,
    folders: HashMap<PathBuf, bool>,
}

impl Ignored {
    fn new(top: PathBuf, git: Option<&Path>) -> Self {
        let mut own = GitignoreBuilder::new(&top);
        if let Some(git) = git {
            own.add(git.join("info/exclude"));
        }
        let own = own.build().unwrap_or_else(|_| Gitignore::empty());
        let (mine, _) = GitignoreBuilder::new(&top).build_global();
        Self {
            top,
            general: [own, mine],
            files: HashMap::new(),
            folders: HashMap::new(),
        }
    }

    fn forget(&mut self) {
        self.files.clear();
        self.folders.clear();
    }

    /// Whether the entry itself is named by a rule. The closest file with rules wins.
    fn named(&mut self, path: &Path, is_dir: bool) -> bool {
        for folder in path.ancestors().skip(1) {
            if !folder.starts_with(&self.top) {
                break;
            }
            if !self.files.contains_key(folder) {
                let rules = Gitignore::new(folder.join(".gitignore")).0;
                self.files.insert(folder.into(), rules);
            }
            match self.files[folder].matched(path, is_dir) {
                Match::Ignore(_) => return true,
                Match::Whitelist(_) => return false,
                Match::None => {}
            }
        }
        for rules in &self.general {
            match rules.matched(path, is_dir) {
                Match::Ignore(_) => return true,
                Match::Whitelist(_) => return false,
                Match::None => {}
            }
        }
        false
    }

    /// A folder that is ignored takes everything in it along.
    fn folder(&mut self, path: &Path) -> bool {
        if path == self.top || !path.starts_with(&self.top) {
            return false;
        }
        if let Some(known) = self.folders.get(path) {
            return *known;
        }
        let ignored =
            path.parent().is_some_and(|above| self.folder(above)) || self.named(path, true);
        if self.folders.len() > REMEMBERED {
            self.folders.clear();
        }
        self.folders.insert(path.into(), ignored);
        ignored
    }

    fn has(&mut self, path: &Path, is_dir: bool) -> bool {
        if is_dir {
            return self.folder(path);
        }
        path.parent().is_some_and(|above| self.folder(above)) || self.named(path, false)
    }
}

#[derive(Default)]
struct Gathered {
    paths: BTreeSet<String>,
    all: bool,
    git: bool,
}

impl Gathered {
    fn add(&mut self, path: String) {
        if !self.all {
            self.paths.insert(path);
            self.all = self.paths.len() > MOST;
        }
    }

    fn is_empty(&self) -> bool {
        self.paths.is_empty() && !self.all && !self.git
    }

    fn take(&mut self) -> Seen {
        let taken = std::mem::take(self);
        Seen {
            paths: if taken.all {
                Vec::new()
            } else {
                taken.paths.into_iter().collect()
            },
            all: taken.all,
            git: taken.git,
        }
    }
}

struct Eye {
    root: PathBuf,
    /// Where git keeps the index and the name of the branch.
    git: Option<PathBuf>,
    ignored: Ignored,
    watcher: RecommendedWatcher,
    by_folder: bool,
    blind: Option<String>,
}

impl Eye {
    fn open(
        root: &Root,
        by_folder: bool,
        hear: impl Fn(notify::Result<Event>) + Send + 'static,
    ) -> notify::Result<Self> {
        let place = git::place(root).ok();
        let git = place.as_ref().and_then(|_| git::own_folder(root).ok());
        let top = place.map_or_else(|| root.dir().to_owned(), |Place { top, .. }| top);
        let mut eye = Self {
            root: root.dir().into(),
            ignored: Ignored::new(top, git.as_deref()),
            git,
            watcher: notify::recommended_watcher(hear)?,
            by_folder,
            blind: None,
        };
        if by_folder {
            eye.watcher.watch(&eye.root, RecursiveMode::NonRecursive)?;
            eye.below(&eye.root.clone(), &mut |_| {});
        } else {
            eye.watcher.watch(&eye.root, RecursiveMode::Recursive)?;
        }
        // It may be somewhere else: above the project, or with the worktree that this is one of.
        if let Some(git) = &eye.git
            && (by_folder || !git.starts_with(&eye.root))
        {
            // Without it only the marks of git come later.
            let _ = eye.watcher.watch(git, RecursiveMode::NonRecursive);
        }
        Ok(eye)
    }

    /// Watches every folder in `folder` that is not ignored, and shows the files that are there.
    fn below(&mut self, folder: &Path, see: &mut dyn FnMut(&Path)) {
        for entry in walker(folder).build().flatten() {
            if !entry.file_type().is_some_and(|kind| kind.is_dir()) {
                see(entry.path());
                continue;
            }
            if self.blind.is_some() || entry.path() == self.root {
                continue;
            }
            match self
                .watcher
                .watch(entry.path(), RecursiveMode::NonRecursive)
            {
                Err(error) if matches!(error.kind, ErrorKind::MaxFilesWatch) => {
                    self.blind = Some(format!("Too many folders to watch: {error}"));
                }
                // One that is gone again, or that may not be read.
                _ => {}
            }
        }
    }

    fn name(&self, path: &Path) -> Option<String> {
        let path = path.strip_prefix(&self.root).ok()?;
        let path = path.to_string_lossy();
        Some(if cfg!(windows) {
            path.replace('\\', "/")
        } else {
            path.into_owned()
        })
    }

    fn note(&mut self, event: notify::Result<Event>, news: &mut Gathered) {
        let Ok(event) = event else {
            // What was lost is not known.
            news.all = true;
            return;
        };
        if event.need_rescan() {
            self.ignored.forget();
            news.all = true;
        }
        if matches!(event.kind, EventKind::Access(_)) {
            return;
        }
        for path in &event.paths {
            self.see(path, &event.kind, news);
        }
    }

    fn see(&mut self, path: &Path, kind: &EventKind, news: &mut Gathered) {
        let last = path.file_name().unwrap_or_default();
        if self.git.as_deref() == path.parent() && self.git.is_some() {
            news.git |= last == "HEAD" || last == "index";
            return;
        }
        let Some(name) = self.name(path) else { return };
        if name.is_empty() {
            // The project folder itself was moved or removed. A change of it only says that there is something new in it.
            news.all |= matches!(kind, EventKind::Remove(_));
            return;
        }
        if name
            .split('/')
            .any(|part| part.eq_ignore_ascii_case(".git"))
        {
            return;
        }
        let last = last.to_string_lossy();
        // Our own way of saving.
        if last.starts_with(".floor-six-") && last.ends_with(".tmp") {
            return;
        }
        if last == ".gitignore" {
            self.ignored.forget();
        }
        // First without asking the disk: an `npm install` is tens of thousands of these.
        if path
            .parent()
            .is_some_and(|above| self.ignored.folder(above))
        {
            return;
        }
        let about = path.symlink_metadata().ok();
        let is_dir = about.as_ref().is_some_and(std::fs::Metadata::is_dir);
        // What is gone may have been either.
        if self.ignored.has(path, is_dir) || (about.is_none() && self.ignored.has(path, true)) {
            return;
        }
        if is_dir {
            // Something in it changed, and that has its own event.
            if matches!(kind, EventKind::Modify(what) if !matches!(what, notify::event::ModifyKind::Name(_)))
            {
                return;
            }
            if self.by_folder {
                let root = self.root.clone();
                // Files may have been written before anybody watched.
                self.below(path, &mut |file| {
                    if let Ok(file) = file.strip_prefix(&root) {
                        news.add(file.to_string_lossy().replace('\\', "/"));
                    }
                });
            }
        }
        news.add(name);
    }

    fn look(&mut self, words: &Receiver<Word>, tell: &impl Fn(News)) {
        let mut patience = SOON;
        let mut news = Gathered::default();
        let mut told_blind = false;
        loop {
            if let Some(why) = &self.blind
                && !std::mem::replace(&mut told_blind, true)
            {
                tell(News::Blind(why.clone()));
            }
            // Nothing to tell, so there is no hurry.
            match words.recv() {
                Ok(Word::Changed(event)) => self.note(event, &mut news),
                Ok(Word::Stop) | Err(_) => return,
            }
            let until = Instant::now() + patience;
            let quiet = loop {
                let left = until.saturating_duration_since(Instant::now());
                if left.is_zero() {
                    break false;
                }
                match words.recv_timeout(left.min(QUIET)) {
                    Ok(Word::Changed(event)) => self.note(event, &mut news),
                    Ok(Word::Stop) | Err(RecvTimeoutError::Disconnected) => return,
                    Err(RecvTimeoutError::Timeout) => break left >= QUIET,
                }
            };
            patience = if quiet {
                SOON
            } else {
                (patience * 2).min(SELDOM)
            };
            if !news.is_empty() {
                tell(News::Changed(news.take()));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{commit_all, git as run, put, repo, sample};
    use std::fs;
    use tempfile::TempDir;

    struct Desk {
        _all: TempDir,
        root: Root,
        news: Receiver<Seen>,
        _watch: Watch,
    }

    fn desk(by_folder: bool, make: impl Fn(&Path)) -> Desk {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("Dự án của tôi");
        repo(&dir);
        sample(&dir);
        put(
            &dir,
            ".gitignore",
            "node_modules/\n*.log\n!keep.log\n/dist\n",
        );
        put(&dir, "pkg/.gitignore", "out\n");
        make(&dir);
        commit_all(&dir, "Open the shop");
        let root = Root::new(&dir).unwrap();
        let (tell, news) = mpsc::channel();
        let watch = Watch::with(&root, by_folder, READY, move |one| {
            if let News::Changed(seen) = one {
                let _ = tell.send(seen);
            }
        });
        let desk = Desk {
            _all: all,
            root,
            news,
            _watch: watch,
        };
        // Macs also tell what happened just before.
        desk.until_quiet();
        desk
    }

    impl Desk {
        fn until_quiet(&self) -> Vec<Seen> {
            let mut all = Vec::new();
            while let Ok(seen) = self.news.recv_timeout(Duration::from_millis(1500)) {
                all.push(seen);
            }
            all
        }

        fn paths(&self) -> Vec<String> {
            let all = self.until_quiet();
            assert!(all.iter().all(|seen| !seen.all), "{all:?}");
            let mut paths: Vec<_> = all.into_iter().flat_map(|seen| seen.paths).collect();
            paths.sort();
            paths.dedup();
            paths
        }
    }

    #[test]
    fn changes_are_named_and_ignored_ones_are_not() {
        for by_folder in [false, true] {
            let desk = desk(by_folder, |_| {});
            let dir = desk.root.dir();
            put(dir, "src/tax.js", "x");
            put(dir, "Mới/sâu/a.js", "x");
            put(dir, "keep.log", "x");
            fs::remove_file(dir.join("README.md")).unwrap();
            for ignored in [
                "node_modules/a/index.js",
                "debug.log",
                "dist/app.js",
                "pkg/out/x",
                "src/node_modules/b.js",
                ".floor-six-x.tmp",
            ] {
                put(dir, ignored, "x");
            }
            let paths = desk.paths();
            let files: Vec<_> = paths
                .iter()
                .filter(|path| !["Mới", "Mới/sâu"].contains(&path.as_str()))
                .collect();
            assert_eq!(
                files,
                ["Mới/sâu/a.js", "README.md", "keep.log", "src/tax.js"],
                "{by_folder}"
            );
            // In a folder that was not there at the start, and with other rules.
            put(dir, "Mới/sâu/b.js", "x");
            assert!(desk.paths().contains(&"Mới/sâu/b.js".into()));
            fs::remove_dir_all(dir.join("node_modules")).unwrap();
            assert_eq!(desk.paths(), [""; 0]);
            put(dir, ".gitignore", "");
            put(dir, "debug.log", "y");
            assert_eq!(desk.paths(), [".gitignore", "debug.log"]);
        }
    }

    #[test]
    fn floods_become_a_few_pieces_of_news() {
        // Instead of 1500. How many exactly depends on how slow the disk is.
        const FEW: usize = 20;
        let many = |dir: &Path, text: &str| {
            for n in 0..1500 {
                put(dir, &format!("many/d{}/f{n}.js", n % 30), text);
            }
        };
        for by_folder in [false, true] {
            let desk = desk(by_folder, |dir| many(dir, "one"));
            let dir = desk.root.dir();
            run(dir, &["switch", "-qc", "night"]);
            many(dir, "two");
            let all = desk.until_quiet();
            assert!(
                all.len() <= FEW && all.iter().any(|seen| seen.all),
                "{}",
                all.len()
            );
            commit_all(dir, "Two");
            let all = desk.until_quiet();
            assert!(
                !all.is_empty()
                    && all
                        .iter()
                        .all(|seen| seen.git && !seen.all && seen.paths.is_empty()),
                "{all:?}"
            );
            run(dir, &["switch", "-q", "main"]);
            let all = desk.until_quiet();
            assert!(
                all.len() <= FEW && all.iter().any(|seen| seen.all),
                "{}",
                all.len()
            );
            assert!(all.iter().any(|seen| seen.git));
            // As `npm install` does it.
            for n in 0..2000 {
                put(dir, &format!("node_modules/p{}/f{n}.js", n % 100), "x");
            }
            assert_eq!(desk.until_quiet(), []);
        }
    }

    #[test]
    fn who_begins_late_says_that_anything_may_have_changed() {
        let desk = desk(false, |_| {});
        let (tell, news) = mpsc::channel();
        let _watch = Watch::with(&desk.root, false, Duration::ZERO, move |one| {
            if let News::Changed(seen) = one {
                let _ = tell.send(seen);
            }
        });
        let seen = news.recv_timeout(Duration::from_secs(60)).unwrap();
        assert!(seen.all && seen.git, "{seen:?}");
    }

    #[test]
    fn looking_is_no_change() {
        let desk = desk(false, |_| {});
        put(desk.root.dir(), "src/tax.js", "x");
        desk.until_quiet();
        for _ in 0..3 {
            git::status(&desk.root).unwrap();
            crate::files::tree(&desk.root, "").unwrap();
            crate::files::read(&desk.root, "src/tax.js").unwrap();
        }
        assert_eq!(desk.until_quiet(), []);
    }

    #[test]
    fn a_folder_in_a_repository_and_a_project_that_goes() {
        let desk = desk(false, |_| {});
        let inner = Root::new(&desk.root.dir().join("src")).unwrap();
        let (tell, news) = mpsc::channel();
        let watch = Watch::new(&inner, move |one| {
            if let News::Changed(seen) = one {
                let _ = tell.send(seen);
            }
        });
        put(inner.dir(), "tax.js", "x");
        put(inner.dir(), "a.log", "ignored from above");
        let seen = news.recv_timeout(Duration::from_secs(10)).unwrap();
        assert_eq!(seen.paths, ["tax.js"]);
        run(desk.root.dir(), &["add", "-A"]);
        // A slow computer may tell of the save once more before that.
        loop {
            let seen = news.recv_timeout(Duration::from_secs(10)).unwrap();
            assert!(seen.paths.iter().all(|path| path == "tax.js"), "{seen:?}");
            if seen.git {
                break;
            }
        }
        // Watching must not hold on to the folder.
        drop(watch);
        fs::remove_dir_all(desk.root.dir()).unwrap();
        assert!(!desk.root.dir().exists());
    }
}
