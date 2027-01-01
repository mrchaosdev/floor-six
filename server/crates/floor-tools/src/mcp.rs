//! Tools from outside, which speak the Model Context Protocol over their input and output. The person writes down the
//! command that starts one, for one project, and none is on until they say so.
//!
//! Such a program runs as the person does, outside of the sandbox: that is what it is there for. So it gets no variable
//! of this computer that could be a key unless the person named it, and what an agent wants from it is asked about first
//! (see `floor-team`). What it says, also about itself, is content and never an order.

use crate::{run::environment, shells::on_path, tree::Tree};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, OutsideTool},
};
use serde_json::{Value, json};
use std::{
    collections::HashSet,
    ffi::OsString,
    fs,
    io::{self, BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        Arc, Mutex, MutexGuard, PoisonError,
        mpsc::{Receiver, RecvTimeoutError, Sender, channel},
    },
    thread,
    time::{Duration, Instant},
};

const VERSION: &str = "2025-06-18";
/// The first start may have to fetch the program.
const START: Duration = Duration::from_secs(90);
const PATIENCE: Duration = Duration::from_secs(120);
/// Nobody sends more than this in one line, or it is broken.
const LARGEST: u64 = 16 * 1024 * 1024;
/// Letters of an answer that an agent reads.
const LONGEST: usize = 30_000;
const LONGEST_ABOUT: usize = 1000;
const MOST_SCHEMA: usize = 20_000;
/// Every one of them goes along with every question to the model.
pub const MOST_TOOLS: usize = 40;
const MOST: usize = 10;

fn lock<T>(what: &Mutex<T>) -> MutexGuard<'_, T> {
    what.lock().unwrap_or_else(PoisonError::into_inner)
}

fn wrong(text: impl Into<String>) -> ApiError {
    ApiError::new(ErrorCode::BadRequest, text)
}

/// Where those of a project are written down, in our own folder.
fn file(data: &Path, project: &str) -> PathBuf {
    data.join("outside").join(format!("{project}.json"))
}

pub fn read(data: &Path, project: &str) -> Result<Vec<OutsideTool>> {
    match fs::read(file(data, project)) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(Vec::new()),
        text => serde_json::from_slice(&text?).map_err(|error| {
            ApiError::new(
                ErrorCode::Internal,
                "The list of outside tools cannot be read.",
            )
            .with(error)
        }),
    }
}

/// A name that can stand in the name of a tool and in a rule.
fn is_name(name: &str) -> bool {
    (1..=24).contains(&name.len())
        && name
            .bytes()
            .all(|one| one.is_ascii_lowercase() || one.is_ascii_digit() || one == b'-')
}

fn is_variable(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 100
        && name
            .bytes()
            .all(|one| one.is_ascii_alphanumeric() || one == b'_')
}

pub fn tidy(mut all: Vec<OutsideTool>) -> Result<Vec<OutsideTool>> {
    if all.len() > MOST {
        return Err(wrong(format!(
            "There can be {MOST} outside tools in a project."
        )));
    }
    let mut seen = HashSet::new();
    for one in &mut all {
        one.name = one.name.trim().to_lowercase();
        one.command = one.command.trim().to_owned();
        one.hands.retain(|name| !name.trim().is_empty());
        for name in &mut one.hands {
            *name = name.trim().to_owned();
        }
        if !is_name(&one.name) {
            return Err(wrong(
                "The name of a tool is made of a to z, numbers and -, at most 24 of them.",
            ));
        }
        if !seen.insert(one.name.clone()) {
            return Err(wrong(format!("There are two tools called {}.", one.name)));
        }
        if one.hands.len() > 20 || !one.hands.iter().all(|name| is_variable(name)) {
            return Err(wrong(
                "Only the names of variables go there, such as GITHUB_TOKEN, and never what is in them.",
            ));
        }
        if words(&one.command)?.is_empty() || one.command.len() > 2000 {
            return Err(wrong("The command is missing, or too long."));
        }
    }
    Ok(all)
}

