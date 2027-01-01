//! An agent looks at the page it made. 3AM hands the files of its copy to a browser that is on this computer already,
//! started for this one look, without a window and with an empty profile. There is nothing else that this browser can
//! reach: see [`serve`]. It is thrown away afterwards, together with everything it remembered.

mod line;
mod serve;

use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use floor_repo::root::Root;
use line::Line;
use serde_json::{Value, json};
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{
        OnceLock,
        atomic::{AtomicU32, Ordering},
    },
    thread,
    time::{Duration, Instant, SystemTime},
};

const FIND: &str = include_str!("browser/find.js");
const LOOK: &str = include_str!("browser/look.js");
/// One look, with everything that is done on the page.
const PATIENCE: Duration = Duration::from_secs(60);
const START: Duration = Duration::from_secs(20);
const MOST_STEPS: usize = 20;
/// Letters of the page that go back to the agent.
const LONGEST: usize = 6000;

/// Something to do on the page before the picture is taken.
#[derive(Debug, Clone, PartialEq)]
pub enum Act {
    Click(String),
    Type { text: String, into: String },
}

pub struct Wanted<'a> {
    /// The folder that holds the whole page, from the top of the project.
    pub folder: &'a str,
    /// The address in it, such as `/` or `/about`.
    pub page: &'a str,
    pub acts: &'a [Act],
    pub phone: bool,
}

pub struct Seen {
    /// Of the page itself.
    pub title: String,
    /// What it says, and what went wrong, for the agent.
    pub text: String,
    /// WebP.
    pub picture: Vec<u8>,
    /// How many things went wrong.
    pub troubles: u32,
}

fn no(text: impl Into<String>) -> ApiError {
    ApiError::new(ErrorCode::BadRequest, text)
}

fn candidates() -> Vec<PathBuf> {
    let under =
        |name: &str, rest: &str| std::env::var_os(name).map(|at| PathBuf::from(at).join(rest));
    if cfg!(windows) {
        let chrome = r"Google\Chrome\Application\chrome.exe";
        let edge = r"Microsoft\Edge\Application\msedge.exe";
        return [
            under("ProgramFiles", chrome),
            under("ProgramFiles(x86)", chrome),
            under("LOCALAPPDATA", chrome),
            under("ProgramFiles(x86)", edge),
            under("ProgramFiles", edge),
        ]
        .into_iter()
        .flatten()
        .collect();
    }
    if cfg!(target_os = "macos") {
        return ["Google Chrome", "Chromium", "Microsoft Edge"]
            .map(|name| PathBuf::from(format!("/Applications/{name}.app/Contents/MacOS/{name}")))
            .into();
    }
    let path = std::env::var_os("PATH").unwrap_or_default();
    let folders: Vec<_> = std::env::split_paths(&path).collect();
    [
        "google-chrome",
        "google-chrome-stable",
        "chromium",
        "chromium-browser",
        "microsoft-edge",
    ]
    .iter()
    .flat_map(|name| folders.iter().map(move |folder| folder.join(name)))
    .collect()
}

/// A browser on this computer that can be looked through: Chrome, Chromium or Edge.
pub fn there() -> Option<&'static Path> {
    static THERE: OnceLock<Option<PathBuf>> = OnceLock::new();
    THERE
        .get_or_init(|| candidates().into_iter().find(|path| path.is_file()))
        .as_deref()
}

/// The running browser and its empty profile. Both go when this does.
struct Running {
    child: Child,
    profile: PathBuf,
}

impl Drop for Running {
    fn drop(&mut self) {
        // Usually it has been asked to go already.
        let asked = Instant::now();
        while asked.elapsed() < Duration::from_secs(3) {
            if !matches!(self.child.try_wait(), Ok(None)) {
                break;
            }
            thread::sleep(Duration::from_millis(50));
        }
        drop(self.child.kill());
        drop(self.child.wait());
        // Its helpers let go of the files a moment later. What still stays is taken away before the next look.
        for _ in 0..20 {
            if fs::remove_dir_all(&self.profile).is_ok() || !self.profile.exists() {
                break;
            }
            thread::sleep(Duration::from_millis(100));
        }
    }
}

/// Takes away what a look left behind when the program ended in the middle of it.
fn sweep(home: &Path) {
    for entry in fs::read_dir(home).into_iter().flatten().flatten() {
        let age = entry
            .metadata()
            .and_then(|about| about.modified())
            .ok()
            .and_then(|at| SystemTime::now().duration_since(at).ok());
        if age.is_some_and(|age| age > PATIENCE * 5) {
            drop(fs::remove_dir_all(entry.path()));
        }
    }
}

