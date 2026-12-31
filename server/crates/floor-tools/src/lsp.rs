//! Understands code with the language servers that are already on this computer: where something is defined, where it is
//! used, and what is wrong while the person writes. Nothing is installed, and the editor works without any of it.
//!
//! Such a server reads the whole project and may run parts of it: the build scripts of Rust, or the TypeScript that a
//! project brings along. So it is off until the person said yes for this one project. It is started when somebody asks
//! something, and it ends when nobody asked for a while, because some of them need more memory than all of 3AM.

use crate::{run::environment, shells::on_path, tree::Tree};
use floor_core::{
    problem::Result,
    wire::{
        ApiError, CodeHelp, CodeLanguage, CodePlace, CodePlaces, CodeProblem, CodeProblems,
        CodeWish, ErrorCode,
    },
};
use floor_repo::root::Root;
use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, percent_decode_str, utf8_percent_encode};
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    fs,
    io::{self, BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        Arc, Condvar, Mutex, MutexGuard, Once, PoisonError,
        mpsc::{Sender, channel},
    },
    thread,
    time::{Duration, Instant},
};

/// Which projects the person said yes to, by their folders.
const FILE: &str = "code.json";
/// Without a question for this long it goes.
const IDLE: Duration = Duration::from_secs(10 * 60);
/// It may read a whole project before it says the first word.
const PATIENCE: Duration = Duration::from_secs(60);
/// Some tell what is wrong in several goes. After this long without another one it was all.
const QUIET: Duration = Duration::from_millis(400);
/// For what is wrong in a file. Whoever is still reading the project by then is asked again later.
const SOON: Duration = Duration::from_secs(15);
const MOST_PLACES: usize = 500;
const MOST_PROBLEMS: usize = 200;
/// Nobody sends more than this in one go, or it is broken.
const LARGEST: usize = 64 * 1024 * 1024;
const LONGEST_LINE: usize = 200;

fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(PoisonError::into_inner)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
enum Kind {
    TypeScript,
    Rust,
    Python,
}

const KINDS: [Kind; 3] = [Kind::TypeScript, Kind::Rust, Kind::Python];

impl Kind {
    fn name(self) -> &'static str {
        match self {
            Self::TypeScript => "TypeScript, JavaScript",
            Self::Rust => "Rust",
            Self::Python => "Python",
        }
    }

    /// The ends of the names of its files, each with what the servers call it.
    fn files(self) -> &'static [(&'static str, &'static str)] {
        match self {
            Self::TypeScript => &[
                ("ts", "typescript"),
                ("mts", "typescript"),
                ("cts", "typescript"),
                ("tsx", "typescriptreact"),
                ("js", "javascript"),
                ("mjs", "javascript"),
                ("cjs", "javascript"),
                ("jsx", "javascriptreact"),
            ],
            Self::Rust => &[("rs", "rust")],
            Self::Python => &[("py", "python"), ("pyi", "python")],
        }
    }

    /// The first one that is there is taken.
    fn find(self) -> Option<Found> {
        let named = |name: &'static str, words: &'static [&'static str]| {
            let ends: &[&str] = if cfg!(windows) {
                &[".exe", ".cmd"]
            } else {
                &[""]
            };
            let program = ends
                .iter()
                .find_map(|end| on_path(&format!("{name}{end}")))?;
            Some(Found {
                program,
                name,
                words,
                options: Value::Null,
            })
        };
        match self {
            Self::TypeScript => {
                // From version 7 on TypeScript is one itself.
                let own = named("tsc", &["--lsp", "--stdio"]).filter(|found| {
                    typescript(&found.program).is_some_and(|(_, major)| major >= 7)
                });
                own.or_else(|| {
                    let mut found = named("typescript-language-server", &["--stdio"])?;
                    // It takes the TypeScript of the project. When there is none, the one that lies next to it.
                    if let Some((folder, ..=6)) = typescript(&found.program) {
                        let path = folder.join("lib").join("tsserver.js");
                        found.options = json!({"tsserver": {"fallbackPath": path}});
                    }
                    Some(found)
                })
            }
            Self::Rust => named("rust-analyzer", &[]).filter(|found| answers(&found.program)),
            Self::Python => named("basedpyright-langserver", &["--stdio"])
                .or_else(|| named("pyright-langserver", &["--stdio"]))
                .or_else(|| named("pylsp", &[])),
        }
    }

    fn install(self) -> &'static str {
        match self {
            Self::TypeScript => "npm install -g typescript",
            Self::Rust => "rustup component add rust-analyzer",
            Self::Python => "npm install -g pyright",
        }
    }

    fn of(path: &str) -> Option<(Self, &'static str)> {
        let end = Path::new(path).extension()?.to_str()?.to_lowercase();
        KINDS.into_iter().find_map(|kind| {
            let (_, id) = kind.files().iter().find(|(one, _)| *one == end)?;
            Some((kind, *id))
        })
    }
}