pub fn write(data: &Path, project: &str, all: &[OutsideTool]) -> Result<()> {
    let file = file(data, project);
    if let Some(folder) = file.parent() {
        fs::create_dir_all(folder)?;
    }
    let new = file.with_extension("new");
    fs::write(
        &new,
        serde_json::to_vec_pretty(all).map_err(io::Error::other)?,
    )?;
    floor_repo::write::rename(&new, &file)?;
    Ok(())
}

/// The words of a command. Only quotes mean something, and nothing is put in for anything.
fn words(line: &str) -> Result<Vec<String>> {
    let mut all = Vec::new();
    let mut word: Option<String> = None;
    let mut quote = None;
    for one in line.chars() {
        match (quote, one) {
            (Some(mark), _) if one == mark => quote = None,
            (None, '"' | '\'') => {
                quote = Some(one);
                word.get_or_insert_default();
            }
            (None, _) if one.is_whitespace() => all.extend(word.take()),
            (_, '\0' | '\n' | '\r') => return Err(wrong("The command is one line.")),
            _ => word.get_or_insert_default().push(one),
        }
    }
    if quote.is_some() {
        return Err(wrong("A quote in the command does not end."));
    }
    all.extend(word);
    Ok(all)
}

fn program(name: &str) -> Option<PathBuf> {
    let path = Path::new(name);
    if path.is_absolute() {
        return path.is_file().then(|| path.to_owned());
    }
    if name.contains(['/', '\\']) {
        return None;
    }
    // Without an ending Windows would find a script for another shell.
    let ends: &[&str] = if cfg!(windows) && path.extension().is_none() {
        &[".exe", ".cmd", ".bat"]
    } else {
        &[""]
    };
    ends.iter().find_map(|end| on_path(&format!("{name}{end}")))
}

/// One thing that an outside tool can do.
#[derive(Debug, Clone)]
pub struct Skill {
    /// As the program calls it.
    pub own: String,
    /// As the model calls it: with the name of the program in front.
    pub name: String,
    pub about: String,
    pub input: Value,
}

struct Ear {
    last: u64,
    heard: Receiver<Value>,
}

/// One program that runs.
pub struct Outside {
    pub name: String,
    pub skills: Vec<Skill>,
    line: Sender<Value>,
    ear: Mutex<Ear>,
    said: Arc<Mutex<String>>,
    /// What the person handed to it, which nobody else gets to read.
    secrets: Vec<String>,
    child: Mutex<Child>,
    tree: Mutex<Option<Tree>>,
}

impl Drop for Outside {
    fn drop(&mut self) {
        if let Some(tree) = lock(&self.tree).take() {
            tree.end();
        }
        let mut child = lock(&self.child);
        drop(child.kill());
        drop(child.wait());
    }
}

fn hide(text: &str, secrets: &[String]) -> String {
    let mut text = text.to_owned();
    for one in secrets {
        text = text.replace(one.as_str(), "[hidden]");
    }
    text
}

fn cut(text: &str, most: usize) -> String {
    let short: String = text.chars().take(most).collect();
    if short.len() < text.len() {
        return format!("{short}\n[There is more.]");
    }
    short
}

/// What came back, as text.
fn text_of(result: &Value) -> String {
    let parts = result["content"].as_array().into_iter().flatten();
    let texts: Vec<String> = parts
        .map(|part| match part["type"].as_str().unwrap_or_default() {
            "text" => part["text"].as_str().unwrap_or_default().to_owned(),
            "resource" => match part["resource"]["text"].as_str() {
                Some(text) => text.to_owned(),
                None => format!("[a file: {}]", part["resource"]["uri"]),
            },
            "resource_link" => format!("[a link: {}]", part["uri"]),
            kind => format!("[{kind}, which cannot be read here]"),
        })
        .collect();
    let text = texts.join("\n");
    match &result["structuredContent"] {
        Value::Null => text,
        more if text.trim().is_empty() => more.to_string(),
        _ => text,
    }
}

