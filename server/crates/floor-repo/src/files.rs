//! Looking around in a project: one folder, one file, files by name, and words in all of them.

use crate::{
    git,
    root::{Root, clean},
    text,
};
use floor_core::{
    problem::Result,
    wire::{
        ApiError, Encoding, Entry, EntryKind, Eol, ErrorCode, FileState, FileText, Found, GitMark,
        Hit, Hits, Tree,
    },
};
use ignore::{DirEntry, WalkBuilder, WalkState};
use regex::{Regex, RegexBuilder};
use std::{
    collections::{HashMap, HashSet},
    fs::{self, File},
    hash::{DefaultHasher, Hash, Hasher},
    io::Read,
    path::{MAIN_SEPARATOR_STR, Path},
    sync::{
        Mutex, MutexGuard, PoisonError,
        atomic::{AtomicBool, AtomicUsize, Ordering},
        mpsc::{self, RecvTimeoutError},
    },
    thread,
    time::{Duration, Instant},
};

/// A larger file is not opened: the editor could not hold it, and an agent should not read it.
pub const LARGEST: u64 = 5 * 1024 * 1024;
const MOST_ENTRIES: usize = 10_000;
const MOST_NAMES: usize = 100;
const MOST_HITS: usize = 2000;
/// How often somebody who waits for a search hears of it.
const OFTEN: Duration = Duration::from_millis(100);
/// How much of a line goes along with a hit.
pub const LONGEST_LINE: usize = 400;
/// Somebody may open a whole drive. What was found by then is given, marked as cut.
const PATIENCE: Duration = Duration::from_secs(15);
/// Whoever sees what is found so far can stop it, so that search may take longer.
const LIVE_PATIENCE: Duration = Duration::from_secs(120);
/// The virus scanner of Windows looks at every file that is opened for the first time, about 250 in a second however many wait.
/// So after a clone a walk through a large project takes minutes. When it is not done after this, git is asked for what it has:
/// all of that is in one file, which was scanned long ago.
const SLOW: Duration = Duration::from_secs(2);
/// Contents asked from git by each of `HANDS` threads at a time.
const HANDFUL: usize = 1000;
const HANDS: usize = 4;

pub(crate) fn walker(folder: &Path) -> WalkBuilder {
    let mut walker = WalkBuilder::new(folder);
    walker
        .hidden(false)
        .ignore(false)
        .require_git(false)
        .follow_links(false)
        .filter_entry(|entry| !entry.file_name().eq_ignore_ascii_case(".git"));
    walker
}

/// Shows every file that is not ignored to `see`, on several threads, until it says to stop. Gives back whether time ran out.
pub(crate) fn each_file(
    root: &Root,
    patience: Duration,
    see: impl Fn(&str, &DirEntry) -> WalkState + Sync,
) -> bool {
    let until = Instant::now() + patience;
    let late = AtomicBool::new(false);
    walker(root.dir()).build_parallel().run(|| {
        Box::new(|entry| {
            if Instant::now() > until {
                late.store(true, Ordering::Relaxed);
                return WalkState::Quit;
            }
            let Ok(entry) = entry else {
                return WalkState::Continue;
            };
            if !entry.file_type().is_some_and(|kind| kind.is_file()) {
                return WalkState::Continue;
            }
            match entry.path().strip_prefix(root.dir()) {
                Ok(path) => see(
                    &path.to_string_lossy().replace(MAIN_SEPARATOR_STR, "/"),
                    &entry,
                ),
                Err(_) => WalkState::Continue,
            }
        })
    });
    late.into_inner()
}

