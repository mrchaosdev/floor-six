//! Terminals of the person at the keyboard. Agents do not run anything in here.

use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, OpenTerminal, Terminal},
};
use portable_pty::{Child, CommandBuilder, MasterPty, PtySize, native_pty_system};
use std::{
    collections::VecDeque,
    fmt::Display,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, MutexGuard, PoisonError,
        atomic::{AtomicU64, Ordering},
        mpsc as wait,
    },
    thread,
    time::Duration,
};
use tokio::sync::{broadcast, mpsc, watch};

/// What a page gets again when it connects.
const KEPT: usize = 256 * 1024;
/// Pieces a page may be behind before it is cut off. A piece is at most 8 KB.
const BEHIND: usize = 2048;
const MOST_OPEN: usize = 32;
/// Ended terminals that can still be looked at, so a shell that stops at once can say why.
const MOST_ENDED: usize = 8;
/// How long a program may take to go.
const PATIENCE: Duration = Duration::from_secs(5);

/// Set when the shell has ended. The number is not known when it was stopped by force.
pub type Over = Option<Option<i32>>;

fn lock<T>(it: &Mutex<T>) -> MutexGuard<'_, T> {
    it.lock().unwrap_or_else(PoisonError::into_inner)
}

fn failed(error: impl Display) -> ApiError {
    ApiError::new(ErrorCode::Internal, "The terminal could not be started.").with(error)
}

struct Shell {
    name: &'static str,
    program: PathBuf,
    args: &'static [&'static str],
}

fn on_path(program: &str) -> Option<PathBuf> {
    std::env::split_paths(&std::env::var_os("PATH")?)
        .filter(|folder| folder.is_absolute())
        .map(|folder| folder.join(program))
        .find(|file| file.is_file())
}

/// The shells of this computer, the usual one first.
fn shells() -> Vec<Shell> {
    let mut all = Vec::new();
    if cfg!(windows) {
        let system = std::env::var_os("SystemRoot").map_or("C:\\Windows".into(), PathBuf::from);
        let system = system.join("System32");
        all.push(Shell {
            name: "PowerShell",
            program: on_path("pwsh.exe")
                .unwrap_or_else(|| system.join("WindowsPowerShell\\v1.0\\powershell.exe")),
            args: &["-NoLogo"],
        });
        // Not simply `bash` from the path: that may be the one of Linux inside Windows.
        let git = on_path("git.exe");
        let near = git.iter().flat_map(|git| git.ancestors().skip(1));
        let usual = ["ProgramFiles", "ProgramW6432", "LOCALAPPDATA"]
            .into_iter()
            .filter_map(std::env::var_os)
            .flat_map(|folder| {
                let folder = PathBuf::from(folder);
                [folder.join("Git"), folder.join("Programs\\Git")]
            });
        let bash = near
            .map(Path::to_path_buf)
            .chain(usual)
            .find(|folder| folder.join("git-bash.exe").is_file())
            .map(|folder| folder.join("bin\\bash.exe"))
            .filter(|bash| bash.is_file());
        all.extend(bash.map(|program| Shell {
            name: "Git Bash",
            program,
            args: &["--login", "-i"],
        }));
        all.push(Shell {
            name: "Command Prompt",
            program: system.join("cmd.exe"),
            args: &[],
        });
    } else {
        let mine = std::env::var_os("SHELL").map(PathBuf::from);
        let known = [
            ("zsh", "/bin/zsh"),
            ("zsh", "/usr/bin/zsh"),
            ("bash", "/bin/bash"),
            ("bash", "/usr/bin/bash"),
            ("fish", "/usr/bin/fish"),
            ("fish", "/usr/local/bin/fish"),
            ("fish", "/opt/homebrew/bin/fish"),
            ("sh", "/bin/sh"),
        ];
        let name = |path: &Path| {
            known
                .iter()
                .find(|(name, _)| path.file_name().is_some_and(|file| file == *name))
                .map_or("shell", |(name, _)| *name)
        };
        let mine = mine.filter(|path| path.is_absolute() && path.is_file());
        for program in mine
            .into_iter()
            .chain(known.iter().map(|(_, path)| PathBuf::from(path)))
        {
            let name = name(&program);
            if program.is_file() && !all.iter().any(|one: &Shell| one.name == name) {
                all.push(Shell {
                    name,
                    program,
                    args: &["-l"],
                });
            }
        }
    }
    all
}

