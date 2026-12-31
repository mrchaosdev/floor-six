use floor_core::problem::Result;
use floor_model::fake::Fake;
use floor_repo::{git, open, root::Root, write::SystemBin};
use floor_server::{
    events,
    guard::Guard,
    http::{App, Page, router},
    leave,
    log::Log,
    safe,
};
use floor_team::practice;
use floor_tools::sandbox;
use std::{
    fs, io,
    path::{Path, PathBuf},
    process::{Command, ExitCode, Stdio},
    sync::Arc,
    thread,
    time::{Duration, Instant},
};
use tokio::{
    net::TcpListener,
    runtime::{Builder, Runtime},
    sync::{oneshot, watch},
    time::timeout,
};

const PORT: u16 = 4777;
/// How many ports after the wanted one are tried.
const MORE: u16 = 50;
/// How long whoever is still busy may take when the server stops.
const PATIENCE: Duration = Duration::from_secs(5);

const HELP: &str = "3AM, the desk of Floor Six for people who write code. It opens in the browser and only answers this computer.

  --port <number>   The port to listen on, 4777 when not given. The next free one is used when it is taken.
  --page <folder>   The folder of a built page, instead of the one in the program or ./dist.
  --no-open         Do not open the browser.
  --practice        Make a new copy of a small shop with mistakes in it, and open it. Agents only work on such copies for now.
  --leave           Take away what 3AM keeps on this computer: jobs, practice copies, the team, rules, logs and remembered
                    keys. With --yes it does so, without it only says what would go.
  --version         Show which one this is.
  --help            Show this.";

struct Wanted {
    port: u16,
    page: Option<PathBuf>,
    open: bool,
    practice: bool,
    leave: bool,
    yes: bool,
    /// Not in the help: a script that answers instead of a model, for trying things out without a key.
    fake: Option<PathBuf>,
}

/// Nothing when only the help was asked for.
fn read_flags(
    mut words: impl Iterator<Item = String>,
) -> std::result::Result<Option<Wanted>, String> {
    let mut wanted = Wanted {
        port: PORT,
        page: None,
        open: true,
        practice: false,
        leave: false,
        yes: false,
        fake: None,
    };
    while let Some(word) = words.next() {
        let mut value = |what: &str| words.next().ok_or(format!("{word} needs {what}."));
        match word.as_str() {
            "--port" => {
                wanted.port = value("a number")?
                    .parse()
                    .map_err(|_| "--port needs a number up to 65535.")?;
            }
            "--page" => wanted.page = Some(value("a folder")?.into()),
            "--no-open" => wanted.open = false,
            "--practice" => wanted.practice = true,
            "--leave" => wanted.leave = true,
            "--yes" => wanted.yes = true,
            "--fake-model" => wanted.fake = Some(value("a file")?.into()),
            "--help" | "-h" => return Ok(None),
            "--version" | "-V" => {
                println!("{}", env!("CARGO_PKG_VERSION"));
                std::process::exit(0);
            }
            _ => return Err(format!("{word} is not known. Try --help.")),
        }
    }
    Ok(Some(wanted))
}

async fn listen(port: u16) -> io::Result<TcpListener> {
    let mut at = port;
    loop {
        // Windows also says "not allowed" for a port that another program keeps for itself.
        match TcpListener::bind(("127.0.0.1", at)).await {
            Err(error)
                if matches!(
                    error.kind(),
                    io::ErrorKind::AddrInUse | io::ErrorKind::PermissionDenied
                ) && at < port.saturating_add(MORE) =>
            {
                at += 1;
            }
            done => return done,
        }
    }
}

/// Without a shell in between, which would read signs in the address as its own.
fn open_browser(address: &str) {
    let mut command = if cfg!(windows) {
        let mut command = Command::new("rundll32.exe");
        command.arg("url.dll,FileProtocolHandler");
        command
    } else if cfg!(target_os = "macos") {
        Command::new("open")
    } else {
        Command::new("xdg-open")
    };
    let done = command
        .arg(address)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    if done.is_err() {
        eprintln!("The browser could not be opened. Open the address above yourself.");
    }
}