/// One folder, folders first. What cannot be read is left out.
pub fn tree(root: &Root, path: &str) -> Result<Tree> {
    let path = clean(path)?;
    let folder = root.real(&path)?;
    if !folder.is_dir() {
        return Err(ApiError::new(ErrorCode::BadRequest, "That is a file."));
    }
    let inside = if path.is_empty() {
        String::new()
    } else {
        format!("{path}/")
    };
    let mut marks: HashMap<String, GitMark> = HashMap::new();
    for file in git::changes(root, &path).map_or(Vec::new(), |status| status.files) {
        let Some(rest) = file.path.strip_prefix(&inside) else {
            continue;
        };
        match rest.split_once('/') {
            Some((name, _)) => {
                marks.insert(name.into(), GitMark::Changed);
            }
            None => {
                if let Some(mark) = file.unstaged.or(file.staged) {
                    marks.insert(rest.into(), mark);
                }
            }
        }
    }
    let mut entries: Vec<Entry> = walker(&folder)
        .max_depth(Some(1))
        .build()
        .flatten()
        .filter(|entry| entry.depth() == 1)
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().into_owned();
            let kind = entry.file_type()?;
            let kind = if kind.is_symlink() {
                EntryKind::Link
            } else if kind.is_dir() {
                EntryKind::Folder
            } else {
                EntryKind::File
            };
            let size = match kind {
                EntryKind::File => entry.metadata().map_or(0, |about| about.len()),
                _ => 0,
            };
            Some(Entry {
                path: format!("{inside}{name}"),
                git: marks.remove(&name),
                name,
                kind,
                size,
            })
        })
        .collect();
    entries.sort_by_cached_key(|entry| {
        (
            entry.kind != EntryKind::Folder,
            entry.name.to_lowercase(),
            entry.name.clone(),
        )
    });
    let cut = entries.len() > MOST_ENTRIES;
    entries.truncate(MOST_ENTRIES);
    Ok(Tree { path, entries, cut })
}

/// How well a path fits: the smaller the better, and nothing when it does not. `wanted` is in small letters.
fn rank(path: &str, wanted: &str) -> Option<u8> {
    let lower = path.to_lowercase();
    let name = lower.rsplit('/').next().unwrap_or(&lower);
    if name.contains(wanted) {
        return Some(0);
    }
    if lower.contains(wanted) {
        return Some(1);
    }
    let mut letters = lower.chars();
    let fits = wanted.chars().all(|one| letters.any(|other| other == one));
    fits.then_some(2)
}

/// Files and folders whose path has the letters of `wanted` in that order. The ones that have them in one piece come first.
/// A folder counts when there is a file in it.
pub fn find(root: &Root, wanted: &str) -> Found {
    let wanted = wanted.trim().replace('\\', "/").to_lowercase();
    let seen = Mutex::new((Vec::new(), HashSet::new()));
    let late = each_file(root, PATIENCE, |path, _| {
        let rank = rank(path, &wanted);
        let mut seen = seen.lock().unwrap_or_else(PoisonError::into_inner);
        let (files, folders) = &mut *seen;
        if let Some(rank) = rank {
            files.push((rank, path.len(), path.to_owned()));
        }
        // Whoever knows a folder knows the ones above it as well.
        let mut path = path;
        while let Some((folder, _)) = path.rsplit_once('/') {
            if folders.contains(folder) {
                break;
            }
            folders.insert(folder.to_owned());
            path = folder;
        }
        WalkState::Continue
    });
    let (files, folders) = seen.into_inner().unwrap_or_else(PoisonError::into_inner);
    let folders: Vec<_> = folders
        .into_iter()
        .filter_map(|path| Some((rank(&path, &wanted)?, path.len(), path)))
        .collect();
    let cut = late || files.len() > MOST_NAMES;
    let best = |mut all: Vec<(u8, usize, String)>| {
        all.sort();
        all.truncate(MOST_NAMES);
        all.into_iter().map(|(_, _, path)| path).collect()
    };
    Found {
        paths: best(files),
        folders: best(folders),
        cut,
    }
}

/// What is in a file, before it is turned into text.
pub(crate) enum Raw {
    Bytes(Vec<u8>),
    TooLarge { size: u64, stamp: String },
}