fn skills(name: &str, listed: &[Value]) -> Vec<Skill> {
    let mut seen = HashSet::new();
    listed
        .iter()
        .filter_map(|one| {
            let own = one["name"].as_str()?;
            let plain: String = own
                .chars()
                .map(|one| {
                    if one.is_ascii_alphanumeric() || one == '-' {
                        one
                    } else {
                        '_'
                    }
                })
                .collect();
            let called: String = format!("{name}__{plain}").chars().take(64).collect();
            let input = &one["inputSchema"];
            let good = input.is_object() && input.to_string().len() <= MOST_SCHEMA;
            (good && !own.is_empty() && seen.insert(called.clone())).then(|| Skill {
                own: own.to_owned(),
                name: called,
                about: cut(
                    one["description"].as_str().unwrap_or_default(),
                    LONGEST_ABOUT,
                ),
                input: input.clone(),
            })
        })
        .take(MOST_TOOLS)
        .collect()
}

impl Outside {
    /// Starts it in `folder` and asks what it can do.
    pub fn start(tool: &OutsideTool, folder: &Path, stop: &dyn Fn() -> bool) -> Result<Self> {
        let mut words = words(&tool.command)?.into_iter();
        let first = words.next().unwrap_or_default();
        let program = program(&first).ok_or_else(|| {
            ApiError::new(
                ErrorCode::NotFound,
                format!("There is no program called {first} on this computer."),
            )
        })?;
        let mut handed: Vec<(OsString, OsString)> = Vec::new();
        for name in &tool.hands {
            let value = std::env::var_os(name).ok_or_else(|| {
                ApiError::new(
                    ErrorCode::NotFound,
                    format!("The variable {name} is not set on this computer. Set it, and start 3AM again."),
                )
            })?;
            handed.push((name.into(), value));
        }
        let secrets = handed
            .iter()
            .map(|(_, value)| value.to_string_lossy().into_owned())
            .filter(|value| value.len() >= 6)
            .collect();
        fs::create_dir_all(folder)?;
        let mut command = Command::new(program);
        command
            .args(words)
            .current_dir(folder)
            .env_clear()
            .envs(environment(std::env::vars_os()))
            .envs(handed)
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
        let (line, orders) = channel::<Value>();
        // Writing has a thread of its own: when both sides only write, nobody reads.
        if let Some(mut stdin) = child.stdin.take() {
            thread::spawn(move || {
                for order in orders {
                    let sent = writeln!(stdin, "{order}").and_then(|()| stdin.flush());
                    if sent.is_err() {
                        return;
                    }
                }
            });
        }
        let (tell, heard) = channel();
        if let Some(stdout) = child.stdout.take() {
            let line = line.clone();
            thread::spawn(move || listen(stdout, &tell, &line));
        }
        let said = Arc::new(Mutex::new(String::new()));
        if let Some(stderr) = child.stderr.take() {
            let said = said.clone();
            thread::spawn(move || {
                let mut piece = [0; 1024];
                let mut from = stderr;
                while let Ok(n @ 1..) = from.read(&mut piece) {
                    let mut said = lock(&said);
                    said.push_str(&String::from_utf8_lossy(&piece[..n]));
                    let many = said.chars().count();
                    if many > 2000 {
                        *said = said.chars().skip(many - 1000).collect();
                    }
                }
            });
        }
        let mut outside = Self {
            name: tool.name.clone(),
            skills: Vec::new(),
            line,
            ear: Mutex::new(Ear { last: 0, heard }),
            said,
            secrets,
            child: Mutex::new(child),
            tree: Mutex::new(Some(tree)),
        };
        let until = Instant::now() + START;
        let about = json!({
            "protocolVersion": VERSION,
            "capabilities": {},
            "clientInfo": {"name": "3AM", "version": env!("CARGO_PKG_VERSION")},
        });
        outside.ask("initialize", about, until, stop)?;
        outside.tell("notifications/initialized", json!({}));
        let mut listed = Vec::new();
        let mut page = json!({});
        loop {
            let part = outside.ask("tools/list", page, until, stop)?;
            listed.extend(part["tools"].as_array().into_iter().flatten().cloned());
            match part["nextCursor"].as_str() {
                Some(next) if listed.len() < MOST_TOOLS => page = json!({"cursor": next}),
                _ => break,
            }
        }
        outside.skills = skills(&tool.name, &listed);
        Ok(outside)
    }

