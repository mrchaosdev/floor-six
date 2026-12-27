#![allow(clippy::unwrap_used)]
//! The real program at a real terminal: Ctrl+C ends it and everything that was started in it.

use portable_pty::{Child, CommandBuilder, MasterPty, PtySize, native_pty_system};
use std::{
    fs,
    io::{Read, Write},
    net::TcpStream,
    path::Path,
    process::Command,
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};

fn until<T>(what: &str, mut look: impl FnMut() -> Option<T>) -> T {
    let start = Instant::now();
    loop {
        if let Some(found) = look() {
            return found;
        }
        assert!(
            start.elapsed() < Duration::from_secs(60),
            "waited for {what}"
        );
        thread::sleep(Duration::from_millis(50));
    }
}

/// One call, the plain way, because the program has no client in it.
fn call(port: u16, token: &str, path: &str, body: &str) -> String {
    let mut line = TcpStream::connect(("127.0.0.1", port)).unwrap();
    line.set_read_timeout(Some(Duration::from_secs(30)))
        .unwrap();
    let length = body.len();
    write!(
        line,
        "POST /api/dev/{path} HTTP/1.1\r\nhost: 127.0.0.1:{port}\r\nx-floor-six-token: {token}\r\ncontent-length: {length}\r\nconnection: close\r\n\r\n{body}"
    )
    .unwrap();
    let mut answer = String::new();
    line.read_to_string(&mut answer).unwrap();
    assert!(answer.starts_with("HTTP/1.1 200"), "{answer}");
    answer.split_once("\r\n\r\n").unwrap().1.to_owned()
}

/// The numbers of the programs that `parent` started.
fn children(parent: u32) -> Vec<String> {
    let out = if cfg!(windows) {
        let ask = format!(
            "Get-CimInstance Win32_Process -Filter 'ParentProcessId={parent}' | ForEach-Object {{ $_.ProcessId }}"
        );
        Command::new("powershell")
            .args(["-NoProfile", "-Command", &ask])
            .output()
    } else {
        Command::new("ps").args(["-A", "-o", "ppid=,pid="]).output()
    };
    let out = String::from_utf8_lossy(&out.unwrap().stdout).into_owned();
    out.lines()
        .filter_map(|line| {
            let words: Vec<&str> = line.split_whitespace().collect();
            match words[..] {
                [pid] => Some(pid.to_owned()),
                [above, pid] if above == parent.to_string() => Some(pid.to_owned()),
                _ => None,
            }
        })
        .collect()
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
    if cfg!(windows) {
        out.contains(&format!("\"{pid}\""))
    } else {
        !out.trim().is_empty() && !out.trim().starts_with('Z')
    }
}

/// The program at a terminal of its own.
struct Desk {
    server: Box<dyn Child + Send + Sync>,
    keys: Box<dyn Write + Send>,
    port: u16,
    token: String,
    _screen: Box<dyn MasterPty + Send>,
}