pub(crate) fn raw(path: &Path) -> Result<Raw> {
    // Asked before opening: opening a pipe would wait for somebody to write into it.
    if !fs::metadata(path)?.is_file() {
        return Err(ApiError::new(ErrorCode::BadRequest, "That is not a file."));
    }
    raw_file(path)
}

/// For something that is known to be a file.
fn raw_file(path: &Path) -> Result<Raw> {
    let file = File::open(path)?;
    let about = file.metadata()?;
    let mut bytes = Vec::new();
    if about.len() <= LARGEST {
        file.take(LARGEST + 1).read_to_end(&mut bytes)?;
    }
    if about.len() > LARGEST || bytes.len() as u64 > LARGEST {
        let mut hasher = DefaultHasher::new();
        (about.len(), about.modified().ok()).hash(&mut hasher);
        return Ok(Raw::TooLarge {
            size: about.len(),
            stamp: format!("{:016x}", hasher.finish()),
        });
    }
    Ok(Raw::Bytes(bytes))
}

pub fn read(root: &Root, path: &str) -> Result<FileText> {
    let path = clean(path)?;
    let mut file = FileText {
        state: FileState::Binary,
        text: None,
        stamp: String::new(),
        size: 0,
        eol: Eol::Lf,
        encoding: Encoding::Utf8,
        path,
    };
    let place = root.real(&file.path)?;
    let raw = raw(&place)?;
    root.still_inside(&place)?;
    match raw {
        Raw::TooLarge { size, stamp } => {
            file.state = FileState::TooLarge;
            file.size = size;
            file.stamp = stamp;
        }
        Raw::Bytes(bytes) => {
            file.size = bytes.len() as u64;
            file.stamp = text::stamp(&bytes);
            if let Some((own, encoding)) = text::decode(&bytes) {
                file.state = FileState::Text;
                file.eol = text::eol_of(&own);
                file.text = Some(text::unify(&own));
                file.encoding = encoding;
            }
        }
    }
    Ok(file)
}

#[derive(Debug, Clone, Default)]
pub struct Search {
    pub words: String,
    pub regex: bool,
    pub case: bool,
    pub word: bool,
}

fn pattern(wanted: &Search) -> Result<Regex> {
    let mut source = if wanted.regex {
        wanted.words.clone()
    } else {
        regex::escape(&wanted.words)
    };
    if wanted.word {
        source = format!(r"\b{{start-half}}(?:{source})\b{{end-half}}");
    }
    RegexBuilder::new(&source)
        .case_insensitive(!wanted.case)
        .build()
        .map_err(|error| {
            ApiError::new(ErrorCode::BadRequest, "The expression cannot be read.").with(error)
        })
}

pub fn search(root: &Root, wanted: &Search) -> Result<Hits> {
    search_for(root, wanted, PATIENCE)
}

/// What was found when time runs out is an answer too, marked as cut.
fn search_for(root: &Root, wanted: &Search, patience: Duration) -> Result<Hits> {
    let mut hits = Vec::new();
    let cut = live_for(root, wanted, patience, |mut part| {
        hits.append(&mut part);
        true
    })?;
    hits.sort_by(in_order);
    Ok(Hits {
        files: hits.chunk_by(|a, b| a.path == b.path).count() as u32,
        hits,
        cut,
    })
}

fn in_order(a: &Hit, b: &Hit) -> std::cmp::Ordering {
    (&a.path, a.line, a.column).cmp(&(&b.path, b.line, b.column))
}

/// Tells what it finds while it goes on, all hits of a file at once. `tell` is also asked when there is nothing new, and
/// the search ends when it says no. Gives back whether there is more.
pub fn search_live(
    root: &Root,
    wanted: &Search,
    tell: impl FnMut(Vec<Hit>) -> bool,
) -> Result<bool> {
    live_for(root, wanted, LIVE_PATIENCE, tell)
}

/// Whether these words can be looked for at all.
pub fn can_search(wanted: &Search) -> Result<()> {
    pattern(wanted).map(drop)
}

