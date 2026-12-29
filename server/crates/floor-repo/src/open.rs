//! Opening a folder: what it is written in, how its tests run, and which ones were open before.

use crate::{files::each_file, git, root::Root};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, Project},
};
use ignore::WalkState;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs, io,
    io::Write,
    path::{Path, PathBuf},
    sync::{
        Mutex, MutexGuard, PoisonError,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
    time::Duration,
};
use tempfile::NamedTempFile;

/// How many projects are remembered.
const MOST: usize = 20;
/// Enough to know what a project is written in.
const LOOKED_AT: usize = 5000;

#[derive(Serialize, Deserialize, Clone)]
struct Known {
    id: String,
    path: PathBuf,
    languages: Vec<String>,
    test: Option<String>,
    /// The person knows better how the tests run.
    #[serde(default)]
    own_test: Option<String>,
}

/// How the tests of a project run: the way the person wrote, and the way that was found.
pub struct Tests {
    pub own: Option<String>,
    pub found: Option<String>,
}

const LONGEST_COMMAND: usize = 500;

/// Where projects write down how they want to be worked on. The first one that is there counts.
const GUIDES: &[&str] = &["AGENTS.md", "CLAUDE.md"];

pub fn guide(root: &Root) -> Option<&'static str> {
    let is_there = |name: &&&str| root.dir().join(name).is_file();
    GUIDES.iter().find(is_there).copied()
}

/// `next` only goes up, so an address of an old project never leads to another one.
#[derive(Serialize, Deserialize)]
struct Memory {
    next: u64,
    /// Last opened first.
    projects: Vec<Known>,
}

pub struct Projects {
    file: PathBuf,
    memory: Mutex<Memory>,
    /// Whether agents may work in a folder. Not up to this crate.
    judge: Box<dyn Fn(&Root) -> bool + Send + Sync>,
}

/// Where the server keeps what it remembers, when `FLOOR_SIX_DATA` does not say otherwise.
pub fn data_folder() -> Option<PathBuf> {
    let set = |name: &str| {
        std::env::var_os(name)
            .filter(|value| !value.is_empty())
            .map(PathBuf::from)
    };
    if let Some(folder) = set("FLOOR_SIX_DATA") {
        return Some(folder);
    }
    if cfg!(windows) {
        set("LOCALAPPDATA").map(|folder| folder.join("Floor Six"))
    } else if cfg!(target_os = "macos") {
        set("HOME").map(|home| home.join("Library/Application Support/Floor Six"))
    } else {
        set("XDG_DATA_HOME")
            .or_else(|| set("HOME").map(|home| home.join(".local/share")))
            .map(|folder| folder.join("floor-six"))
    }
}

fn language(extension: &str) -> Option<&'static str> {
    Some(match extension {
        "js" | "mjs" | "cjs" | "jsx" => "JavaScript",
        "ts" | "tsx" | "mts" | "cts" => "TypeScript",
        "rs" => "Rust",
        "py" => "Python",
        "go" => "Go",
        "java" => "Java",
        "kt" | "kts" => "Kotlin",
        "cs" => "C#",
        "c" | "h" => "C",
        "cpp" | "cc" | "cxx" | "hpp" => "C++",
        "rb" => "Ruby",
        "php" => "PHP",
        "swift" => "Swift",
        "dart" => "Dart",
        "ex" | "exs" => "Elixir",
        "scala" => "Scala",
        "lua" => "Lua",
        "sh" | "bash" => "Shell",
        "ps1" => "PowerShell",
        "sql" => "SQL",
        "vue" => "Vue",
        "svelte" => "Svelte",
        "html" => "HTML",
        "css" | "scss" => "CSS",
        _ => return None,
    })
}