fn choose(wanted: Option<&str>) -> Result<Shell> {
    let mut all = shells();
    let at = match wanted {
        None => 0,
        Some(wanted) => all
            .iter()
            .position(|one| one.name.eq_ignore_ascii_case(wanted))
            .unwrap_or(all.len()),
    };
    if at < all.len() {
        return Ok(all.swap_remove(at));
    }
    let names: Vec<&str> = all.iter().map(|one| one.name).collect();
    Err(
        ApiError::new(ErrorCode::BadRequest, "That shell is not on this computer.")
            .with(format!("There is: {}", names.join(", "))),
    )
}

/// Everything that was started in a terminal, so that nothing stays behind when it ends.
#[cfg(windows)]
mod tree {
    use portable_pty::Child;
    use win32job::{ExtendedLimitInfo, Job};

    /// Windows ends whatever is in the job when this is dropped, also when the server itself is killed.
    pub struct Tree {
        _job: Option<Job>,
    }

    impl Tree {
        pub fn of(child: &dyn Child, _tty: Option<String>) -> Self {
            let hold = || {
                let mut limits = ExtendedLimitInfo::new();
                limits.limit_kill_on_job_close();
                let job = Job::create_with_limit_info(&limits).ok()?;
                job.assign_process(child.as_raw_handle()? as isize).ok()?;
                Some(job)
            };
            Self { _job: hold() }
        }

        pub fn end(self) {}
    }

    pub fn hang_up(_shell: Option<u32>, _tty: Option<&str>) {}
}

#[cfg(unix)]
mod tree {
    use portable_pty::Child;
    use rustix::process::{Pid, Signal, kill_process};
    use std::{collections::HashSet, process::Command, thread, time::Duration};

    pub struct Tree {
        tty: Option<String>,
    }

    impl Tree {
        pub fn of(_child: &dyn Child, tty: Option<String>) -> Self {
            Self { tty }
        }

        /// The shell is gone, and its number may belong to somebody else by now. What still sits at the terminal is ours.
        pub fn end(self) {
            hang_up(None, self.tty.as_deref());
        }
    }

    /// Everything below `shell`, and everything at the terminal `tty` even when its parent is gone.
    fn members(shell: Option<u32>, tty: Option<&str>) -> Vec<i32> {
        let Ok(out) = Command::new("ps")
            .args(["-A", "-o", "pid=,ppid=,tty="])
            .output()
        else {
            return shell
                .and_then(|pid| pid.try_into().ok())
                .into_iter()
                .collect();
        };
        let out = String::from_utf8_lossy(&out.stdout);
        let all: Vec<(i32, i32, &str)> = out
            .lines()
            .filter_map(|line| {
                let mut words = line.split_whitespace();
                Some((
                    words.next()?.parse().ok()?,
                    words.next()?.parse().ok()?,
                    words.next().unwrap_or_default(),
                ))
            })
            .collect();
        let mut found: HashSet<i32> = shell
            .and_then(|pid| pid.try_into().ok())
            .into_iter()
            .collect();
        found.extend(
            all.iter()
                .filter(|(_, _, at)| Some(*at) == tty)
                .map(|(pid, _, _)| *pid),
        );
        loop {
            let before = found.len();
            for (pid, parent, _) in &all {
                if found.contains(parent) {
                    found.insert(*pid);
                }
            }
            if found.len() == before {
                break;
            }
        }
        // Never everybody, never the first process, never the server.
        let me = std::process::id() as i32;
        found
            .into_iter()
            .filter(|pid| *pid > 1 && *pid != me)
            .collect()
    }

    /// Asks everything to go, and makes it go when it does not.
    pub fn hang_up(shell: Option<u32>, tty: Option<&str>) {
        let all = members(shell, tty);
        for signal in [Signal::HUP, Signal::KILL] {
            for pid in &all {
                if let Some(pid) = Pid::from_raw(*pid) {
                    let _ = kill_process(pid, signal);
                }
            }
            if all.is_empty() {
                return;
            }
            thread::sleep(Duration::from_millis(100));
        }
    }
}