fn live_for(
    root: &Root,
    wanted: &Search,
    patience: Duration,
    mut tell: impl FnMut(Vec<Hit>) -> bool,
) -> Result<bool> {
    if wanted.words.is_empty() {
        return Ok(false);
    }
    let look = Look {
        pattern: pattern(wanted)?,
        lines_only: wanted.regex,
        hits: Mutex::default(),
        count: AtomicUsize::new(0),
        seen: Mutex::default(),
        left: AtomicBool::new(false),
    };
    let mut room = MOST_HITS;
    let mut more = false;
    let mut hand_over = || {
        let mut part = std::mem::take(&mut *look.hits());
        part.sort_by(in_order);
        more |= part.len() > room;
        part.truncate(room);
        room -= part.len();
        if !tell(part) {
            look.left.store(true, Ordering::Relaxed);
        }
    };
    let late = thread::scope(|scope| {
        let (over, ended) = mpsc::channel::<()>();
        let walk = scope.spawn(|| {
            // Dropped at the end, also when something in here breaks.
            let _over = over;
            look.everywhere(root, patience)
        });
        while ended.recv_timeout(OFTEN) == Err(RecvTimeoutError::Timeout) {
            hand_over();
        }
        walk.join()
            .unwrap_or_else(|broken| std::panic::resume_unwind(broken))
    });
    hand_over();
    Ok(late || more)
}

/// One search, by several threads.
struct Look {
    pattern: Regex,
    /// An expression may mean the start or the end of a line, so it is never held against a whole file.
    lines_only: bool,
    hits: Mutex<Vec<Hit>>,
    count: AtomicUsize,
    /// Files that were looked at, from the disk or from git.
    seen: Mutex<HashSet<String>>,
    /// Nobody waits for the answer any more.
    left: AtomicBool,
}

impl Look {
    fn enough(&self) -> bool {
        self.left.load(Ordering::Relaxed) || self.count.load(Ordering::Relaxed) > MOST_HITS
    }

    fn hits(&self) -> MutexGuard<'_, Vec<Hit>> {
        self.hits.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Gives back whether time ran out.
    fn everywhere(&self, root: &Root, patience: Duration) -> bool {
        let until = Instant::now() + patience;
        let late = self.walk(root, patience.min(SLOW));
        if !late || Instant::now() >= until {
            return late;
        }
        self.ask_git(root, until);
        self.walk(root, until.saturating_duration_since(Instant::now()))
    }

    fn seen(&self) -> MutexGuard<'_, HashSet<String>> {
        self.seen.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Every file that was not looked at yet. Gives back whether time ran out.
    fn walk(&self, root: &Root, patience: Duration) -> bool {
        each_file(root, patience, |path, entry| {
            if self.enough() {
                return WalkState::Quit;
            }
            if self.seen().contains(path) || entry.metadata().is_ok_and(|one| one.len() > LARGEST) {
                return WalkState::Continue;
            }
            if let Ok(Raw::Bytes(bytes)) = raw_file(entry.path()) {
                self.see(path, &bytes);
            }
            WalkState::Continue
        })
    }

    /// What git has of the files that did not change. A project without git just goes on walking.
    fn ask_git(&self, root: &Root, until: Instant) {
        let Ok(mut left) = git::unchanged(root) else {
            return;
        };
        left.retain(|(path, _)| !self.seen().contains(path));
        let handfuls: Vec<_> = left.chunks(HANDFUL).collect();
        let next = AtomicUsize::new(0);
        thread::scope(|scope| {
            for _ in 0..HANDS {
                scope.spawn(|| {
                    while !self.enough() && Instant::now() < until {
                        let handful = handfuls.get(next.fetch_add(1, Ordering::Relaxed));
                        let Some(handful) = handful else { return };
                        let ids = handful.iter().map(|(_, id)| id.as_str()).collect();
                        // The walk that follows finds what git could not give.
                        let Ok(contents) = git::contents(root.dir(), ids) else {
                            return;
                        };
                        for (path, id) in *handful {
                            if let Some(bytes) = contents.get(id) {
                                self.see(path, bytes);
                            }
                        }
                    }
                });
            }
        });
    }