/// The most used first. Leaves out what is only a file here and there.
fn languages(root: &Root) -> Vec<String> {
    let seen = AtomicUsize::new(0);
    let counts = Mutex::new(HashMap::<&str, usize>::new());
    each_file(root, Duration::from_secs(2), |path, _| {
        let name = path.rsplit('/').next().unwrap_or(path);
        if let Some(language) = name
            .rsplit_once('.')
            .and_then(|(_, end)| language(&end.to_lowercase()))
        {
            let mut counts = counts.lock().unwrap_or_else(PoisonError::into_inner);
            *counts.entry(language).or_default() += 1;
        }
        if seen.fetch_add(1, Ordering::Relaxed) > LOOKED_AT {
            WalkState::Quit
        } else {
            WalkState::Continue
        }
    });
    let counts = counts.into_inner().unwrap_or_else(PoisonError::into_inner);
    let all: usize = counts.values().sum();
    let mut counts: Vec<_> = counts
        .into_iter()
        .filter(|(_, count)| count * 20 >= all)
        .collect();
    counts.sort_by_key(|(name, count)| (std::cmp::Reverse(*count), *name));
    counts
        .into_iter()
        .take(5)
        .map(|(name, _)| name.to_owned())
        .collect()
}

/// The command that runs the tests, by the files that every tool leaves in the top folder.
fn test_command(dir: &Path) -> Option<String> {
    let has = |name: &str| dir.join(name).is_file();
    let read = |name: &str| fs::read_to_string(dir.join(name)).unwrap_or_default();
    let package: serde_json::Value =
        serde_json::from_str(read("package.json").trim_start_matches('\u{feff}'))
            .unwrap_or_default();
    // `npm init` writes a test that only says that there is none.
    if let Some(script) = package["scripts"]["test"].as_str()
        && !script.trim().is_empty()
        && !script.contains("no test specified")
    {
        let command = if has("pnpm-lock.yaml") {
            "pnpm test"
        } else if has("yarn.lock") {
            "yarn test"
        } else if has("bun.lock") || has("bun.lockb") {
            "bun run test"
        } else {
            "npm test"
        };
        return Some(command.into());
    }
    let ends = |end: &str| {
        fs::read_dir(dir).is_ok_and(|entries| {
            entries
                .flatten()
                .any(|entry| entry.file_name().to_string_lossy().ends_with(end))
        })
    };
    let command = if has("Cargo.toml") {
        "cargo test"
    } else if has("go.mod") {
        "go test ./..."
    } else if has("deno.json") || has("deno.jsonc") {
        "deno test"
    } else if has("pytest.ini")
        || has("conftest.py")
        || read("pyproject.toml").contains("pytest")
        || read("requirements.txt").contains("pytest")
        || ((has("pyproject.toml") || has("setup.py")) && dir.join("tests").is_dir())
    {
        "python -m pytest"
    } else if has("pom.xml") {
        "mvn test"
    } else if has("gradlew") {
        if cfg!(windows) {
            r".\gradlew.bat test"
        } else {
            "./gradlew test"
        }
    } else if ends(".sln") || ends(".slnx") || ends(".csproj") {
        "dotnet test"
    } else if has("mix.exs") {
        "mix test"
    } else if has("pubspec.yaml") {
        "dart test"
    } else if has("Gemfile") && dir.join("spec").is_dir() {
        "bundle exec rspec"
    } else if read("Makefile")
        .lines()
        .any(|line| line.starts_with("test:"))
    {
        "make test"
    } else {
        return None;
    };
    Some(command.into())
}

impl Known {
    fn now(&self, root: &Root, team: bool) -> Project {
        let path = root.dir().to_string_lossy();
        let path = if cfg!(windows) {
            path.replace('\\', "/")
        } else {
            path.into_owned()
        };
        Project {
            id: self.id.clone(),
            name: root
                .dir()
                .file_name()
                .map_or(path.clone(), |name| name.to_string_lossy().into_owned()),
            path,
            languages: self.languages.clone(),
            test: self.own_test.clone().or_else(|| self.test.clone()),
            guide: guide(root).map(str::to_owned),
            git: git::head(root),
            team,
        }
    }
}

impl Projects {
    /// Remembers in `folder`, which is made when the first project is opened.
    pub fn new(folder: &Path) -> Self {
        Self {
            file: folder.join("projects.json"),
            memory: Mutex::new(Memory {
                next: 1,
                projects: Vec::new(),
            }),
            judge: Box::new(|_| false),
        }
    }

    /// Without this, agents may work nowhere.
    pub fn with_judge(mut self, judge: impl Fn(&Root) -> bool + Send + Sync + 'static) -> Self {
        self.judge = Box::new(judge);
        self
    }

    fn told(&self, known: &Known, root: &Root) -> Project {
        known.now(root, (self.judge)(root))
    }