struct Found {
    program: PathBuf,
    name: &'static str,
    words: &'static [&'static str],
    /// What it is told at the start.
    options: Value,
}

/// Rustup puts a program of this name there that only says that the real one is missing.
fn answers(program: &Path) -> bool {
    let mut command = Command::new(program);
    command
        .arg("--version")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command.status().is_ok_and(|status| status.success())
}

/// The TypeScript that was installed with this program or next to it, and the first number of its version.
fn typescript(program: &Path) -> Option<(PathBuf, u32)> {
    let real = fs::canonicalize(program).ok()?;
    let near = [program, &real].into_iter().flat_map(|file| {
        file.ancestors().skip(1).take(4).flat_map(|up| {
            [
                up.join("typescript"),
                up.join("node_modules").join("typescript"),
            ]
        })
    });
    near.filter_map(|folder| {
        let about = fs::read(folder.join("package.json")).ok()?;
        let about: Value = serde_json::from_slice(&about).ok()?;
        let (major, _) = about["version"].as_str()?.split_once('.')?;
        Some((folder, major.parse().ok()?))
    })
    .next()
}

/// What may stand in an address of a file as it is.
const PLAIN: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'/')
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'~');

fn address(path: &Path) -> String {
    let path = path.to_string_lossy().replace('\\', "/");
    let slash = if path.starts_with('/') { "" } else { "/" };
    format!("file://{slash}{}", utf8_percent_encode(&path, PLAIN))
}

fn path_of(address: &str) -> Option<PathBuf> {
    let path = percent_decode_str(address.strip_prefix("file://")?)
        .decode_utf8()
        .ok()?;
    let is_drive = |path: &str| path.as_bytes().get(2) == Some(&b':');
    Some(if cfg!(windows) && is_drive(&path) {
        path[1..].replace('/', "\\").into()
    } else {
        path.as_ref().into()
    })
}

/// The same file has the same key, however a server writes its address.
fn key(address: &str) -> String {
    let path = path_of(address).unwrap_or_default();
    let path = path.to_string_lossy();
    if cfg!(windows) {
        path.to_lowercase()
    } else {
        path.into_owned()
    }
}

struct Open {
    address: String,
    version: i64,
    text: String,
}

#[derive(Default)]
struct State {
    asked: i64,
    /// What came back, by the number of the question.
    answers: HashMap<i64, std::result::Result<Value, Value>>,
    /// What is wrong in the file that is open, and when that was said.
    problems: Option<(Instant, Vec<CodeProblem>)>,
    /// One file at a time, as the page has it. All the others are read from the disk.
    open: Option<Open>,
    versions: i64,
    /// It says that it is still reading the project, and answers "nothing" to everything until it is done.
    reading: bool,
    over: bool,
}

#[derive(Default)]
struct Shared {
    state: Mutex<State>,
    bell: Condvar,
    /// The end of what it complained about, to say why it is gone.
    said: Mutex<String>,
}

/// One language server that runs.
struct Speaker {
    shared: Arc<Shared>,
    line: Sender<Value>,
    /// It only tells what is wrong when it is asked. The others tell by themselves.
    pulls: bool,
    used: Mutex<Instant>,
    child: Mutex<Child>,
    tree: Mutex<Option<Tree>>,
}

impl Drop for Speaker {
    fn drop(&mut self) {
        if let Some(tree) = lock(&self.tree).take() {
            tree.end();
        }
        let mut child = lock(&self.child);
        let _ = child.kill();
        let _ = child.wait();
    }
}