/// Questions of a program to the terminal. Printed a second time they would be answered a second time, into the shell.
const QUESTIONS: &[&[u8]] = &[
    b"\x1b[5n",
    b"\x1b[6n",
    b"\x1b[c",
    b"\x1b[0c",
    b"\x1b[>c",
    b"\x1b[>0c",
    b"\x1b]10;?",
    b"\x1b]11;?",
];
#[cfg(windows)]
const WHERE: &[u8] = b"\x1b[6n";

fn without_questions(text: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(text.len());
    let mut rest = text;
    while let Some(first) = rest.first() {
        match QUESTIONS.iter().find(|one| rest.starts_with(one)) {
            Some(question) => rest = &rest[question.len()..],
            None => {
                out.push(*first);
                rest = &rest[1..];
            }
        }
    }
    out
}

#[derive(Default)]
struct Screen {
    last: VecDeque<u8>,
    cut: bool,
    /// A page was here before, and has answered what there was to answer.
    seen: bool,
}

impl Screen {
    fn add(&mut self, text: &[u8]) {
        self.last.extend(text);
        if self.last.len() > KEPT {
            self.cut = true;
            self.last.drain(..self.last.len() - KEPT);
        }
    }

    fn again(&mut self) -> Vec<u8> {
        let mut text: Vec<u8> = self.last.iter().copied().collect();
        if self.cut {
            // What is left may begin halfway a letter or a colour.
            let start = text.iter().position(|byte| *byte == b'\n');
            text.drain(..start.map_or(0, |at| at + 1));
        }
        if std::mem::replace(&mut self.seen, true) {
            text = without_questions(&text);
        }
        text
    }
}

/// One open terminal.
pub struct Tab {
    pub about: Terminal,
    keys: mpsc::Sender<Vec<u8>>,
    screen: Mutex<Screen>,
    printed: broadcast::Sender<Arc<[u8]>>,
    over: watch::Sender<Over>,
    master: Mutex<Option<Box<dyn MasterPty + Send>>>,
    shell: Option<u32>,
    tty: Option<String>,
    killer: Mutex<Box<dyn portable_pty::ChildKiller + Send + Sync>>,
}

impl Tab {
    /// What was printed last, and everything from there on.
    pub fn attach(&self) -> (Vec<u8>, broadcast::Receiver<Arc<[u8]>>) {
        // Together, so that nothing falls in between.
        let mut screen = lock(&self.screen);
        (screen.again(), self.printed.subscribe())
    }

    pub fn over(&self) -> watch::Receiver<Over> {
        self.over.subscribe()
    }

    /// Typed text waits its turn when a program does not read.
    pub async fn input(&self, text: String) {
        let _ = self.keys.send(text.into_bytes()).await;
    }

    pub fn resize(&self, cols: u16, rows: u16) {
        if let Some(master) = &*lock(&self.master) {
            let _ = master.resize(size(cols, rows));
        }
    }

    fn print(&self, text: &[u8]) {
        let mut screen = lock(&self.screen);
        screen.add(text);
        // Nobody may be looking, which is fine.
        let _ = self.printed.send(text.into());
    }

    fn end(&self) {
        if self.over.borrow().is_none() {
            tree::hang_up(self.shell, self.tty.as_deref());
            let _ = lock(&self.killer).kill();
        }
    }
}

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize {
        cols: cols.clamp(2, 1000),
        rows: rows.clamp(1, 1000),
        pixel_width: 0,
        pixel_height: 0,
    }
}

type Tell = Arc<dyn Fn(&str) + Send + Sync>;

pub struct Terminals {
    tabs: Arc<Mutex<Vec<Arc<Tab>>>>,
    next: AtomicU64,
    /// Told the id of every terminal that ended.
    tell: Tell,
}

impl Terminals {
    pub fn new(tell: impl Fn(&str) + Send + Sync + 'static) -> Self {
        Self {
            tabs: Arc::default(),
            next: AtomicU64::new(1),
            tell: Arc::new(tell),
        }
    }

    pub fn list(&self) -> Vec<Terminal> {
        lock(&self.tabs)
            .iter()
            .filter(|tab| tab.over.borrow().is_none())
            .map(|tab| tab.about.clone())
            .collect()
    }