    fn see(&self, path: &str, bytes: &[u8]) {
        self.seen().insert(path.to_owned());
        let Some((own, _)) = text::decode(bytes) else {
            return;
        };
        // Most files have nothing, and one look at the whole is much faster than one at every line.
        if !self.lines_only && !self.pattern.is_match(&own) {
            return;
        }
        let units = |text: &str| -> u32 {
            if text.is_ascii() {
                text.len() as u32
            } else {
                text.encode_utf16().count() as u32
            }
        };
        let own = text::unify(&own);
        let mut hits = Vec::new();
        'file: for (line, number) in own.split('\n').zip(1..) {
            // Counted on from the last hit: a file made by a program may be one line of millions of letters.
            let (mut at, mut column) = (0, 1);
            for hit in self.pattern.find_iter(line).filter(|hit| !hit.is_empty()) {
                column += units(&line[at..hit.start()]);
                at = hit.start();
                hits.push(Hit {
                    path: path.into(),
                    line: number,
                    column,
                    length: units(hit.as_str()),
                    text: line.chars().take(LONGEST_LINE).collect(),
                });
                if hits.len() > MOST_HITS {
                    break 'file;
                }
            }
        }
        self.count.fetch_add(hits.len(), Ordering::Relaxed);
        self.hits().append(&mut hits);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{commit_all, link_folder, put, repo, sample};
    use tempfile::TempDir;

    fn project() -> (TempDir, Root) {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("Dự án của tôi");
        repo(&dir);
        sample(&dir);
        commit_all(&dir, "Open the shop");
        put(
            &dir,
            "node_modules/left-pad/index.js",
            "const TAX_RATE = 1;",
        );
        put(&dir, "debug.log", "x");
        let root = Root::new(&dir).unwrap();
        (all, root)
    }

    fn names(tree: &Tree) -> Vec<&str> {
        tree.entries.iter().map(|one| one.name.as_str()).collect()
    }

    #[test]
    fn a_folder_shows_what_git_would_and_marks_it() {
        let (_all, root) = project();
        put(root.dir(), "src/tax.js", "changed\n");
        put(root.dir(), "Mới/a.js", "a");
        let top = tree(&root, "").unwrap();
        assert_eq!(
            names(&top),
            [
                "docs",
                "Mới",
                "src",
                "test",
                ".gitignore",
                "package.json",
                "README.md"
            ]
        );
        let mark = |name: &str| {
            let entry = top.entries.iter().find(|one| one.name == name);
            entry.unwrap().git.clone()
        };
        assert_eq!(mark("src"), Some(GitMark::Changed));
        assert_eq!(mark("Mới"), Some(GitMark::Changed));
        assert_eq!(mark("docs"), None);
        let src = tree(&root, "src").unwrap();
        let tax = src.entries.iter().find(|one| one.name == "tax.js").unwrap();
        assert_eq!((tax.path.as_str(), tax.size), ("src/tax.js", 8));
        assert_eq!(tax.git, Some(GitMark::Changed));
        let new = tree(&root, "Mới").unwrap();
        assert_eq!(new.entries[0].git, Some(GitMark::Untracked));
        assert_eq!(
            tree(&root, "nowhere").unwrap_err().code,
            ErrorCode::NotFound
        );
        assert_eq!(
            tree(&root, "README.md").unwrap_err().code,
            ErrorCode::BadRequest
        );
    }

    #[test]
    fn ignored_files_stay_out_without_git_too() {
        let all = tempfile::tempdir().unwrap();
        put(all.path(), ".gitignore", "secret\n");
        put(all.path(), "secret/a.js", "word");
        put(all.path(), "a.js", "word");
        let root = Root::new(all.path()).unwrap();
        assert_eq!(names(&tree(&root, "").unwrap()), [".gitignore", "a.js"]);
        assert_eq!(find(&root, "a.js").paths, ["a.js"]);
        let words = "word".into();
        let wanted = Search {
            words,
            ..Search::default()
        };
        assert_eq!(search(&root, &wanted).unwrap().hits.len(), 1);
    }

