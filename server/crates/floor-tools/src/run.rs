//! Runs one command of an agent: for a limited time, with a limited output, without the settings of the person that
//! may be keys, and without leaving anything behind. Whether it may run at all is decided in [`crate::policy`].

use crate::{
    policy::Shell,
    redact::{cut_end, cut_start},
    sandbox::{Sandbox, Way},
    shells,
    tree::Tree,
};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use std::{
    collections::VecDeque,
    ffi::OsString,
    io::Read,
    path::Path,
    process::{Child, Command, Stdio},
    sync::mpsc::{Receiver, RecvTimeoutError, SyncSender, sync_channel},
    thread,
    time::{Duration, Instant},
};

/// What the page gets of one command, in bytes.
const SHOWN: usize = 1024 * 1024;
/// What the model gets, from the start and from the end. The end of a test says most.
const FIRST: usize = 6 * 1024;
const LAST: usize = 14 * 1024;
/// How long the last words may take after the program is gone.
const LINGER: Duration = Duration::from_millis(500);

pub struct Order<'a> {
    pub line: &'a str,
    pub folder: &'a Path,
    pub patience: Duration,
    /// Locks the command into its folder. Without one it runs with all rights of the person.
    pub sandbox: Option<&'a Sandbox>,
    /// The person said yes to a command that needs it. Without this it is closed, see [`CLOSED`].
    pub network: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum End {
    Ended,
    Stopped,
    TooLong,
}

#[derive(Debug)]
pub struct Ran {
    pub end: End,
    /// Nothing when it was stopped by force.
    pub code: Option<i32>,
    /// For the model: without colours, and only the first and the last part when it was long.
    pub text: String,
}

/// Settings that programs need to work at all. Everything else of the person stays out, so a key that is called
/// something unexpected stays out as well.
const NEEDED: &[&str] = &[
    "PATH",
    "HOME",
    "USER",
    "LOGNAME",
    "USERNAME",
    "USERPROFILE",
    "HOMEDRIVE",
    "HOMEPATH",
    "SHELL",
    "TMPDIR",
    "TEMP",
    "TMP",
    "LANG",
    "LC_ALL",
    "LC_CTYPE",
    "TZ",
    "SYSTEMROOT",
    "WINDIR",
    "SYSTEMDRIVE",
    "COMSPEC",
    "PATHEXT",
    "APPDATA",
    "LOCALAPPDATA",
    "PROGRAMFILES",
    "PROGRAMFILES(X86)",
    "PROGRAMW6432",
    "PROGRAMDATA",
    "COMMONPROGRAMFILES",
    "ALLUSERSPROFILE",
    "PUBLIC",
    "OS",
    "NUMBER_OF_PROCESSORS",
    "PROCESSOR_ARCHITECTURE",
    "CARGO_HOME",
    "RUSTUP_HOME",
    "GOPATH",
    "GOROOT",
    "GOCACHE",
    "JAVA_HOME",
    "NVM_DIR",
    "NVM_HOME",
    "NVM_SYMLINK",
    "VOLTA_HOME",
    "PNPM_HOME",
    "PYENV_ROOT",
    "DOTNET_ROOT",
    "XDG_CACHE_HOME",
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "XDG_RUNTIME_DIR",
];

/// Nobody is there to answer a question, to look at a page or to write in an editor.
const QUIET: &[(&str, &str)] = &[
    ("CI", "1"),
    ("PAGER", "cat"),
    ("EDITOR", "true"),
    ("GIT_PAGER", "cat"),
    ("GIT_EDITOR", "true"),
    ("GIT_TERMINAL_PROMPT", "0"),
    ("GCM_INTERACTIVE", "never"),
    // Whatever a script tries: git neither sends nor fetches, and gets no passwords.
    ("GIT_ALLOW_PROTOCOL", "none"),
    ("GIT_CONFIG_COUNT", "2"),
    ("GIT_CONFIG_KEY_0", "credential.helper"),
    ("GIT_CONFIG_VALUE_0", ""),
    ("GIT_CONFIG_KEY_1", "core.hooksPath"),
    ("GIT_CONFIG_VALUE_1", "/dev/null"),
    ("npm_config_update_notifier", "false"),
    ("npm_config_fund", "false"),
    ("npm_config_audit", "false"),
    // Windows looks into the folder itself first when somebody names a program. Not any more.
    ("NoDefaultCurrentDirectoryInExePath", "1"),
];