    /// What is on disk now: another window of the server may have opened something in the meantime.
    fn memory(&self) -> MutexGuard<'_, Memory> {
        let mut memory = self.memory.lock().unwrap_or_else(PoisonError::into_inner);
        if let Ok(text) = fs::read_to_string(&self.file) {
            match serde_json::from_str(&text) {
                Ok(read) => *memory = read,
                // Kept aside instead of written over, in case somebody wants to look.
                Err(_) => drop(fs::rename(&self.file, self.file.with_extension("broken"))),
            }
        }
        memory
    }

    fn remember(&self, memory: &Memory) -> io::Result<()> {
        let folder = self.file.parent().unwrap_or(Path::new("."));
        fs::create_dir_all(folder)?;
        let mut file = NamedTempFile::new_in(folder)?;
        file.write_all(&serde_json::to_vec_pretty(memory)?)?;
        file.persist(&self.file)?;
        Ok(())
    }

    pub fn open(&self, path: &str) -> Result<Project> {
        // Windows copies a path with quotes around it.
        let path = Path::new(path.trim().trim_matches('"'));
        if !path.is_absolute() {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "The whole path of the folder is needed.",
            ));
        }
        let root = Root::new(path)?;
        if root.dir().to_str().is_none() {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "The path of the folder is not Unicode.",
            ));
        }
        let (languages, test) = (languages(&root), test_command(root.dir()));
        let known = {
            let mut memory = self.memory();
            let at = memory
                .projects
                .iter()
                .position(|one| one.path == root.dir());
            let (id, own_test) = match at {
                Some(at) => {
                    let old = memory.projects.remove(at);
                    (old.id, old.own_test)
                }
                None => {
                    memory.next += 1;
                    (format!("p{}", memory.next - 1), None)
                }
            };
            let known = Known {
                id,
                path: root.dir().into(),
                languages,
                test,
                own_test,
            };
            memory.projects.insert(0, known.clone());
            memory.projects.truncate(MOST);
            // Not being able to remember is no reason not to open.
            let _ = self.remember(&memory);
            known
        };
        Ok(self.told(&known, &root))
    }

    /// The ones that are still there, last opened first.
    pub fn list(&self) -> Vec<Project> {
        let all = self.memory().projects.clone();
        thread::scope(|scope| {
            let asked: Vec<_> = all
                .iter()
                .map(|known| scope.spawn(|| Some(self.told(known, &Root::new(&known.path).ok()?))))
                .collect();
            asked
                .into_iter()
                .filter_map(|one| one.join().ok().flatten())
                .collect()
        })
    }

    fn known(&self, id: &str) -> Result<Known> {
        let memory = self.memory();
        let found = memory.projects.iter().find(|one| one.id == id);
        found
            .cloned()
            .ok_or_else(|| ApiError::new(ErrorCode::NotFound, "There is no such project."))
    }

    pub fn root(&self, id: &str) -> Result<Root> {
        Root::new(&self.known(id)?.path)
    }

    pub fn tests(&self, id: &str) -> Result<Tests> {
        let known = self.known(id)?;
        Ok(Tests {
            own: known.own_test,
            found: known.test,
        })
    }

    /// Nothing, or nothing but spaces, goes back to the command that was found.
    pub fn set_test(&self, id: &str, command: Option<&str>) -> Result<()> {
        let command = command.map(str::trim).filter(|one| !one.is_empty());
        if command.is_some_and(|one| one.len() > LONGEST_COMMAND || one.contains(char::is_control))
        {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "The command for the tests has to be one short line.",
            ));
        }
        let mut memory = self.memory();
        let found = memory.projects.iter_mut().find(|one| one.id == id);
        let known =
            found.ok_or_else(|| ApiError::new(ErrorCode::NotFound, "There is no such project."))?;
        known.own_test = command.map(str::to_owned);
        self.remember(&memory)?;
        Ok(())
    }

    /// How a project is now. Only git is asked again.
    pub fn now(&self, id: &str) -> Result<Project> {
        let known = self.known(id)?;
        Ok(self.told(&known, &Root::new(&known.path)?))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{commit_all, put, repo, sample};

    #[test]
    fn the_sample_opens_and_is_remembered() {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("Dự án của tôi");
        repo(&dir);
        sample(&dir);
        commit_all(&dir, "Open the shop");
        put(&dir, "new.txt", "x");
        let data = all.path().join("data");
        let projects = Projects::new(&data);
        let project = projects.open(&format!("\"{}\" ", dir.display())).unwrap();
        assert_eq!(project.name, "Dự án của tôi");
        assert!(project.path.ends_with("/Dự án của tôi") && !project.path.contains('\\'));
        assert_eq!(project.languages, ["JavaScript"]);
        assert_eq!(project.test.as_deref(), Some("npm test"));
        let git = project.git.clone().unwrap();
        assert_eq!((git.branch.as_deref(), git.dirty), (Some("main"), 1));

        let other = all.path().join("không có git");
        put(&other, "a.py", "");
        let bare = projects.open(&other.display().to_string()).unwrap();
        assert_eq!((bare.git.clone(), bare.test.clone()), (None, None));
        assert_eq!(bare.languages, ["Python"]);
        assert_ne!(bare.id, project.id);
        // The same folder is the same project, also for the next run of the server.
        let again = Projects::new(&data);
        assert_eq!(again.list(), [bare, project.clone()]);
        assert_eq!(
            again.open(&dir.join("src/..").display().to_string()),
            Ok(project.clone())
        );
        assert_eq!(again.list()[0].id, project.id);
        assert_eq!(project.guide, None);
        for name in ["CLAUDE.md", "AGENTS.md"] {
            put(&dir, name, "Use tabs.");
            assert_eq!(again.now(&project.id).unwrap().guide.as_deref(), Some(name));
        }
        // What the person wrote about the tests stays, also when the folder is opened again.
        again.set_test(&project.id, Some(" node --test ")).unwrap();
        assert!(again.set_test(&project.id, Some("a\nb")).is_err());
        assert!(again.set_test("p9", None).is_err());
        let open = || projects.open(&dir.display().to_string()).unwrap().test;
        assert_eq!(open().as_deref(), Some("node --test"));
        projects.set_test(&project.id, Some(" ")).unwrap();
        assert_eq!(open().as_deref(), Some("npm test"));
        // A folder that is gone is no longer shown, and its number is not given away.
        fs::remove_dir_all(&other).unwrap();
        assert_eq!(again.list().len(), 1);
        assert_eq!(again.root("p2").unwrap_err().code, ErrorCode::NotFound);
        assert_eq!(again.root("p9").unwrap_err().code, ErrorCode::NotFound);
    }

    #[test]
    fn what_is_no_folder_is_refused() {
        let all = tempfile::tempdir().unwrap();
        put(all.path(), "a.txt", "");
        let projects = Projects::new(&all.path().join("data"));
        let code = |path: String| projects.open(&path).unwrap_err().code;
        assert_eq!(code("src".into()), ErrorCode::BadRequest);
        assert_eq!(code(String::new()), ErrorCode::BadRequest);
        assert_eq!(
            code(all.path().join("a.txt").display().to_string()),
            ErrorCode::BadRequest
        );
        assert_eq!(
            code(all.path().join("nope").display().to_string()),
            ErrorCode::NotFound
        );
    }

    #[test]
    fn a_broken_memory_starts_again() {
        let all = tempfile::tempdir().unwrap();
        put(all.path(), "data/projects.json", "{");
        let projects = Projects::new(&all.path().join("data"));
        assert!(projects.list().is_empty());
        assert!(projects.open(&all.path().display().to_string()).is_ok());
        assert!(all.path().join("data/projects.broken").exists());
    }

    #[test]
    fn tests_are_found_by_what_is_there() {
        for (files, command) in [
            (vec![("Cargo.toml", "")], Some("cargo test")),
            (vec![("go.mod", "")], Some("go test ./...")),
            (vec![("Makefile", "all:\ntest:\n\tx\n")], Some("make test")),
            (
                vec![
                    ("package.json", r#"{"scripts":{"test":"x"}}"#),
                    ("pnpm-lock.yaml", ""),
                ],
                Some("pnpm test"),
            ),
            (
                vec![(
                    "package.json",
                    r#"{"scripts":{"test":"echo \"Error: no test specified\" && exit 1"}}"#,
                )],
                None,
            ),
            (vec![("package.json", "{")], None),
        ] {
            let all = tempfile::tempdir().unwrap();
            for (name, text) in &files {
                put(all.path(), name, text);
            }
            assert_eq!(test_command(all.path()).as_deref(), command, "{files:?}");
        }
    }
}