fn start(
    browser: &Path,
    home: &Path,
    proxy: &str,
    stop: &dyn Fn() -> bool,
) -> Result<(Running, String)> {
    static COUNT: AtomicU32 = AtomicU32::new(0);
    sweep(home);
    let n = COUNT.fetch_add(1, Ordering::Relaxed);
    let profile = home.join(format!("{}-{n}", std::process::id()));
    drop(fs::remove_dir_all(&profile));
    fs::create_dir_all(&profile)?;
    let child = Command::new(browser)
        .args([
            "--headless=new",
            "--remote-debugging-port=0",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-extensions",
            "--disable-sync",
            "--disable-background-networking",
            "--disable-component-update",
            "--disable-default-apps",
            "--disable-quic",
            "--disable-breakpad",
            "--disable-gpu",
            "--mute-audio",
            "--hide-scrollbars",
            "--password-store=basic",
            "--use-mock-keychain",
            "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
            // Also what is on this computer goes through the proxy, and the proxy knows only the page.
            "--proxy-bypass-list=<-loopback>",
        ])
        .arg(format!("--proxy-server=http://{proxy}"))
        .arg(format!("--user-data-dir={}", profile.display()))
        .arg("about:blank")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    let child = match child {
        Ok(child) => child,
        Err(error) => {
            drop(fs::remove_dir_all(&profile));
            return Err(error.into());
        }
    };
    let mut running = Running { child, profile };
    let port = running.profile.join("DevToolsActivePort");
    let begin = Instant::now();
    loop {
        // Two lines: the port, and the way to the browser itself.
        if let Ok(text) = fs::read_to_string(&port)
            && let Some((port, way)) = text.split_once('\n')
            && let Ok(port) = port.trim().parse::<u16>()
            && way.starts_with('/')
        {
            return Ok((running, format!("ws://127.0.0.1:{port}{}", way.trim())));
        }
        let gone = !matches!(running.child.try_wait(), Ok(None));
        if gone || stop() || begin.elapsed() > START {
            return Err(ApiError::new(
                ErrorCode::Internal,
                "The browser did not start, so the page could not be looked at.",
            ));
        }
        thread::sleep(Duration::from_millis(30));
    }
}

fn act(line: &mut Line, act: &Act) -> Result<()> {
    let (wanted, types) = match act {
        Act::Click(what) => (what, false),
        Act::Type { into, .. } => (into, true),
    };
    let found = line.run(&format!("({FIND})({}, {types})", json!(wanted)))?;
    if found["found"] != true {
        let there: Vec<_> = found["there"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(|name| name.chars().take(60).collect::<String>())
            .collect();
        return Err(no(format!(
            "There is no “{wanted}” on the page. What can be used there: {}",
            if there.is_empty() {
                "nothing".into()
            } else {
                there.join(", ")
            }
        )));
    }
    match act {
        Act::Click(_) => {
            for kind in ["mouseMoved", "mousePressed", "mouseReleased"] {
                let button = if kind == "mouseMoved" { "none" } else { "left" };
                line.ask(
                    "Input.dispatchMouseEvent",
                    json!({"type": kind, "x": found["x"], "y": found["y"], "button": button, "clickCount": 1}),
                )?;
            }
        }
        Act::Type { text, .. } => {
            line.ask("Input.insertText", json!({"text": text}))?;
        }
    }
    line.settle()
}

/// Opens the page, does what is wanted on it, and says what is there. `home` is a folder for the empty profiles.
pub fn look(
    browser: &Path,
    home: &Path,
    root: &Root,
    wanted: &Wanted,
    stop: &dyn Fn() -> bool,
) -> Result<Seen> {
    if wanted.acts.len() > MOST_STEPS {
        return Err(no(format!(
            "At most {MOST_STEPS} things can be done in one look."
        )));
    }
    let folder = root.real(wanted.folder)?;
    if !folder.is_dir() {
        return Err(no("`folder` is not a folder."));
    }
    if !folder.join("index.html").is_file() && !wanted.page.contains(".htm") {
        return Err(no(
            "There is no index.html in that folder. Name the folder that holds the finished page, after the command that builds it, or the page itself.",
        ));
    }
    let serving = serve::serve(root, wanted.folder)?;
    let (running, address) = start(browser, home, &serving.at.to_string(), stop)?;
    let mut line = Line::open(&address, Instant::now() + PATIENCE, stop)?;
    let (width, height) = if wanted.phone {
        (390, 844)
    } else {
        (1280, 800)
    };
    line.ask(
        "Emulation.setDeviceMetricsOverride",
        json!({"width": width, "height": height, "deviceScaleFactor": 1, "mobile": wanted.phone}),
    )?;
    let page = wanted.page.trim_start_matches('/');
    line.go(&format!("http://localhost/{page}"))?;
    for one in wanted.acts {
        act(&mut line, one)?;
    }
    let about = line.run(&format!("({LOOK})()"))?;
    let picture = line.picture()?;
    line.close();
    let troubles = std::mem::take(&mut line.troubles);
    drop((line, running, serving));

    let word = |name: &str| about[name].as_str().unwrap_or_default();
    let mut all = troubles;
    if let Some(over) = about["over"].as_u64().filter(|over| *over > 0) {
        all.push(format!(
            "The page is {over} pixels wider than the window, so it scrolls sideways."
        ));
    }
    for one in about["broken"].as_array().into_iter().flatten() {
        all.push(format!(
            "This picture does not show: {}",
            one.as_str().unwrap_or_default()
        ));
    }
    let mut text = format!(
        "The page at {} in a window of {width} x {height}. Its title: {}\nIt is {} pixels high. The person gets a picture of it, you get its words.\n",
        word("path"),
        word("title"),
        about["tall"]
    );
    if all.is_empty() {
        text.push_str("Nothing went wrong in it.\n");
    } else {
        text.push_str(&format!("What went wrong:\n- {}\n", all.join("\n- ")));
    }
    let words: String = word("text").chars().take(LONGEST).collect();
    text.push_str(&format!("\nIts words:\n{words}"));
    if words.len() < word("text").len() {
        text.push_str("\n[There is more.]");
    }
    Ok(Seen {
        title: word("title").chars().take(200).collect(),
        text,
        picture,
        troubles: all.len() as u32,
    })
}

#[cfg(test)]
mod tests;