/// Sends programs that listen to these to a port where nobody is, so that they fail fast. With a sandbox on macOS
/// and Linux, and with a container on Windows, the system blocks the network as well.
const CLOSED: &[(&str, &str)] = &[
    ("HTTP_PROXY", NOWHERE),
    ("HTTPS_PROXY", NOWHERE),
    ("ALL_PROXY", NOWHERE),
    ("http_proxy", NOWHERE),
    ("https_proxy", NOWHERE),
    ("all_proxy", NOWHERE),
    // What a test starts on this computer is still reached.
    ("NO_PROXY", "localhost,127.0.0.1,::1,[::1]"),
    ("no_proxy", "localhost,127.0.0.1,::1,[::1]"),
    // Node only listens to the proxy settings when told to.
    ("NODE_USE_ENV_PROXY", "1"),
    ("npm_config_offline", "true"),
    ("CARGO_NET_OFFLINE", "true"),
    ("PIP_NO_INDEX", "1"),
    ("GOPROXY", "off"),
];
const NOWHERE: &str = "http://127.0.0.1:9";

/// Whether what a closed command printed looks as if it wanted the network.
pub fn wanted_network(text: &str) -> bool {
    [
        "127.0.0.1:9",
        "127.0.0.1 port 9",
        "ENOTCACHED",
        "--offline was specified",
        "Could not resolve",
        "ENOTFOUND",
        "EAI_AGAIN",
        "ENETUNREACH",
        "Network is unreachable",
    ]
    .iter()
    .any(|sign| text.contains(sign))
}

/// A long row of letters and digits, or the way the makers of models and others begin their keys.
fn looks_like_a_key(value: &str) -> bool {
    const BEGINNINGS: &[&str] = &[
        "sk-",
        "sk_",
        "pk_",
        "rk_",
        "ghp_",
        "gho_",
        "ghs_",
        "ghu_",
        "github_pat_",
        "glpat-",
        "npm_",
        "xai-",
        "gsk_",
        "hf_",
        "AIza",
        "AKIA",
        "ASIA",
        "eyJ",
        "xoxb-",
        "xoxp-",
    ];
    BEGINNINGS.iter().any(|start| value.starts_with(start))
        || (value.len() >= 32
            && value.bytes().all(|one| one.is_ascii_alphanumeric())
            && value.bytes().any(|one| one.is_ascii_digit())
            && value.bytes().any(|one| one.is_ascii_alphabetic()))
}

pub(crate) fn environment(
    all: impl Iterator<Item = (OsString, OsString)>,
) -> Vec<(OsString, OsString)> {
    let mut kept: Vec<_> = all
        .filter(|(name, value)| {
            let name = name.to_string_lossy().to_uppercase();
            NEEDED.contains(&name.as_str()) && !looks_like_a_key(&value.to_string_lossy())
        })
        .collect();
    kept.extend(
        QUIET
            .iter()
            .map(|(name, value)| ((*name).into(), (*value).into())),
    );
    kept
}

/// What the model gets to read.
#[derive(Default)]
struct Kept {
    first: Vec<u8>,
    last: VecDeque<u8>,
    left_out: usize,
}

impl Kept {
    fn add(&mut self, piece: &[u8]) {
        let room = FIRST.saturating_sub(self.first.len()).min(piece.len());
        self.first.extend_from_slice(&piece[..room]);
        self.last.extend(&piece[room..]);
        if self.last.len() > LAST {
            let more = self.last.len() - LAST;
            self.last.drain(..more);
            self.left_out += more;
        }
    }

    fn text(mut self) -> String {
        let mut all = self.first;
        if self.left_out > 0 {
            // At the ends of lines: half a key would not be known as one any more.
            let ends = |one: &u8| *one == b'\n';
            let keep = match all.iter().rposition(ends) {
                Some(at) => at + 1,
                None => cut_end(&String::from_utf8_lossy(&all)).len().min(all.len()),
            };
            self.left_out += all.len() - keep;
            all.truncate(keep);
            let skip = match self.last.iter().position(ends) {
                Some(at) => at + 1,
                None => {
                    let last = String::from_utf8_lossy(self.last.make_contiguous()).into_owned();
                    let rest = cut_start(&last).len();
                    self.last.len().saturating_sub(rest)
                }
            };
            self.left_out += skip;
            self.last.drain(..skip);
            all.extend(
                format!(
                    "\n[{} bytes are left out here. Print less to see them.]\n",
                    self.left_out
                )
                .bytes(),
            );
        }
        all.extend(self.last);
        plain(&String::from_utf8_lossy(&all))
    }
}