    pub fn get(&self, id: &str) -> Result<Arc<Tab>> {
        let found = lock(&self.tabs)
            .iter()
            .find(|tab| tab.about.id == id)
            .cloned();
        found.ok_or_else(|| ApiError::new(ErrorCode::NotFound, "There is no such terminal."))
    }

    pub fn open(&self, wanted: &OpenTerminal, folder: &Path) -> Result<Terminal> {
        if self.list().len() >= MOST_OPEN {
            return Err(ApiError::new(
                ErrorCode::NotNow,
                "Too many terminals are open.",
            ));
        }
        let shell = choose(wanted.shell.as_deref())?;
        let pair = native_pty_system()
            .openpty(size(wanted.cols, wanted.rows))
            .map_err(failed)?;
        let mut command = CommandBuilder::new(&shell.program);
        command.args(shell.args);
        command.cwd(folder);
        command.env("TERM", "xterm-256color");
        command.env("COLORTERM", "truecolor");
        // Keeps Git Bash in this folder instead of going home.
        command.env("CHERE_INVOKING", "1");
        let reader = pair.master.try_clone_reader().map_err(failed)?;
        let writer = pair.master.take_writer().map_err(failed)?;
        #[cfg(unix)]
        let tty = pair.master.tty_name().and_then(|path| {
            let path = path.strip_prefix("/dev").ok()?;
            Some(path.to_string_lossy().into_owned())
        });
        #[cfg(windows)]
        let tty = None;
        let child = pair.slave.spawn_command(command).map_err(failed)?;
        drop(pair.slave);

        let (keys, typed) = mpsc::channel(256);
        let tab = Arc::new(Tab {
            about: Terminal {
                id: format!("t{}", self.next.fetch_add(1, Ordering::Relaxed)),
                project: wanted.project.clone(),
                shell: shell.name.into(),
            },
            keys,
            screen: Mutex::default(),
            printed: broadcast::channel(BEHIND).0,
            over: watch::channel(None).0,
            shell: child.process_id(),
            tty,
            killer: Mutex::new(child.clone_killer()),
            master: Mutex::new(Some(pair.master)),
        });
        lock(&self.tabs).push(tab.clone());
        let about = tab.about.clone();
        thread::spawn(move || write_keys(writer, typed));
        let (dry, drained) = wait::channel::<()>();
        let printing = tab.clone();
        thread::spawn(move || {
            print_all(reader, &printing);
            drop(dry);
        });
        // Only when the shell is held is it given to anyone.
        let (held, ready) = wait::channel();
        let (tabs, tell) = (self.tabs.clone(), self.tell.clone());
        thread::spawn(move || see_off(child, &tab, held, &drained, &tabs, &tell));
        let _ = ready.recv_timeout(PATIENCE);
        Ok(about)
    }

    /// Ends the shell and everything that was started in it, and comes back when it is gone.
    pub fn close(&self, id: &str) -> Result<()> {
        let tab = self.get(id)?;
        tab.end();
        let gone = wait_until(|| tab.over.borrow().is_some());
        lock(&self.tabs).retain(|one| one.about.id != id);
        if gone {
            Ok(())
        } else {
            Err(ApiError::new(
                ErrorCode::Internal,
                "The terminal did not end in time.",
            ))
        }
    }

    pub fn close_all(&self) {
        let all: Vec<_> = lock(&self.tabs).clone();
        thread::scope(|scope| {
            for tab in &all {
                scope.spawn(|| tab.end());
            }
        });
        wait_until(|| all.iter().all(|tab| tab.over.borrow().is_some()));
    }
}

fn wait_until(done: impl Fn() -> bool) -> bool {
    for _ in 0..PATIENCE.as_millis() / 10 {
        if done() {
            return true;
        }
        thread::sleep(Duration::from_millis(10));
    }
    done()
}

fn write_keys(mut writer: Box<dyn Write + Send>, mut typed: mpsc::Receiver<Vec<u8>>) {
    while let Some(text) = typed.blocking_recv() {
        if writer
            .write_all(&text)
            .and_then(|()| writer.flush())
            .is_err()
        {
            return;
        }
    }
}