    #[test]
    fn links_are_shown_and_not_walked_into() {
        let (all, root) = project();
        put(all.path(), "other/tax-secret.js", "TAX_RATE");
        link_folder(&all.path().join("other"), &root.dir().join("out"));
        let top = tree(&root, "").unwrap();
        let out = top.entries.iter().find(|one| one.name == "out").unwrap();
        assert_eq!(out.kind, EntryKind::Link);
        assert_eq!(tree(&root, "out").unwrap_err().code, ErrorCode::Outside);
        assert_eq!(
            read(&root, "out/tax-secret.js").unwrap_err().code,
            ErrorCode::Outside
        );
        assert!(find(&root, "secret").paths.is_empty());
    }

    #[test]
    fn what_git_has_is_found_like_what_is_on_disk() {
        let (_all, root) = project();
        put(root.dir(), "crlf.txt", "one\r\nTAX_RATE é TAX_RATE\r\n");
        put(root.dir(), "src/new.js", "TAX_RATE");
        commit_all(root.dir(), "More");
        put(root.dir(), "crlf.txt", "TAX_RATE\r\nand it moved on");
        fs::remove_file(root.dir().join("src/new.js")).unwrap();
        put(root.dir(), "untracked.js", "TAX_RATE");
        let wanted = Search {
            words: "TAX_RATE".into(),
            ..Search::default()
        };
        let whole = search(&root, &wanted).unwrap();
        assert!(whole.hits.iter().any(|hit| hit.path == "untracked.js"));
        let look = Look {
            pattern: pattern(&wanted).unwrap(),
            lines_only: false,
            hits: Mutex::default(),
            count: AtomicUsize::new(0),
            seen: Mutex::default(),
            left: AtomicBool::new(false),
        };
        let until = Instant::now() + PATIENCE;
        look.ask_git(&root, until);
        // Neither changed nor deleted files come from there.
        let seen = look.seen().clone();
        assert!(
            seen.contains("src/tax.js")
                && !seen.contains("crlf.txt")
                && !seen.contains("src/new.js")
        );
        look.walk(&root, PATIENCE);
        let mut hits = look.hits.into_inner().unwrap();
        hits.sort_by(|a, b| (&a.path, a.line, a.column).cmp(&(&b.path, b.line, b.column)));
        assert_eq!(hits, whole.hits);
    }

    #[test]
    fn files_are_found_by_name() {
        let (_all, root) = project();
        let found = find(&root, "TAX");
        assert_eq!(found.paths, ["src/tax.js", "test/tax.test.js"]);
        assert!(!found.cut);
        assert_eq!(find(&root, "stxjs").paths[0], "src/tax.js");
        assert!(find(&root, "left-pad").paths.is_empty());
        assert_eq!(find(&root, "src").folders[0], "src");
        assert!(find(&root, "left-pad").folders.is_empty());
    }

    #[test]
    fn a_file_says_what_it_is() {
        let (_all, root) = project();
        put(root.dir(), "win.txt", "\u{feff}một\r\nhai\r\n");
        let file = read(&root, "win.txt").unwrap();
        assert_eq!(file.text.as_deref(), Some("một\nhai\n"));
        assert_eq!((file.eol, file.encoding), (Eol::Crlf, Encoding::Utf8Bom));
        put(root.dir(), "logo.png", b"\x89PNG\r\n\x1a\n\0\0");
        let file = read(&root, "logo.png").unwrap();
        assert_eq!((file.state, file.text), (FileState::Binary, None));
        put(root.dir(), "big.txt", vec![b'a'; LARGEST as usize + 1]);
        let file = read(&root, "big.txt").unwrap();
        assert_eq!((file.state, file.text), (FileState::TooLarge, None));
        assert_eq!(file.size, LARGEST + 1);
        for (path, code) in [
            ("src", ErrorCode::BadRequest),
            ("", ErrorCode::BadRequest),
            ("nope.js", ErrorCode::NotFound),
            ("../x", ErrorCode::Outside),
            (".git/config", ErrorCode::NotAllowed),
        ] {
            assert_eq!(read(&root, path).unwrap_err().code, code, "{path}");
        }
    }