/// Without colours and other orders to a terminal.
pub fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut letters = text.chars().peekable();
    while let Some(one) = letters.next() {
        match one {
            '\u{1b}' => match letters.next() {
                Some('[') => {
                    for one in letters.by_ref() {
                        if ('@'..='~').contains(&one) {
                            break;
                        }
                    }
                }
                Some(']') => {
                    while let Some(one) = letters.next() {
                        if one == '\u{7}'
                            || (one == '\u{1b}' && letters.next_if_eq(&'\\').is_some())
                        {
                            break;
                        }
                    }
                }
                _ => {}
            },
            '\r' => {}
            one if one.is_control() && !matches!(one, '\n' | '\t') => {}
            one => out.push(one),
        }
    }
    out
}

/// The part that ends between two letters. A letter that is cut waits for its other half.
fn whole(waiting: &mut Vec<u8>) -> String {
    let length = match std::str::from_utf8(waiting) {
        Ok(text) => text.len(),
        Err(error) if error.error_len().is_none() => error.valid_up_to(),
        Err(_) => waiting.len(),
    };
    let rest = waiting.split_off(length);
    let text = String::from_utf8_lossy(waiting).into_owned();
    *waiting = rest;
    text
}

fn read_all(mut from: impl Read, to: &SyncSender<Vec<u8>>) {
    let mut piece = [0; 8192];
    while let Ok(count @ 1..) = from.read(&mut piece) {
        if to.send(piece[..count].to_vec()).is_err() {
            return;
        }
    }
}

struct Hearing<'a> {
    kept: Kept,
    waiting: Vec<u8>,
    shown: usize,
    hear: &'a mut dyn FnMut(&str),
}

impl Hearing<'_> {
    fn add(&mut self, piece: &[u8]) {
        self.kept.add(piece);
        if self.shown > SHOWN {
            return;
        }
        self.shown += piece.len();
        self.waiting.extend_from_slice(piece);
        let text = whole(&mut self.waiting);
        if !text.is_empty() {
            (self.hear)(&text);
        }
        if self.shown > SHOWN {
            (self.hear)("\n[There is more than fits here.]\n");
        }
    }

    fn rest(&mut self, pieces: &Receiver<Vec<u8>>) {
        let until = Instant::now() + LINGER;
        while let Ok(piece) = pieces.recv_timeout(until.saturating_duration_since(Instant::now())) {
            self.add(&piece);
        }
    }
}

/// The shell and the line, without a lock.
fn unlocked(line: &str) -> Command {
    let (program, shell) = shells::for_agents();
    let mut command = Command::new(program);
    match shell {
        Shell::PowerShell => {
            command.args(["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", line]);
        }
        _ => {
            command.args(["-c", line]);
        }
    }
    command
}

/// What a command prints, line by line or as it comes.
type Prints = Option<Box<dyn Read + Send>>;

/// A command at work, with everything that it started.
enum Running {
    Program {
        child: Child,
        tree: Tree,
    },
    #[cfg(windows)]
    Container(crate::sandbox::container::Running),
}

impl Running {
    fn is_over(&mut self) -> Result<bool> {
        match self {
            Self::Program { child, .. } => is_over(child),
            #[cfg(windows)]
            Self::Container(running) => Ok(running.is_over()),
        }
    }

    /// Ends whatever is still there. The code is only worth something when it was over before.
    fn end(self) -> Result<Option<i32>> {
        match self {
            Self::Program { mut child, tree } => {
                tree.end();
                let _ = child.kill();
                Ok(child.wait()?.code())
            }
            #[cfg(windows)]
            Self::Container(running) => Ok(running.end()),
        }
    }
}

/// With a sandbox it is locked or it does not run at all.
fn start(order: &Order) -> std::io::Result<(Running, Prints, Prints)> {
    let (way, settings) = match order.sandbox {
        Some(sandbox) => sandbox.command(order.line, order.folder, order.network)?,
        None => (Way::Program(unlocked(order.line)), Vec::new()),
    };
    let mut all = environment(std::env::vars_os());
    all.extend(
        settings
            .into_iter()
            .map(|(name, value)| (name.into(), value)),
    );
    let closed = CLOSED.iter().filter(|_| !order.network);
    all.extend(closed.map(|(name, value)| ((*name).into(), (*value).into())));
    #[cfg_attr(not(windows), allow(clippy::infallible_destructuring_match))]
    let mut command = match way {
        Way::Program(command) => command,
        #[cfg(windows)]
        Way::Container(start) => {
            let (running, out, errors) = start.start(order.folder, all)?;
            let prints = |file: Option<std::fs::File>| file.map(|file| Box::new(file) as _);
            return Ok((Running::Container(running), prints(out), prints(errors)));
        }
    };
    command
        .current_dir(order.folder)
        .env_clear()
        .envs(all)
        .stdin(Stdio::null())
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
    let out = child.stdout.take().map(|out| Box::new(out) as _);
    let errors = child.stderr.take().map(|errors| Box::new(errors) as _);
    Ok((Running::Program { child, tree }, out, errors))
}