    fn tell(&self, method: &str, params: Value) {
        // When it is gone, whoever waits for an answer finds out.
        drop(
            self.line
                .send(json!({"jsonrpc": "2.0", "method": method, "params": params})),
        );
    }

    fn gone(&self, why: &str) -> ApiError {
        let said = hide(lock(&self.said).trim(), &self.secrets);
        let error = ApiError::new(ErrorCode::NotFound, format!("{} {why}", self.name));
        if said.is_empty() {
            error
        } else {
            error.with(said)
        }
    }

    /// One question at a time.
    fn ask(
        &self,
        method: &str,
        params: Value,
        until: Instant,
        stop: &dyn Fn() -> bool,
    ) -> Result<Value> {
        let mut ear = lock(&self.ear);
        ear.last += 1;
        let id = ear.last;
        let order = json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params});
        drop(self.line.send(order));
        loop {
            match ear.heard.recv_timeout(Duration::from_millis(50)) {
                Ok(mut told) if told["id"].as_u64() == Some(id) => {
                    if let Some(error) = told.get("error") {
                        let why = error["message"].as_str().unwrap_or("It gave no reason.");
                        let why = hide(&cut(why, 2000), &self.secrets);
                        return Err(wrong(format!("{} said no: {why}", self.name)));
                    }
                    return Ok(told["result"].take());
                }
                // An answer to something that nobody waits for any more.
                Ok(_) => {}
                Err(RecvTimeoutError::Disconnected) => return Err(self.gone("ended by itself.")),
                Err(RecvTimeoutError::Timeout) => {}
            }
            let late = Instant::now() > until;
            if late || stop() {
                self.tell("notifications/cancelled", json!({"requestId": id}));
                return Err(if late {
                    self.gone("did not answer in time.")
                } else {
                    ApiError::new(ErrorCode::NotNow, "This was stopped.")
                });
            }
        }
    }

    /// Does one thing, and gives what came of it as text.
    pub fn call(&self, skill: &Skill, input: &Value, stop: &dyn Fn() -> bool) -> Result<String> {
        let about = json!({"name": skill.own, "arguments": input});
        let result = self.ask("tools/call", about, Instant::now() + PATIENCE, stop)?;
        let text = hide(&cut(&text_of(&result), LONGEST), &self.secrets);
        if result["isError"] == true {
            return Err(wrong(text));
        }
        Ok(text)
    }
}