fn print_all(mut reader: Box<dyn Read + Send>, tab: &Tab) {
    let mut piece = [0; 8192];
    #[cfg(windows)]
    let mut asked = false;
    while let Ok(count @ 1..) = reader.read(&mut piece) {
        let text = &piece[..count];
        // Windows holds everything back until it knows where the cursor is. No page may be there yet to say so.
        #[cfg(windows)]
        if !asked && let Some(at) = text.windows(WHERE.len()).position(|part| part == WHERE) {
            asked = true;
            let _ = tab.keys.try_send(b"\x1b[1;1R".to_vec());
            tab.print(&[&text[..at], &text[at + WHERE.len()..]].concat());
            continue;
        }
        tab.print(text);
    }
}

/// Waits for the shell, cleans up behind it, and tells everybody.
fn see_off(
    mut child: Box<dyn Child + Send + Sync>,
    tab: &Tab,
    held: wait::Sender<()>,
    drained: &wait::Receiver<()>,
    tabs: &Mutex<Vec<Arc<Tab>>>,
    tell: &Tell,
) {
    let tree = tree::Tree::of(&*child, tab.tty.clone());
    let _ = held.send(());
    let status = child.wait();
    tree.end();
    // Out of the lock first: Windows waits here until the last words are read.
    let master = lock(&tab.master).take();
    drop(master);
    let _ = drained.recv_timeout(PATIENCE);
    let code = status
        .ok()
        .filter(|status| status.signal().is_none())
        .map(|status| status.exit_code() as i32);
    tab.over.send_replace(Some(code));
    let mut tabs = lock(tabs);
    let mut ended = tabs
        .iter()
        .filter(|tab| tab.over.borrow().is_some())
        .count();
    tabs.retain(|tab| {
        let old = ended > MOST_ENDED && tab.over.borrow().is_some();
        ended -= usize::from(old);
        !old
    });
    drop(tabs);
    tell(&tab.about.id);
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        fs,
        process::Command,
        sync::atomic::AtomicUsize,
        time::{Duration, Instant},
    };

    fn ask(shell: Option<&str>) -> OpenTerminal {
        OpenTerminal {
            project: "p1".into(),
            shell: shell.map(str::to_owned),
            cols: 100,
            rows: 30,
        }
    }

    fn text(tab: &Tab) -> String {
        let bytes: Vec<u8> = lock(&tab.screen).last.iter().copied().collect();
        String::from_utf8_lossy(&bytes).into_owned()
    }

    fn until(what: &str, tab: &Tab, done: impl Fn() -> bool) {
        let start = Instant::now();
        while !done() {
            assert!(
                start.elapsed() < Duration::from_secs(60),
                "waited for {what}, got {:?}",
                text(tab)
            );
            thread::sleep(Duration::from_millis(30));
        }
    }

    async fn type_in(tab: &Tab, line: &str) {
        tab.input(format!("{line}\r")).await;
    }

    fn alive(pid: &str) -> bool {
        let out = if cfg!(windows) {
            Command::new("tasklist")
                .args(["/NH", "/FO", "CSV", "/FI", &format!("PID eq {pid}")])
                .output()
        } else {
            Command::new("ps").args(["-o", "stat=", "-p", pid]).output()
        };
        let out = String::from_utf8_lossy(&out.unwrap().stdout).into_owned();
        // One that has ended and only waits to be counted is not alive.
        out.contains(&format!("\"{pid}\""))
            || (cfg!(unix) && !matches!(out.trim(), "" | "Z" | "Z+"))
    }

    /// Runs a shell: it starts in the folder, speaks Vietnamese, starts something in the background, and leaves nothing behind.
    async fn whole_life(shell: Option<&str>) {
        let all = tempfile::tempdir().unwrap();
        let folder = all.path().join("Dự án của tôi");
        fs::create_dir(&folder).unwrap();
        let folder = fs::canonicalize(&folder).unwrap();
        let folder = PathBuf::from(folder.to_string_lossy().trim_start_matches(r"\\?\"));
        let told = Arc::new(AtomicUsize::new(0));
        let count = told.clone();
        let terminals = Terminals::new(move |_| {
            count.fetch_add(1, Ordering::SeqCst);
        });
        let about = terminals.open(&ask(shell), &folder).unwrap();
        let tab = terminals.get(&about.id).unwrap();
        let posix = about.shell != "PowerShell" && about.shell != "Command Prompt";
        until("a prompt", &tab, || !text(&tab).trim().is_empty());
        let (made, start) = match about.shell.as_str() {
            "PowerShell" => (
                "Set-Content -Encoding utf8 made.txt 'Cà phê sữa'",
                "$p = Start-Process -PassThru -NoNewWindow ping -ArgumentList '-n','300','127.0.0.1'; Set-Content pid.txt $p.Id",
            ),
            "Command Prompt" => ("echo made> made.txt", "start /b ping -n 300 127.0.0.1"),
            _ if cfg!(windows) => (
                "echo 'Cà phê sữa' > made.txt",
                "ping -n 300 127.0.0.1 >/dev/null & cat /proc/$!/winpid > pid.txt",
            ),
            _ => (
                "echo 'Cà phê sữa' > made.txt",
                "nohup sleep 300 >/dev/null 2>&1 & echo $! > pid.txt",
            ),
        };
        type_in(&tab, made).await;
        let file = |name: &str| fs::read_to_string(folder.join(name)).unwrap_or_default();
        until("the file", &tab, || !file("made.txt").trim().is_empty());
        if about.shell != "Command Prompt" {
            assert!(file("made.txt").contains("Cà phê sữa"), "{shell:?}");
        }
        tab.resize(71, 20);
        if posix {
            type_in(&tab, "stty size > size.txt").await;
            until("the size", &tab, || file("size.txt").trim() == "20 71");
        }
        type_in(&tab, start).await;
        let mut pid = String::new();
        if about.shell != "Command Prompt" {
            until("the child", &tab, || !file("pid.txt").trim().is_empty());
            pid = file("pid.txt").trim_start_matches('\u{feff}').trim().into();
            assert!(alive(&pid), "{pid} did not start");
        }
        let own = tab.shell.unwrap().to_string();
        assert!(alive(&own));
        terminals.close(&about.id).unwrap();
        thread::sleep(Duration::from_millis(300));
        assert!(!alive(&own), "the shell stayed behind");
        assert!(pid.is_empty() || !alive(&pid), "{pid} stayed behind");
        assert!(terminals.list().is_empty() && terminals.get(&about.id).is_err());
        assert_eq!(told.load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn the_usual_shell_lives_and_goes() {
        whole_life(None).await;
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn git_bash_lives_and_goes() {
        if choose(Some("git bash")).is_ok() {
            whole_life(Some("Git Bash")).await;
        }
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn the_command_prompt_lives_and_goes() {
        whole_life(Some("Command Prompt")).await;
    }

    #[tokio::test]
    async fn a_shell_that_ends_says_so_and_can_be_read_once_more() {
        let all = tempfile::tempdir().unwrap();
        let terminals = Terminals::new(|_| {});
        let about = terminals.open(&ask(None), all.path()).unwrap();
        let tab = terminals.get(&about.id).unwrap();
        let mut over = tab.over();
        until("a prompt", &tab, || !text(&tab).trim().is_empty());
        type_in(&tab, "echo last-words").await;
        type_in(&tab, "exit 3").await;
        let code = tokio::time::timeout(Duration::from_secs(60), over.wait_for(Option::is_some));
        assert_eq!(*code.await.unwrap().unwrap(), Some(Some(3)));
        assert!(terminals.list().is_empty());
        let (again, _) = terminals.get(&about.id).unwrap().attach();
        assert!(String::from_utf8_lossy(&again).contains("last-words"));
    }

    #[test]
    fn an_unknown_shell_is_refused_with_the_ones_there_are() {
        let error = Terminals::new(|_| {})
            .open(&ask(Some("evil.exe")), Path::new("."))
            .unwrap_err();
        assert_eq!(error.code, ErrorCode::BadRequest);
        assert!(error.detail.unwrap().starts_with("There is: "));
    }

    #[test]
    fn what_is_shown_again_is_bounded_and_asks_nothing() {
        let mut screen = Screen::default();
        screen.add(b"\x1b[6nhello");
        assert_eq!(screen.again(), b"\x1b[6nhello");
        assert_eq!(screen.again(), b"hello");
        screen.add(&b"0123456789\n".repeat(KEPT / 8));
        let again = screen.again();
        assert!(again.len() <= KEPT && again.starts_with(b"0123456789\n"));
    }
}
