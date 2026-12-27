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
    collections::HashMap,
    fs::{self, File},
    hash::{DefaultHasher, Hash, Hasher},
    io::Read,
    path::{MAIN_SEPARATOR_STR, Path},
    sync::{
        Mutex, PoisonError,
        atomic::{AtomicBool, AtomicUsize, Ordering},
    },
    time::{Duration, Instant},
};

/// A larger file is not opened: the editor could not hold it, and an agent should not read it.
pub const LARGEST: u64 = 5 * 1024 * 1024;
const MOST_ENTRIES: usize = 10_000;
const MOST_NAMES: usize = 100;
const MOST_HITS: usize = 2000;
/// How much of a line goes along with a hit.
const LONGEST_LINE: usize = 400;
/// Somebody may open a whole drive. What was found by then is given, marked as cut.
const PATIENCE: Duration = Duration::from_secs(15);

fn walker(folder: &Path) -> WalkBuilder {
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

/// Files whose path has the letters of `wanted` in that order. The ones that have them in one piece come first.
pub fn find(root: &Root, wanted: &str) -> Found {
    let wanted = wanted.trim().replace('\\', "/").to_lowercase();
    let found = Mutex::new(Vec::new());
    let late = each_file(root, PATIENCE, |path, _| {
        let lower = path.to_lowercase();
        let name = lower.rsplit('/').next().unwrap_or(&lower);
        let rank = if name.contains(&wanted) {
            0
        } else if lower.contains(&wanted) {
            1
        } else {
            let mut letters = lower.chars();
            if !wanted.chars().all(|one| letters.any(|other| other == one)) {
                return WalkState::Continue;
            }
            2
        };
        let mut found = found.lock().unwrap_or_else(PoisonError::into_inner);
        found.push((rank, path.len(), path.to_owned()));
        WalkState::Continue
    });
    let mut found = found.into_inner().unwrap_or_else(PoisonError::into_inner);
    found.sort();
    let cut = late || found.len() > MOST_NAMES;
    found.truncate(MOST_NAMES);
    Found {
        paths: found.into_iter().map(|(_, _, path)| path).collect(),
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
    match raw(&root.real(&file.path)?)? {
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
    let mut answer = Hits {
        hits: Vec::new(),
        files: 0,
        cut: false,
    };
    if wanted.words.is_empty() {
        return Ok(answer);
    }
    let pattern = pattern(wanted)?;
    let all = Mutex::new(Vec::new());
    let count = AtomicUsize::new(0);
    let late = each_file(root, PATIENCE, |path, entry| {
        if entry.metadata().is_ok_and(|about| about.len() > LARGEST) {
            return WalkState::Continue;
        }
        let Ok(Raw::Bytes(bytes)) = raw(entry.path()) else {
            return WalkState::Continue;
        };
        let Some((own, _)) = text::decode(&bytes) else {
            return WalkState::Continue;
        };
        // Most files have nothing, and one look at the whole is much faster than one at every line.
        if !wanted.regex && !pattern.is_match(&own) {
            return WalkState::Continue;
        }
        let units = |text: &str| text.encode_utf16().count() as u32;
        let own = text::unify(&own);
        let mut hits = Vec::new();
        for (line, number) in own.split('\n').zip(1..) {
            for hit in pattern.find_iter(line).filter(|hit| !hit.is_empty()) {
                hits.push(Hit {
                    path: path.into(),
                    line: number,
                    column: units(&line[..hit.start()]) + 1,
                    length: units(hit.as_str()),
                    text: line.chars().take(LONGEST_LINE).collect(),
                });
                if hits.len() > MOST_HITS {
                    break;
                }
            }
            if hits.len() > MOST_HITS {
                break;
            }
        }
        let so_far = count.fetch_add(hits.len(), Ordering::Relaxed) + hits.len();
        all.lock()
            .unwrap_or_else(PoisonError::into_inner)
            .append(&mut hits);
        if so_far > MOST_HITS {
            WalkState::Quit
        } else {
            WalkState::Continue
        }
    });
    let mut hits = all.into_inner().unwrap_or_else(PoisonError::into_inner);
    hits.sort_by(|a, b| (&a.path, a.line, a.column).cmp(&(&b.path, b.line, b.column)));
    answer.cut = late || hits.len() > MOST_HITS;
    hits.truncate(MOST_HITS);
    answer.files = hits.chunk_by(|a, b| a.path == b.path).count() as u32;
    answer.hits = hits;
    Ok(answer)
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
    fn files_are_found_by_name() {
        let (_all, root) = project();
        let found = find(&root, "TAX");
        assert_eq!(found.paths, ["src/tax.js", "test/tax.test.js"]);
        assert!(!found.cut);
        assert_eq!(find(&root, "stxjs").paths[0], "src/tax.js");
        assert!(find(&root, "left-pad").paths.is_empty());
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
        put(root.dir(), "many.txt", "zq\n".repeat(MOST_HITS + 5));
        let hits = look("zq", false, true, false).unwrap();
        assert!(hits.cut && hits.hits.len() == MOST_HITS && hits.files == 1);
    }
}