fn read_one(from: &mut impl BufRead) -> io::Result<Option<Value>> {
    let mut length = 0;
    loop {
        let mut line = String::new();
        if from.read_line(&mut line)? == 0 {
            return Ok(None);
        }
        let line = line.trim_end();
        if line.is_empty() {
            break;
        }
        if let Some((name, value)) = line.split_once(':')
            && name.eq_ignore_ascii_case("content-length")
        {
            length = value.trim().parse().map_err(io::Error::other)?;
        }
    }
    if length > LARGEST {
        return Err(io::Error::other("too much at once"));
    }
    let mut body = vec![0; length];
    from.read_exact(&mut body)?;
    Ok(Some(serde_json::from_slice(&body).unwrap_or_default()))
}

fn number(value: &Value) -> u32 {
    // Theirs begin with nothing, ours with one.
    let number = value.as_u64().unwrap_or(0) + 1;
    u32::try_from(number).unwrap_or(u32::MAX)
}

fn problems(all: &Value) -> Vec<CodeProblem> {
    let all = all.as_array().into_iter().flatten();
    // Three and four are hints, such as a name that nobody uses. Nothing is wrong with those.
    all.filter(|one| one["severity"].as_u64().unwrap_or(1) <= 2)
        .take(MOST_PROBLEMS)
        .map(|one| CodeProblem {
            line: number(&one["range"]["start"]["line"]),
            column: number(&one["range"]["start"]["character"]),
            text: one["message"].as_str().unwrap_or_default().to_owned(),
            error: one["severity"].as_u64().unwrap_or(1) == 1,
        })
        .collect()
}

impl Shared {
    /// Something came in. Gives what to answer.
    fn hear(&self, mut message: Value) -> Option<Value> {
        let mut state = lock(&self.state);
        let id = message["id"].clone();
        let Some(method) = message["method"].as_str() else {
            let answer = match message.get("error") {
                Some(error) => Err(error.clone()),
                None => Ok(message["result"].take()),
            };
            if let Some(id) = id.as_i64() {
                state.answers.insert(id, answer);
                self.bell.notify_all();
            }
            return None;
        };
        if method == "textDocument/publishDiagnostics" {
            let about = &message["params"];
            let open = state.open.as_ref().is_some_and(|open| {
                about["uri"].as_str().map(key) == Some(key(&open.address))
                    // Some say which text they mean. An older one does not count any more.
                    && about["version"].as_i64().is_none_or(|version| version == open.version)
            });
            if open {
                state.problems = Some((Instant::now(), problems(&about["diagnostics"])));
                self.bell.notify_all();
            }
            return None;
        }
        // Only the one for Rust tells this.
        if method == "experimental/serverStatus" {
            state.reading = message["params"]["quiescent"] == json!(false);
            self.bell.notify_all();
            return None;
        }
        if id.is_null() {
            return None;
        }
        // Whoever asks for settings gets "nothing special" for each. Everything else we said that we cannot do.
        let result = match method {
            "workspace/configuration" => {
                let items = message["params"]["items"].as_array().map_or(0, Vec::len);
                json!(vec![Value::Null; items])
            }
            "workspace/applyEdit" => json!({"applied": false}),
            _ => Value::Null,
        };
        Some(json!({"jsonrpc": "2.0", "id": id, "result": result}))
    }

    fn end(&self) {
        lock(&self.state).over = true;
        self.bell.notify_all();
    }

    fn gone(&self) -> ApiError {
        let said = lock(&self.said);
        let error = ApiError::new(ErrorCode::NotFound, GONE);
        if said.trim().is_empty() {
            error
        } else {
            error.with(said.trim())
        }
    }
}

pub const GONE: &str = "The language server ended by itself.";
pub const NONE: &str = "There is no language server for this file.";
pub const ASK_FIRST: &str = "The person did not allow a language server in this project.";
const LATER: &str = "The file was changed in the meantime.";