/// Counts Ctrl+C, a closed window, and the computer that shuts down. It listens until the program is gone: whoever asks a
/// second time must not end it in the middle of cleaning up.
async fn hear_stops(count: watch::Sender<u32>) -> io::Result<()> {
    #[cfg(windows)]
    {
        use tokio::signal::windows::{ctrl_break, ctrl_c, ctrl_close, ctrl_shutdown};
        let (mut end, mut pause) = (ctrl_c()?, ctrl_break()?);
        let (mut close, mut shutdown) = (ctrl_close()?, ctrl_shutdown()?);
        loop {
            tokio::select! {
                _ = end.recv() => {}
                _ = pause.recv() => {}
                _ = close.recv() => {}
                _ = shutdown.recv() => {}
            }
            count.send_modify(|n| *n += 1);
        }
    }
    #[cfg(unix)]
    {
        use tokio::signal::unix::{SignalKind, signal};
        let mut stop = signal(SignalKind::interrupt())?;
        let mut end = signal(SignalKind::terminate())?;
        let mut hang_up = signal(SignalKind::hangup())?;
        loop {
            tokio::select! {
                _ = stop.recv() => {}
                _ = end.recv() => {}
                _ = hang_up.recv() => {}
            }
            count.send_modify(|n| *n += 1);
        }
    }
}

/// On a thread of its own, which ends with the program. With the rest of the server it would end a moment too soon, and
/// Windows ends a program by force when nobody listens. Says why when it cannot listen.
fn listen_for_stops(count: watch::Sender<u32>) -> oneshot::Receiver<io::Error> {
    let (deaf, is_deaf) = oneshot::channel();
    thread::spawn(move || {
        let ears = Builder::new_current_thread().enable_all().build();
        if let Err(error) = ears.and_then(|ears| ears.block_on(hear_stops(count))) {
            let _ = deaf.send(error);
        }
    });
    is_deaf
}

fn page(wanted: Option<&Path>) -> Option<Page> {
    if wanted.is_none()
        && let Some(page) = Page::inside()
    {
        return Some(page);
    }
    let folder = wanted.unwrap_or(Path::new("dist"));
    let root = Root::new(folder)
        .ok()
        .filter(|root| root.dir().join("index.html").is_file());
    if root.is_none() {
        eprintln!(
            "There is no page in {}, so only the api answers. Build it with npm run build, or name its folder with --page.",
            folder.display()
        );
    }
    root.map(Page::Folder)
}

/// A part of the server that breaks is written down as well, wherever it is.
fn log_panics(log: &Arc<Log>) {
    let (log, usual) = (log.clone(), std::panic::take_hook());
    std::panic::set_hook(Box::new(move |info| {
        log.error("broken", info);
        usual(info);
    }));
}

async fn serve(wanted: Wanted, data: &Path, log: Arc<Log>) -> Result<()> {
    let fake = match &wanted.fake {
        Some(file) => Some(Fake::read(&fs::read_to_string(file)?)?),
        None => None,
    };
    let listener = listen(wanted.port).await?;
    let port = listener.local_addr()?.port();
    let token = events::random()?;
    log.hide(&token);
    let app = App::new(
        Guard::new(port, token.clone()),
        events::random()?,
        page(wanted.page.as_deref()),
        data,
        Box::new(SystemBin),
        log,
        fake,
    );
    let app = Arc::new(app.with_safe(safe::system()));
    app.wake();
    if wanted.practice {
        let folder = practice::make(data)?;
        app.projects.open(&folder.to_string_lossy())?;
        println!("Practice copy: {}", folder.display());
    }
    let cleaner = app.clone();
    tokio::task::spawn_blocking(move || cleaner.clean_up());
    let mut stop = app.stop.subscribe();
    let server = axum::serve(listener, router(app.clone())).with_graceful_shutdown(async move {
        let _ = stop.wait_for(|stop| *stop).await;
    });
    let mut server = tokio::spawn(server.into_future());
    let address = format!("http://127.0.0.1:{port}/?dev=1#token={token}");
    println!("{address}");
    println!("3AM runs as long as this window is open. Close it, or press Ctrl+C, to stop.");
    if wanted.open {
        open_browser(&address);
    }
    let (count, mut stops) = watch::channel(0);
    let mut ears = listen_for_stops(count);
    tokio::select! {
        done = &mut server => return Ok(done.map_err(io::Error::other)??),
        deaf = &mut ears => return Err(deaf.map_err(io::Error::other)?.into()),
        _ = stops.wait_for(|n| *n > 0) => {}
    }
    println!("Stopping.");
    let until = Instant::now() + PATIENCE;
    app.stop.send_replace(true);
    let tidy = async {
        let _ = tokio::task::spawn_blocking(move || {
            if let Some(team) = &app.team {
                team.leave(PATIENCE);
            }
            app.terminals.close_all();
            app.code.close_all();
        })
        .await;
        let _ = timeout(PATIENCE, server).await;
        // A commit may finish, but a hook that waits for something does not stay behind.
        let _ = tokio::task::spawn_blocking(move || git::end_all(until)).await;
    };
    tokio::select! {
        () = tidy => {}
        // Asked again: nobody waits for a commit any more.
        _ = stops.wait_for(|n| *n > 1) => {
            let _ = tokio::task::spawn_blocking(|| git::end_all(Instant::now())).await;
        }
    }
    Ok(())
}