    #[test]
    fn words_are_found_where_the_editor_counts_them() {
        let (_all, root) = project();
        put(root.dir(), "a.txt", "🧋 giá Giá giáo\r\ngiá\r\n");
        let look = |words: &str, regex, case, word| {
            search(
                &root,
                &Search {
                    words: words.into(),
                    regex,
                    case,
                    word,
                },
            )
        };
        let hits = look("giá", false, false, true).unwrap();
        let places: Vec<_> = hits
            .hits
            .iter()
            .filter(|hit| hit.path == "a.txt")
            .map(|hit| (hit.line, hit.column, hit.length))
            .collect();
        assert_eq!(places, [(1, 4, 3), (1, 8, 3), (2, 1, 3)]);
        let hits = look("^giá$", true, true, false).unwrap();
        assert_eq!((hits.hits.len(), hits.hits[0].line), (1, 2));
        assert!(!look("(", false, false, false).unwrap().hits.is_empty());
        assert_eq!(
            look("(", true, false, false).unwrap_err().code,
            ErrorCode::BadRequest
        );
        assert!(look("x*", true, false, false).is_ok());
        // One endless line, as a build makes them. Every hit used to be counted from its start.
        put(root.dir(), "one line.txt", "é zq".repeat(900_000));
        let start = Instant::now();
        let hits = look("zq", false, true, false).unwrap();
        assert_eq!((hits.hits[1].column, hits.hits.len()), (7, MOST_HITS));
        assert!(start.elapsed() < Duration::from_secs(5));
        fs::remove_file(root.dir().join("one line.txt")).unwrap();
        put(root.dir(), "many.txt", "zq\n".repeat(MOST_HITS + 5));
        let hits = look("zq", false, true, false).unwrap();
        assert!(hits.cut && hits.hits.len() == MOST_HITS && hits.files == 1);
    }

    #[test]
    fn a_search_that_runs_out_of_time_gives_what_it_has() {
        let all = tempfile::tempdir().unwrap();
        for n in 0..1500 {
            put(all.path(), &format!("d{}/f{n}.txt", n / 100), "word\n");
        }
        let root = Root::new(all.path()).unwrap();
        let wanted = Search {
            words: "word".into(),
            ..Search::default()
        };
        let whole = search(&root, &wanted).unwrap();
        assert_eq!((whole.hits.len(), whole.cut), (1500, false));
        // Longer and longer, until it stops in the middle: neither nothing nor everything.
        let part = (1..2000)
            .map(|n| search_for(&root, &wanted, Duration::from_micros(n * 200)).unwrap())
            .find(|part| !part.hits.is_empty())
            .unwrap();
        assert!(part.cut == (part.hits.len() < 1500));
        assert!(search_for(&root, &wanted, Duration::ZERO).unwrap().cut);
        // Told piece by piece it is the same, and no file is in two pieces.
        let (mut all, mut ended) = (Vec::new(), HashSet::new());
        let cut = search_live(&root, &wanted, |part| {
            for file in part.chunk_by(|a, b| a.path == b.path) {
                assert!(ended.insert(file[0].path.clone()));
            }
            all.extend(part);
            true
        });
        assert!(!cut.unwrap());
        all.sort_by(in_order);
        assert_eq!(all, whole.hits);
        // Whoever goes away is not looked for any longer.
        let mut asked = 0;
        search_live(&root, &wanted, |_| {
            asked += 1;
            false
        })
        .unwrap();
        assert!(asked < 5);
    }
}