impl Speaker {
    fn start(root: &Path, kind: Kind) -> Result<Self> {
        let none = || ApiError::new(ErrorCode::NotFound, NONE);
        let found = kind.find().ok_or_else(none)?;
        let mut command = Command::new(found.program);
        command
            .args(found.words)
            .current_dir(root)
            .env_clear()
            // Without what may be a key: it runs code of the project.
            .envs(environment(std::env::vars_os()))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            command.creation_flags(CREATE_NO_WINDOW);
        }
        #[cfg(unix)]
        {
            use std::os::unix::process::CommandExt;
            command.process_group(0);
        }
        let mut child = command.spawn()?;
        let tree = Tree::of_program(&child);
        let shared = Arc::new(Shared::default());
        let (line, orders) = channel::<Value>();
        // Writing has a thread of its own: when both sides only write, nobody reads.
        if let Some(mut stdin) = child.stdin.take() {
            thread::spawn(move || {
                for order in orders {
                    let body = order.to_string();
                    let head = format!("Content-Length: {}\r\n\r\n", body.len());
                    let sent = stdin
                        .write_all(head.as_bytes())
                        .and_then(|()| stdin.write_all(body.as_bytes()))
                        .and_then(|()| stdin.flush());
                    if sent.is_err() {
                        return;
                    }
                }
            });
        }
        if let Some(stdout) = child.stdout.take() {
            let (shared, line) = (shared.clone(), line.clone());
            thread::spawn(move || {
                let mut from = BufReader::new(stdout);
                while let Ok(Some(message)) = read_one(&mut from) {
                    if let Some(answer) = shared.hear(message) {
                        let _ = line.send(answer);
                    }
                }
                shared.end();
            });
        }
        if let Some(stderr) = child.stderr.take() {
            let shared = shared.clone();
            thread::spawn(move || {
                let mut from = BufReader::new(stderr);
                let mut piece = Vec::new();
                while let Ok(1..) = from.by_ref().take(4096).read_until(b'\n', &mut piece) {
                    let mut said = lock(&shared.said);
                    said.push_str(&String::from_utf8_lossy(&piece));
                    if said.len() > 2000 {
                        let from =
                            (said.len() - 1000..said.len()).find(|at| said.is_char_boundary(*at));
                        *said = said.split_off(from.unwrap_or(0));
                    }
                    piece.clear();
                }
            });
        }
        lock(&shared.state).reading = kind == Kind::Rust;
        let mut speaker = Self {
            shared,
            line,
            pulls: false,
            used: Mutex::new(Instant::now()),
            child: Mutex::new(child),
            tree: Mutex::new(Some(tree)),
        };
        let here = address(root);
        let name = root.file_name().unwrap_or_default().to_string_lossy();
        let about = speaker.ask(
            "initialize",
            json!({
                // So that it goes when we are gone, whatever happened to us.
                "processId": std::process::id(),
                "clientInfo": {"name": "3AM"},
                "rootUri": here,
                "initializationOptions": found.options,
                "workspaceFolders": [{"uri": here, "name": name}],
                "capabilities": {
                    "experimental": {"serverStatusNotification": true},
                    "general": {"positionEncodings": ["utf-16"]},
                    "textDocument": {
                        "synchronization": {},
                        "publishDiagnostics": {"versionSupport": true},
                        "diagnostic": {},
                        "definition": {"linkSupport": true},
                        "references": {},
                    },
                    "workspace": {"workspaceFolders": true, "configuration": true},
                },
            }),
        )?;
        speaker.pulls = !about["capabilities"]["diagnosticProvider"].is_null();
        speaker.tell("initialized", json!({}));
        Ok(speaker)
    }

    fn tell(&self, method: &str, params: Value) {
        // When it is gone, whoever waits for an answer finds out.
        let _ = self
            .line
            .send(json!({"jsonrpc": "2.0", "method": method, "params": params}));
    }

    fn ask(&self, method: &str, params: Value) -> Result<Value> {
        let end = Instant::now() + PATIENCE;
        loop {
            let id = {
                let mut state = lock(&self.shared.state);
                state.asked += 1;
                state.asked
            };
            let _ = self.line.send(
                json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params.clone()}),
            );
            let mut state = lock(&self.shared.state);
            let answer = loop {
                if let Some(answer) = state.answers.remove(&id) {
                    break answer;
                }
                if state.over {
                    drop(state);
                    return Err(self.shared.gone());
                }
                let left = end.saturating_duration_since(Instant::now());
                if left.is_zero() {
                    return Err(ApiError::new(
                        ErrorCode::NotNow,
                        "The language server is still busy. Try again in a moment.",
                    ));
                }
                (state, _) = self
                    .shared
                    .bell
                    .wait_timeout(state, left)
                    .unwrap_or_else(PoisonError::into_inner);
            };
            drop(state);
            match answer {
                Ok(value) => return Ok(value),
                // It read something new while it was thinking, and wants to be asked again.
                Err(error) if matches!(error["code"].as_i64(), Some(-32801 | -32802)) => {
                    thread::sleep(Duration::from_millis(200));
                }
                Err(error) => {
                    let why = error["message"].as_str().unwrap_or_default();
                    return Err(ApiError::new(
                        ErrorCode::NotNow,
                        "The language server could not answer that.",
                    )
                    .with(why));
                }
            }
        }
    }

    /// Shows it the file as the page has it. Gives the number of that text.
    fn show(&self, file: &Path, language: &str, text: &str) -> i64 {
        *lock(&self.used) = Instant::now();
        let mut state = lock(&self.shared.state);
        let here = address(file);
        if let Some(open) = &state.open
            && open.address == here
            && open.text == text
        {
            return open.version;
        }
        state.versions += 1;
        let version = state.versions;
        state.problems = None;
        let before = state.open.replace(Open {
            address: here.clone(),
            version,
            text: text.to_owned(),
        });
        // Still under the lock, so that two of these stay in order.
        match before {
            Some(before) if before.address == here => self.tell(
                "textDocument/didChange",
                json!({"textDocument": {"uri": here, "version": version}, "contentChanges": [{"text": text}]}),
            ),
            before => {
                if let Some(before) = before {
                    self.tell(
                        "textDocument/didClose",
                        json!({"textDocument": {"uri": before.address}}),
                    );
                }
                self.tell(
                    "textDocument/didOpen",
                    json!({"textDocument": {"uri": here, "languageId": language, "version": version, "text": text}}),
                );
            }
        }
        version
    }

    /// Waits until it has read the project. Says whether it has.
    fn settled(&self, patience: Duration) -> bool {
        let state = lock(&self.shared.state);
        let (state, _) = self
            .shared
            .bell
            .wait_timeout_while(state, patience, |state| state.reading && !state.over)
            .unwrap_or_else(PoisonError::into_inner);
        !state.reading
    }

    fn check(&self, file: &Path, version: i64) -> Result<CodeProblems> {
        if !self.settled(SOON) {
            return Ok(CodeProblems {
                ready: false,
                problems: Vec::new(),
            });
        }
        if self.pulls {
            let about = json!({"textDocument": {"uri": address(file)}});
            let found = self.ask("textDocument/diagnostic", about)?;
            let open = lock(&self.shared.state)
                .open
                .as_ref()
                .map(|open| open.version);
            if open != Some(version) {
                return Err(ApiError::new(ErrorCode::NotNow, LATER));
            }
            return Ok(CodeProblems {
                ready: true,
                problems: problems(&found["items"]),
            });
        }
        let end = Instant::now() + SOON;
        let mut state = lock(&self.shared.state);
        loop {
            if state.over {
                drop(state);
                return Err(self.shared.gone());
            }
            if state.open.as_ref().map(|open| open.version) != Some(version) {
                return Err(ApiError::new(ErrorCode::NotNow, LATER));
            }
            let now = Instant::now();
            let until = match &state.problems {
                Some((at, found)) if *at + QUIET <= now => {
                    return Ok(CodeProblems {
                        ready: true,
                        problems: found.clone(),
                    });
                }
                Some((at, _)) => *at + QUIET,
                None if now >= end => {
                    return Ok(CodeProblems {
                        ready: false,
                        problems: Vec::new(),
                    });
                }
                None => end,
            };
            (state, _) = self
                .shared
                .bell
                .wait_timeout(state, until.saturating_duration_since(now))
                .unwrap_or_else(PoisonError::into_inner);
        }
    }

    fn is_over(&self) -> bool {
        lock(&self.shared.state).over
    }
}