/// Runs it to its end, until `stop` says so, or until it took too long. `hear` gets what it prints while it runs.
pub fn run(order: &Order, stop: &dyn Fn() -> bool, hear: &mut dyn FnMut(&str)) -> Result<Ran> {
    if stop() {
        return Ok(Ran {
            end: End::Stopped,
            code: None,
            text: String::new(),
        });
    }
    let (mut running, out, errors) = start(order).map_err(|error| {
        ApiError::new(ErrorCode::Internal, "The command could not be started.").with(error)
    })?;
    let (say, pieces) = sync_channel(64);
    let more = say.clone();
    thread::spawn(move || out.map(|out| read_all(out, &say)));
    thread::spawn(move || errors.map(|errors| read_all(errors, &more)));
    let mut hearing = Hearing {
        kept: Kept::default(),
        waiting: Vec::new(),
        shown: 0,
        hear,
    };
    let start = Instant::now();
    let mut quiet = false;
    let end = loop {
        if quiet {
            // Whoever closes its output may still be at work.
            thread::sleep(Duration::from_millis(20));
        } else {
            match pieces.recv_timeout(Duration::from_millis(30)) {
                Ok(piece) => hearing.add(&piece),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => quiet = true,
            }
        }
        if stop() {
            break End::Stopped;
        }
        if start.elapsed() > order.patience {
            break End::TooLong;
        }
        if running.is_over()? {
            break End::Ended;
        }
    };
    let code = running.end()?.filter(|_| end == End::Ended);
    hearing.rest(&pieces);
    Ok(Ran {
        end,
        code,
        text: hearing.kept.text(),
    })
}