/// Takes away what was put on this computer, apart from the program itself.
fn take_leave(data: &Path, yes: bool) -> Result<Vec<String>> {
    if !leave::is_free(data) {
        return Err(leave::busy());
    }
    if !yes {
        println!(
            "This would go: {}, the keys that 3AM remembers, and what it set up to lock agents in. Jobs and practice copies go to the bin of the computer. Your own projects stay. Run it again with --yes to do it.",
            data.display()
        );
        return Ok(Vec::new());
    }
    let mut left = Vec::new();
    if let Err(error) = sandbox::take_away(&data.join("sandbox")) {
        left.push(format!("What locks the agents in: {error}"));
    }
    left.extend(leave::leave(data, safe::system().as_ref(), &SystemBin));
    Ok(left)
}

fn main() -> ExitCode {
    let wanted = match read_flags(std::env::args().skip(1)) {
        Ok(Some(wanted)) => wanted,
        Ok(None) => {
            println!("{HELP}");
            return ExitCode::SUCCESS;
        }
        Err(why) => {
            eprintln!("{why}");
            return ExitCode::from(2);
        }
    };
    let data = open::data_folder().unwrap_or_else(|| std::env::temp_dir().join("floor-six"));
    if wanted.leave {
        return match take_leave(&data, wanted.yes) {
            Ok(left) if left.is_empty() => ExitCode::SUCCESS,
            Ok(left) => {
                eprintln!("This is still here:\n{}", left.join("\n"));
                ExitCode::FAILURE
            }
            Err(error) => {
                eprintln!("{error}");
                ExitCode::FAILURE
            }
        };
    }
    let log = Arc::new(Log::new(&data));
    log_panics(&log);
    let done = Runtime::new().map_err(Into::into).and_then(|runtime| {
        let done = runtime.block_on(serve(wanted, &data, log.clone()));
        // A commit that is being written may finish; nothing may hold the program forever.
        runtime.shutdown_timeout(PATIENCE);
        done
    });
    match done {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            log.error("stopped", &error);
            eprintln!("Floor Six had to stop: {error}");
            ExitCode::FAILURE
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn flags(words: &[&str]) -> std::result::Result<Option<Wanted>, String> {
        read_flags(words.iter().map(ToString::to_string))
    }

    #[test]
    fn flags_are_read() {
        let wanted = flags(&["--port", "4780", "--page", "a b", "--no-open"])
            .unwrap()
            .unwrap();
        assert_eq!((wanted.port, wanted.open), (4780, false));
        assert_eq!(wanted.page.as_deref(), Some(Path::new("a b")));
        let leaving = flags(&["--leave"]).unwrap().unwrap();
        assert!(leaving.leave && !leaving.yes);
        assert!(flags(&["--help"]).unwrap().is_none());
        for wrong in [&["--port"][..], &["--port", "99999"], &["x"]] {
            assert!(flags(wrong).is_err(), "{wrong:?}");
        }
    }

    #[tokio::test]
    async fn a_taken_port_gives_the_next_one() {
        let first = listen(47_000).await.unwrap().local_addr().unwrap().port();
        let taken = TcpListener::bind(("127.0.0.1", first)).await.unwrap();
        let next = listen(first).await.unwrap().local_addr().unwrap().port();
        assert!(next > first);
        drop(taken);
    }
}