/// The places in an answer. What lies outside of the project, such as the library of a language, is only counted: the
/// page shows nothing that is not in the project.
fn places(root: &Root, answer: &Value) -> CodePlaces {
    let one = std::slice::from_ref(answer);
    let all = answer.as_array().map_or(one, Vec::as_slice);
    let mut found = CodePlaces {
        places: Vec::new(),
        outside: 0,
    };
    let mut texts: HashMap<String, Vec<String>> = HashMap::new();
    for place in all.iter().filter(|place| place.is_object()) {
        let (at, range) = if place["targetUri"].is_string() {
            (&place["targetUri"], &place["targetSelectionRange"])
        } else {
            (&place["uri"], &place["range"])
        };
        let file = at.as_str().and_then(path_of);
        let Some((file, path)) = file.and_then(|file| Some((root.name(&file)?, file))) else {
            found.outside += 1;
            continue;
        };
        if found.places.len() == MOST_PLACES {
            break;
        }
        let line = number(&range["start"]["line"]);
        let lines = texts.entry(file.clone()).or_insert_with(|| {
            let text = fs::read_to_string(path).unwrap_or_default();
            text.lines().map(str::to_owned).collect()
        });
        let text = lines.get(line as usize - 1).map_or("", |line| line.trim());
        let place = CodePlace {
            path: file,
            line,
            column: number(&range["start"]["character"]),
            text: text.chars().take(LONGEST_LINE).collect(),
        };
        if !found.places.contains(&place) {
            found.places.push(place);
        }
    }
    found
}