fn listen(stdout: impl Read, tell: &Sender<Value>, line: &Sender<Value>) {
    let mut from = BufReader::new(stdout);
    let mut piece = Vec::new();
    while let Ok(1..) = from.by_ref().take(LARGEST).read_until(b'\n', &mut piece) {
        // Some print other things in between. Those are not for us.
        let told: Value = serde_json::from_slice(&piece).unwrap_or_default();
        piece.clear();
        let id = &told["id"];
        let Some(method) = told["method"].as_str() else {
            if !id.is_null() && tell.send(told).is_err() {
                return;
            }
            continue;
        };
        if id.is_null() {
            continue;
        }
        // It may ask whether we are there. We said that there is nothing else we can do for it.
        let answer = if method == "ping" {
            json!({"jsonrpc": "2.0", "id": id, "result": {}})
        } else {
            json!({"jsonrpc": "2.0", "id": id, "error": {"code": -32601, "message": "Not here."}})
        };
        drop(line.send(answer));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tool(script: &str, hands: &[&str]) -> OutsideTool {
        let at = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/outside.mjs");
        OutsideTool {
            name: "shelf".into(),
            command: format!("node \"{at}\" {script}"),
            hands: hands.iter().map(|one| (*one).into()).collect(),
            on: true,
        }
    }

    const GO: &dyn Fn() -> bool = &|| false;

    #[test]
    fn a_program_says_what_it_can_do_and_does_it() {
        let dir = tempfile::tempdir().unwrap();
        let outside = Outside::start(&tool("good", &[]), dir.path(), GO).unwrap();
        let names: Vec<_> = outside.skills.iter().map(|one| one.name.as_str()).collect();
        // Two pages of them, one with a name that no maker takes, and one without a shape that is left out.
        assert_eq!(names, ["shelf__add", "shelf__see_env", "shelf__bad"]);
        let call = |at: usize, input| outside.call(&outside.skills[at], &input, GO);
        assert_eq!(call(0, json!({"a": 2, "b": 3})).unwrap(), "5");
        let error = call(2, json!({})).err().unwrap().to_string();
        assert!(error.contains("It did not work"), "{error}");
        // Nothing of this computer that it was not given.
        let env = call(1, json!({})).unwrap();
        assert!(
            env.contains("PATH") && !env.contains("CARGO_MANIFEST_DIR"),
            "{env}"
        );
    }

    #[test]
    fn what_was_handed_over_does_not_come_back() {
        let dir = tempfile::tempdir().unwrap();
        // Any variable that is there on every computer with these tests.
        let outside =
            Outside::start(&tool("good", &["CARGO_MANIFEST_DIR"]), dir.path(), GO).unwrap();
        let env = outside.call(&outside.skills[1], &json!({}), GO).unwrap();
        assert!(env.contains("CARGO_MANIFEST_DIR=[hidden]"), "{env}");
    }

    #[test]
    fn a_program_that_is_missing_or_ends_says_why() {
        let dir = tempfile::tempdir().unwrap();
        let why = |tool: &OutsideTool| Outside::start(tool, dir.path(), GO).err().unwrap();
        let ended = why(&tool("broken", &[]));
        assert!(ended.to_string().contains("ended by itself"), "{ended}");
        assert!(format!("{ended:?}").contains("no shelf today"), "{ended:?}");
        let mut missing = tool("good", &[]);
        missing.command = "no-such-program-here".into();
        assert!(why(&missing).to_string().contains("no-such-program-here"));
        assert!(
            why(&tool("good", &["NO_SUCH_VARIABLE"]))
                .to_string()
                .contains("NO_SUCH_VARIABLE")
        );
        let begin = Instant::now();
        let stopped = Outside::start(&tool("silent", &[]), dir.path(), &|| true);
        assert!(stopped.is_err() && begin.elapsed() < Duration::from_secs(5));
    }

    #[test]
    fn a_list_is_put_in_order_and_kept() {
        let dir = tempfile::tempdir().unwrap();
        assert!(read(dir.path(), "p1").unwrap().is_empty());
        let mut one = tool("good", &[" TOKEN ", ""]);
        one.name = " Shelf ".into();
        let all = tidy(vec![one.clone()]).unwrap();
        assert_eq!(
            (all[0].name.as_str(), all[0].hands.clone()),
            ("shelf", vec!["TOKEN".to_owned()])
        );
        write(dir.path(), "p1", &all).unwrap();
        assert_eq!(read(dir.path(), "p1").unwrap(), all);
        assert!(tidy(vec![one.clone(), one.clone()]).is_err());
        for change in [
            |one: &mut OutsideTool| one.name = "a b".into(),
            |one: &mut OutsideTool| one.command = " ".into(),
            |one: &mut OutsideTool| one.command = "node \"a".into(),
            |one: &mut OutsideTool| one.hands = vec!["TOKEN=secret".into()],
        ] {
            let mut odd = one.clone();
            change(&mut odd);
            assert!(tidy(vec![odd]).is_err());
        }
        assert_eq!(
            words(r#"npx -y "C:\My files" ''"#).unwrap(),
            ["npx", "-y", r"C:\My files", ""]
        );
    }
}