fn start(home: &Path) -> Desk {
    let pair = native_pty_system()
        .openpty(PtySize {
            cols: 300,
            ..PtySize::default()
        })
        .unwrap();
    let mut command = CommandBuilder::new(env!("CARGO_BIN_EXE_floor-server"));
    command.args(["--port", "47100", "--no-open"]);
    command.cwd(home);
    command.env("FLOOR_SIX_DATA", home.join("data"));
    let server = pair.slave.spawn_command(command).unwrap();
    drop(pair.slave);
    let mut reader = pair.master.try_clone_reader().unwrap();
    let mut keys = pair.master.take_writer().unwrap();
    if cfg!(windows) {
        // The console asks where the cursor is before it shows anything.
        keys.write_all(b"\x1b[1;1R").unwrap();
    }
    let seen = Arc::new(Mutex::new(String::new()));
    let print = seen.clone();
    thread::spawn(move || {
        let mut piece = [0; 4096];
        while let Ok(count @ 1..) = reader.read(&mut piece) {
            print
                .lock()
                .unwrap()
                .push_str(&String::from_utf8_lossy(&piece[..count]));
        }
    });
    let (port, token) = until("the address", || {
        let seen = seen.lock().unwrap();
        let (_, rest) = seen.split_once("http://127.0.0.1:")?;
        let (port, rest) = rest.split_once("/?dev=1#token=")?;
        Some((port.parse::<u16>().ok()?, rest.get(..64)?.to_owned()))
    });
    let path = home.to_str().unwrap().replace('\\', "/");
    call(port, &token, "projects", &format!(r#"{{"path":"{path}"}}"#));
    Desk {
        server,
        keys,
        port,
        token,
        _screen: pair.master,
    }
}

/// Presses Ctrl+C and waits for the end.
fn press(desk: &mut Desk) {
    let start = Instant::now();
    desk.keys.write_all(b"\x03").unwrap();
    let status = until("the end", || {
        // Whoever starts the tests in the background may have switched Ctrl+C off for everything below. Ctrl+Break always comes through.
        if cfg!(windows) && start.elapsed() > Duration::from_secs(3) {
            desk.keys.write_all(b"\x1b[3;70;3;1;8;1_").unwrap();
        }
        desk.server.try_wait().unwrap()
    });
    assert!(status.success(), "{status:?}");
}

#[test]
fn ctrl_c_ends_a_hook_that_waits() {
    let all = tempfile::tempdir().unwrap();
    let dir = all.path();
    let git = |args: &[&str]| {
        let done = Command::new("git").args(args).current_dir(dir).output();
        assert!(done.unwrap().status.success(), "{args:?}");
    };
    git(&["init", "-q"]);
    for (name, value) in [
        ("user.name", "Test"),
        ("user.email", "test@localhost"),
        ("commit.gpgsign", "false"),
    ] {
        git(&["config", name, value]);
    }
    fs::write(dir.join("a.txt"), "one").unwrap();
    git(&["add", "a.txt"]);
    let hook = dir.join(".git/hooks/pre-commit");
    fs::create_dir_all(hook.parent().unwrap()).unwrap();
    fs::write(
        &hook,
        "#!/bin/sh\nwhile :; do echo x >> beats; sleep 0.1; done\n",
    )
    .unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&hook, fs::Permissions::from_mode(0o755)).unwrap();
    }
    let count = || fs::read(dir.join("beats")).map_or(0, |all| all.len());
    let mut desk = start(dir);
    let mut line = TcpStream::connect(("127.0.0.1", desk.port)).unwrap();
    let body = r#"{"message":"One"}"#;
    write!(
        line,
        "POST /api/dev/projects/p1/git/commit HTTP/1.1\r\nhost: 127.0.0.1:{}\r\nx-floor-six-token: {}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
        desk.port,
        desk.token,
        body.len()
    )
    .unwrap();
    until("the hook", || (count() > 4).then_some(()));
    press(&mut desk);
    let last = count();
    thread::sleep(Duration::from_secs(1));
    assert_eq!(count(), last, "the hook still runs");
    assert!(!dir.join(".git/index.lock").exists());
}

#[test]
fn ctrl_c_leaves_nothing_behind() {
    let all = tempfile::tempdir().unwrap();
    let mut desk = start(all.path());
    let (port, token) = (desk.port, desk.token.clone());
    let open = r#"{"project":"p1","shell":null,"cols":80,"rows":24}"#;
    call(port, &token, "terminals", open);
    let started = children(desk.server.process_id().unwrap());
    assert!(!started.is_empty());
    // A page that listens must not hold it up.
    let mut line = TcpStream::connect(("127.0.0.1", port)).unwrap();
    write!(line, "GET /api/dev/events HTTP/1.1\r\nhost: 127.0.0.1:{port}\r\nx-floor-six-token: {token}\r\n\r\n").unwrap();
    line.read_exact(&mut [0; 100]).unwrap();

    let start = Instant::now();
    press(&mut desk);
    assert!(
        start.elapsed() < Duration::from_secs(10),
        "{:?}",
        start.elapsed()
    );
    for pid in started {
        until("the shell to go", || (!alive(&pid)).then_some(()));
    }
}