type Slot = Arc<Mutex<Option<Arc<Speaker>>>>;
type All = Mutex<HashMap<(PathBuf, Kind), Slot>>;

/// All that run, one for each project and language.
pub struct Speakers {
    all: Arc<All>,
    file: PathBuf,
    /// Whoever changes the file waits here.
    turn: Mutex<()>,
    janitor: Once,
}

impl Speakers {
    pub fn new(data: &Path) -> Self {
        Self {
            all: Arc::default(),
            file: data.join(FILE),
            turn: Mutex::new(()),
            janitor: Once::new(),
        }
    }

    fn allowed(&self) -> Result<Vec<PathBuf>> {
        match fs::read(&self.file) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Vec::new()),
            text => Ok(serde_json::from_slice(&text?).map_err(io::Error::other)?),
        }
    }

    pub fn help(&self, root: &Root) -> Result<CodeHelp> {
        let languages = KINDS.map(|kind| CodeLanguage {
            name: kind.name().into(),
            files: kind.files().iter().map(|(end, _)| (*end).into()).collect(),
            program: kind.find().map(|found| found.name.into()),
            install: kind.install().into(),
        });
        Ok(CodeHelp {
            on: self.allowed()?.iter().any(|one| one == root.dir()),
            languages: languages.into(),
        })
    }

    /// The person decides for one project. No also ends what runs there.
    pub fn allow(&self, root: &Root, yes: bool) -> Result<()> {
        {
            let _turn = lock(&self.turn);
            let mut all = self.allowed()?;
            all.retain(|one| one != root.dir());
            if yes {
                all.push(root.dir().into());
            }
            if let Some(folder) = self.file.parent() {
                fs::create_dir_all(folder)?;
            }
            let new = self.file.with_extension("new");
            fs::write(&new, serde_json::to_vec(&all).map_err(io::Error::other)?)?;
            floor_repo::write::rename(&new, &self.file)?;
        }
        if !yes {
            let gone: Vec<_> = {
                let mut all = lock(&self.all);
                let keys: Vec<_> = all
                    .keys()
                    .filter(|(at, _)| at == root.dir())
                    .cloned()
                    .collect();
                keys.iter().filter_map(|key| all.remove(key)).collect()
            };
            drop(gone);
        }
        Ok(())
    }

    pub fn close_all(&self) {
        let all: Vec<_> = lock(&self.all).drain().collect();
        drop(all);
    }

    /// The one that speaks the language of this file, started when it does not run yet.
    fn of(&self, root: &Root, path: &str) -> Result<(Arc<Speaker>, PathBuf, &'static str)> {
        if !self.allowed()?.iter().any(|one| one == root.dir()) {
            return Err(ApiError::new(ErrorCode::NotAllowed, ASK_FIRST));
        }
        let none = || ApiError::new(ErrorCode::NotFound, NONE);
        let (kind, language) = Kind::of(path).ok_or_else(none)?;
        let file = root.real(path)?;
        let slot = {
            let mut all = lock(&self.all);
            all.entry((root.dir().into(), kind)).or_default().clone()
        };
        self.janitor.call_once(|| tidy(&self.all));
        // Only whoever wants the same one waits while it starts.
        let mut slot = lock(&slot);
        if let Some(speaker) = slot.as_ref().filter(|speaker| !speaker.is_over()) {
            return Ok((speaker.clone(), file, language));
        }
        let speaker = Arc::new(Speaker::start(root.dir(), kind)?);
        *slot = Some(speaker.clone());
        Ok((speaker, file, language))
    }

    /// `line` and `column` begin with one. A column counts the way the page does, in halves of UTF-16.
    pub fn places(
        &self,
        root: &Root,
        path: &str,
        text: &str,
        (line, column): (u32, u32),
        wish: &CodeWish,
    ) -> Result<CodePlaces> {
        let (speaker, file, language) = self.of(root, path)?;
        speaker.show(&file, language, text);
        speaker.settled(PATIENCE);
        let mut about = json!({
            "textDocument": {"uri": address(&file)},
            "position": {"line": line.saturating_sub(1), "character": column.saturating_sub(1)},
        });
        let method = match wish {
            CodeWish::Definition => "textDocument/definition",
            CodeWish::Uses => {
                about["context"] = json!({"includeDeclaration": true});
                "textDocument/references"
            }
        };
        Ok(places(root, &speaker.ask(method, about)?))
    }

    /// What is wrong in this text, which may not be on the disk yet.
    pub fn check(&self, root: &Root, path: &str, text: &str) -> Result<CodeProblems> {
        let (speaker, file, language) = self.of(root, path)?;
        speaker.check(&file, speaker.show(&file, language, text))
    }
}