/// Without taking note of its end on a Mac or on Linux: its number has to stay its own until its group is gone.
fn is_over(child: &mut std::process::Child) -> Result<bool> {
    #[cfg(unix)]
    {
        use rustix::process::{Pid, WaitId, WaitIdOptions, waitid};
        let Some(pid) = child.id().try_into().ok().and_then(Pid::from_raw) else {
            return Ok(true);
        };
        let how = WaitIdOptions::EXITED | WaitIdOptions::NOHANG | WaitIdOptions::NOWAIT;
        Ok(waitid(WaitId::Pid(pid), how)
            .map_err(std::io::Error::from)?
            .is_some())
    }
    #[cfg(windows)]
    Ok(child.try_wait()?.is_some())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sandbox::Holder;
    use std::{fs, sync::LazyLock};

    /// Every test with a real program runs without the lock and, where there is one, with it.
    fn both() -> Vec<Option<&'static Sandbox>> {
        static HOLDER: LazyLock<Holder> = LazyLock::new(Holder::for_tests);
        let locked = HOLDER.get();
        if cfg!(windows) {
            assert!(locked.is_ok(), "{:?}", locked.err());
        }
        std::iter::once(None).chain(locked.ok().map(Some)).collect()
    }

    fn go(line: &str, patience: u64, stop: &dyn Fn() -> bool) -> (Ran, String) {
        let mut all = both();
        let last = all.pop().flatten();
        if last.is_some() {
            go_in(None, line, patience, stop);
        }
        go_in(last, line, patience, stop)
    }

    fn go_in(
        sandbox: Option<&Sandbox>,
        line: &str,
        patience: u64,
        stop: &dyn Fn() -> bool,
    ) -> (Ran, String) {
        let folder = tempfile::tempdir().unwrap();
        let order = Order {
            line,
            folder: folder.path(),
            patience: Duration::from_secs(patience),
            sandbox,
            network: false,
        };
        let mut heard = String::new();
        let ran = run(&order, stop, &mut |text| heard.push_str(text)).unwrap();
        (ran, heard)
    }

    fn never() -> bool {
        false
    }

    #[test]
    fn it_gives_what_was_printed_and_how_it_ended() {
        for sandbox in both() {
            let line = "echo 'một hai'; echo ba >&2; exit 3";
            let (ran, heard) = go_in(sandbox, line, 60, &never);
            assert_eq!((ran.end, ran.code), (End::Ended, Some(3)));
            for text in [&ran.text, &heard] {
                assert!(
                    text.contains("một hai\n") && text.contains("ba\n"),
                    "{text}"
                );
            }
        }
        let (ran, heard) = go("printf '\\033[31mred\\033[0m\\n'", 60, &never);
        assert_eq!(ran.text, "red\n");
        assert!(heard.contains('\u{1b}'));
    }

    #[test]
    fn a_long_output_keeps_its_start_and_its_end() {
        let line = "node -e \"for (let i = 0; i < 400000; i++) console.log('line ' + i)\"";
        let (ran, heard) = go(line, 120, &never);
        assert!(ran.text.starts_with("line 0\n") && ran.text.ends_with("line 399999\n"));
        assert!(ran.text.contains("are left out here"));
        assert!(ran.text.len() < FIRST + LAST + 200, "{}", ran.text.len());
        assert!(heard.len() < SHOWN + 10_000 && heard.ends_with("fits here.]\n"));
    }

    #[test]
    fn nothing_that_may_be_a_key_goes_along() {
        let all = [
            ("PATH", "/bin"),
            ("Path", "C:\\"),
            ("ANTHROPIC_API_KEY", "x"),
            ("MY_THING", "sk-ant-123"),
            ("HOME", "ghp_0123456789"),
            ("LANG", "0123456789abcdef0123456789abcdef"),
            ("AWS_SECRET", "x"),
            ("DATABASE_URL", "postgres://a:b@c"),
        ];
        let kept = environment(
            all.into_iter()
                .map(|(name, value)| (name.into(), value.into())),
        );
        let names: Vec<_> = kept
            .iter()
            .map(|(name, _)| name.to_string_lossy())
            .collect();
        assert_eq!(names[..3], ["PATH", "Path", "CI"]);
        // The way it really is: the tests themselves have a CARGO that is not passed on.
        let (ran, _) = go("env", 60, &never);
        assert!(std::env::var_os("CARGO_MANIFEST_DIR").is_some());
        assert!(!ran.text.contains("CARGO_MANIFEST_DIR"), "{}", ran.text);
        assert!(ran.text.contains("GIT_ALLOW_PROTOCOL=none"));
    }

    /// Something that goes on writing to a file: whether it is dead can be seen without asking the computer.
    fn children_die(patience: u64, stop: &dyn Fn(Duration) -> bool, wanted: End) {
        for sandbox in both() {
            children_die_in(sandbox, patience, stop, wanted);
        }
    }

    fn children_die_in(
        sandbox: Option<&Sandbox>,
        patience: u64,
        stop: &dyn Fn(Duration) -> bool,
        wanted: End,
    ) {
        let folder = tempfile::tempdir().unwrap();
        fs::write(
            folder.path().join("beat.js"),
            "const fs = require('fs'); setInterval(() => fs.appendFileSync('beat.txt', 'x'), 50);",
        )
        .unwrap();
        fs::write(
            folder.path().join("start.js"),
            "require('child_process').spawn(process.execPath, ['beat.js'], { stdio: 'inherit' }); setInterval(() => {}, 1000);",
        )
        .unwrap();
        let start = Instant::now();
        let order = Order {
            line: "node start.js & node start.js",
            folder: folder.path(),
            patience: Duration::from_secs(patience),
            sandbox,
            network: false,
        };
        let ran = run(&order, &|| stop(start.elapsed()), &mut |_| ()).unwrap();
        assert_eq!((ran.end, ran.code), (wanted, None));
        assert!(start.elapsed() < Duration::from_secs(30));
        thread::sleep(Duration::from_millis(300));
        let beats = || fs::metadata(folder.path().join("beat.txt")).unwrap().len();
        let before = beats();
        assert!(before > 0);
        thread::sleep(Duration::from_millis(500));
        assert_eq!(beats(), before);
    }

    #[test]
    fn a_stop_ends_everything_below() {
        children_die(60, &|since| since > Duration::from_secs(4), End::Stopped);
    }

    #[test]
    fn time_is_up_for_everything_below() {
        children_die(4, &|_| false, End::TooLong);
    }

    #[test]
    fn what_goes_on_in_the_background_ends_with_the_command() {
        for sandbox in both() {
            let folder = tempfile::tempdir().unwrap();
            let start = Instant::now();
            let order = Order {
                line: "sleep 60 & echo done",
                folder: folder.path(),
                patience: Duration::from_secs(60),
                sandbox,
                network: false,
            };
            let ran = run(&order, &never, &mut |_| ()).unwrap();
            assert_eq!((ran.code, ran.text.as_str()), (Some(0), "done\n"));
            assert!(start.elapsed() < Duration::from_secs(20));
        }
    }
}