/// Looks now and then for the ones that nobody asks any more. It ends with the server.
fn tidy(all: &Arc<All>) {
    let all = Arc::downgrade(all);
    thread::spawn(move || {
        loop {
            thread::sleep(Duration::from_secs(30));
            let Some(all) = all.upgrade() else { return };
            let slots: Vec<_> = lock(&all).values().cloned().collect();
            for slot in slots {
                // One that is just starting is not idle.
                let Ok(mut slot) = slot.try_lock() else {
                    continue;
                };
                let idle = |speaker: &Arc<Speaker>| {
                    speaker.is_over() || lock(&speaker.used).elapsed() > IDLE
                };
                if slot.as_ref().is_some_and(idle) {
                    *slot = None;
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn addresses_go_there_and_back() {
        let path = if cfg!(windows) {
            "C:\\a b\\tiếng Việt#1.ts"
        } else {
            "/a b/tiếng Việt#1.ts"
        };
        let there = address(Path::new(path));
        assert!(there.starts_with("file:///") && there.is_ascii() && !there.contains(['#', ' ']));
        assert_eq!(path_of(&there).unwrap(), Path::new(path));
        assert_eq!(path_of("https://a.test/b"), None);
        if cfg!(windows) {
            assert_eq!(key("file:///c%3A/A/b.ts"), key("file:///C:/a/B.ts"));
        }
    }

    #[test]
    fn a_file_belongs_to_a_language_by_the_end_of_its_name() {
        assert_eq!(
            Kind::of("src/a.TSX"),
            Some((Kind::TypeScript, "typescriptreact"))
        );
        assert_eq!(Kind::of("a/b.rs"), Some((Kind::Rust, "rust")));
        for none in ["README.md", "Makefile", ".rs", "a.rsx"] {
            assert_eq!(Kind::of(none), None, "{none}");
        }
    }

    #[test]
    fn typescript_is_found_next_to_what_npm_puts_on_the_path() {
        let all = tempfile::tempdir().unwrap();
        // The way of Windows, of a project, and of the others.
        for (program, package) in [
            ("win/tsc.cmd", "win/node_modules/typescript"),
            ("own/node_modules/.bin/tsc", "own/node_modules/typescript"),
            (
                "lib/node_modules/typescript/bin/tsc",
                "lib/node_modules/typescript",
            ),
        ] {
            let (program, package) = (all.path().join(program), all.path().join(package));
            fs::create_dir_all(program.parent().unwrap()).unwrap();
            fs::create_dir_all(&package).unwrap();
            fs::write(&program, "").unwrap();
            assert_eq!(typescript(&program), None);
            fs::write(package.join("package.json"), r#"{"version": "7.1.2"}"#).unwrap();
            assert_eq!(typescript(&program).unwrap().1, 7, "{}", program.display());
        }
    }

    #[test]
    fn messages_are_cut_at_their_length_and_a_broken_one_ends_it() {
        let two = "Content-Length: 8\r\nX: y\r\n\r\n{\"a\": 1}content-length: 2\r\n\r\n{}";
        let mut from = two.as_bytes();
        assert_eq!(read_one(&mut from).unwrap(), Some(json!({"a": 1})));
        assert_eq!(read_one(&mut from).unwrap(), Some(json!({})));
        assert_eq!(read_one(&mut from).unwrap(), None);
        assert!(read_one(&mut &b"Content-Length: 99999999999\r\n\r\n"[..]).is_err());
        assert!(read_one(&mut &b"Content-Length: 9\r\n\r\n{}"[..]).is_err());
    }

    #[test]
    fn only_what_is_said_about_this_text_counts() {
        let shared = Shared::default();
        let file = address(Path::new(if cfg!(windows) { "C:\\a.ts" } else { "/a.ts" }));
        lock(&shared.state).open = Some(Open {
            address: file.clone(),
            version: 2,
            text: String::new(),
        });
        let said = |uri: &str, version: Value| {
            let wrong = json!([
                {"message": "bad", "severity": 1, "range": {"start": {"line": 0, "character": 4}}},
                {"message": "unused", "severity": 4, "range": {"start": {"line": 0, "character": 0}}},
            ]);
            shared.hear(json!({"method": "textDocument/publishDiagnostics", "params": {"uri": uri, "version": version, "diagnostics": wrong}}));
            lock(&shared.state).problems.take().map(|(_, found)| found)
        };
        assert_eq!(said(&file, json!(1)), None);
        assert_eq!(said("file:///other.ts", json!(2)), None);
        let bad = CodeProblem {
            line: 1,
            column: 5,
            text: "bad".into(),
            error: true,
        };
        assert_eq!(said(&file, json!(2)), Some(vec![bad.clone()]));
        assert_eq!(said(&file, Value::Null), Some(vec![bad]));
        let asked =
            json!({"id": "x", "method": "workspace/configuration", "params": {"items": [{}, {}]}});
        assert_eq!(shared.hear(asked).unwrap()["result"], json!([null, null]));
    }

    #[test]
    fn places_outside_of_the_project_are_only_counted() {
        let all = tempfile::tempdir().unwrap();
        let project = all.path().join("project");
        fs::create_dir_all(project.join("src")).unwrap();
        fs::write(project.join("src/a.ts"), "one\n  two\n").unwrap();
        fs::write(all.path().join("secret.ts"), "secret").unwrap();
        let root = Root::new(&project).unwrap();
        let at = |file: &str, line: u32| json!({"uri": address(&root.dir().join(file)), "range": {"start": {"line": line, "character": 2}}});
        let link = json!({"targetUri": address(&root.dir().join("src/a.ts")), "targetSelectionRange": {"start": {"line": 0, "character": 0}}});
        let found = places(
            &root,
            &json!([
                at("src/a.ts", 1),
                at("src/a.ts", 1),
                link,
                at("../secret.ts", 0),
                at("gone.ts", 0)
            ]),
        );
        assert_eq!(found.outside, 2);
        let told: Vec<_> = found
            .places
            .iter()
            .map(|one| (one.path.as_str(), one.line, one.column, one.text.as_str()))
            .collect();
        assert_eq!(told, [("src/a.ts", 2, 3, "two"), ("src/a.ts", 1, 1, "one")]);
        assert_eq!(places(&root, &Value::Null).places, []);
    }

    #[test]
    fn nothing_starts_before_the_person_said_yes() {
        let all = tempfile::tempdir().unwrap();
        let project = all.path().join("project");
        fs::create_dir_all(&project).unwrap();
        fs::write(project.join("a.md"), "").unwrap();
        let root = Root::new(&project).unwrap();
        let speakers = Speakers::new(&all.path().join("data"));
        let code = |speakers: &Speakers| speakers.check(&root, "a.md", "").unwrap_err().message;
        assert_eq!(code(&speakers), ASK_FIRST);
        speakers.allow(&root, true).unwrap();
        assert!(speakers.help(&root).unwrap().on);
        assert_eq!(code(&Speakers::new(&all.path().join("data"))), NONE);
        speakers.allow(&root, false).unwrap();
        assert_eq!(code(&speakers), ASK_FIRST);
    }
}
