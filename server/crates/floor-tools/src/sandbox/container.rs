//! Windows: an AppContainer. A program in it reads and writes only what was opened for this one container, and what is
//! open for every container, such as Windows itself and most of `Program Files`. It reaches neither the network nor
//! other programs on this computer. That needs no rights of an administrator.
//!
//! Three things do not work in there by themselves:
//! - The shell of Git for Windows does not start. BusyBox is there instead, see `box/NOTICE.md`.
//! - Node waits forever when it starts a program and wants to hear it. It gives its pipes a name that a container may
//!   not use, so the container has a copy of node with another name in it. [`rename_pipes`]
//! - Node looks at every folder from the drive down, which are not open. `lstat.js` helps it.

use super::{
    super::{Settings, Way, home},
    build_once,
    low::{git_folders, icacls, plain_name, stamp, tidy},
    msvc::Msvc,
    put_away,
};
use crate::run::environment;
use rappct::{
    AppContainerProfile, AppContainerSid, KnownCapability, SecurityCapabilities,
    SecurityCapabilitiesBuilder, derive_sid_from_name,
    launch::{JobGuard, JobLimits, LaunchOptions, StdioConfig, launch_in_container_with_io},
};
use std::{
    collections::HashMap,
    ffi::OsString,
    fs::{self, File},
    hash::{DefaultHasher, Hash, Hasher},
    io::{self, Write},
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock, PoisonError},
    thread::{self, JoinHandle},
    time::SystemTime,
};

pub(super) const HOW: &str = "Windows runs the commands of agents in a container (AppContainer). They can only write in their own folder and their own temporary folder. Your home folder cannot be read, apart from the tools in it. The network and other programs on this computer are out of reach until you say yes to a command that needs the network.";

/// Windows gives a container its number by this name. Whatever was opened for it stays open as long as the name.
const NAME: &str = "floor-six.agents";
const BUSYBOX: &[u8] = include_bytes!("../../box/busybox.exe");
const LSTAT: &str = include_str!("lstat.js");
/// Every one is BusyBox, which looks at the name it was started with. Not `link`: Rust looks for the one of Microsoft.
const TOOLS: &str = "sh bash ash awk base64 basename bunzip2 bzcat bzip2 cat chmod cksum clear cmp comm cp cut date dd \
    df diff dirname dos2unix du echo ed env expand expr factor false find fold getopt grep egrep fgrep gunzip gzip head \
    hexdump id install join less ln ls md5sum mkdir mktemp mv nl nproc od paste patch pgrep pidof printenv printf \
    ps pwd readlink realpath rev rm rmdir sed seq sha1sum sha256sum sha512sum shuf sleep sort split stat strings sum \
    sync tac tail tar tee test time timeout touch tr true truncate tsort uname unexpand uniq unix2dos unlink unxz unzip \
    uudecode uuencode wc which whoami xargs xxd xzcat yes zcat";
/// What of the folder of node goes along. Tools that somebody installed beside it do not.
const WITH_NODE: &[&str] = &[
    "npm",
    "npm.cmd",
    "npx",
    "npx.cmd",
    "corepack",
    "corepack.cmd",
    "node_modules/npm",
    "node_modules/corepack",
];
/// Can be so large that to open them takes minutes, so that is only done for a project that needs them.
const LARGE: &[&str] = &[".cargo\\registry", ".cargo\\git", ".rustup", "go"];

pub(crate) struct System {
    sid: AppContainerSid,
    shell: PathBuf,
    node: Option<PathBuf>,
    /// The folders of jobs that are open, with when they were made.
    opened: Mutex<HashMap<PathBuf, SystemTime>>,
    tools: OnceLock<Vec<PathBuf>>,
    large: OnceLock<Vec<PathBuf>>,
    msvc: OnceLock<Option<Msvc>>,
}

fn failed(error: impl std::fmt::Display) -> String {
    format!("The container could not be set up: {error}")
}

impl System {
    pub(super) fn prepare(home: &Path) -> Result<Self, String> {
        if home.to_string_lossy().contains([';', '"']) || home.starts_with("\\\\") {
            return Err(format!("{} cannot be used for this.", home.display()));
        }
        register().map_err(failed)?;
        let sid = derive_sid_from_name(NAME).map_err(failed)?;
        let who = sid.as_string();
        let shell = home.join(format!("shell-{:x}-{:x}", BUSYBOX.len(), TOOLS.len()));
        let made = build_once(home, &shell, |new| {
            fs::create_dir_all(new)?;
            let first = new.join("busybox.exe");
            fs::write(&first, BUSYBOX)?;
            for tool in TOOLS.split_whitespace() {
                let to = new.join(format!("{tool}.exe"));
                fs::hard_link(&first, &to).or_else(|_| fs::copy(&first, &to).map(drop))?;
            }
            open(who, new, "RX")
        });
        if made.map_err(failed)? {
            tidy(home, "shell-", &shell);
        }
        if !has_null(&sid, &shell).map_err(failed)? {
            return Err(super::super::NO_NULL.into());
        }
        let node = match node_folder() {
            Some(from) => Some(copy_node(home, &from, who).map_err(failed)?),
            None => None,
        };
        Ok(Self {
            sid,
            shell,
            node,
            opened: Mutex::default(),
            tools: OnceLock::new(),
            large: OnceLock::new(),
            msvc: OnceLock::new(),
        })
    }

    pub(super) fn forget(&self, home: &Path) -> bool {
        let node = self.node.as_ref().is_none_or(|node| put_away(home, node));
        put_away(home, &self.shell) && node
    }

    /// Opens a folder of a job and all that is in it. Once: what is made in it later is open by itself.
    fn open_once(&self, folder: &Path, to: &str, rights: &str) -> io::Result<()> {
        let made = fs::metadata(folder)?.created()?;
        let mut opened = self.opened.lock().unwrap_or_else(PoisonError::into_inner);
        if opened.get(folder) != Some(&made) {
            open(to, folder, rights)?;
            opened.insert(folder.into(), made);
        }
        Ok(())
    }

    /// The tools of the person that are in their home folder, or that no container may read. The first time takes a
    /// moment. A tool that cannot be opened is missing in the container, and the command says so.
    fn tools(&self, folder: &Path) -> Vec<PathBuf> {
        let find = |large: bool| {
            let mut found = home::look(&self.shell).map_or_else(Vec::new, |home| {
                let is_large = |one: &PathBuf| {
                    let rest = one.strip_prefix(&home.hidden);
                    rest.is_ok_and(|rest| LARGE.iter().any(|name| rest == Path::new(name)))
                };
                let all = home.open.into_iter();
                all.filter(|one| is_large(one) == large).collect()
            });
            if !large {
                found.extend(elsewhere());
            }
            // Never what lies around the container: the copies of all the jobs are there.
            let shell = plain_name(&self.shell);
            found.retain(|one| !shell.starts_with(&(plain_name(one) + "\\")));
            found.sort();
            found.dedup();
            let noted = notes();
            found.retain(|one| open_tool(self.sid.as_string(), one, noted.as_deref()));
            found
        };
        let mut all = self.tools.get_or_init(|| find(false)).clone();
        if needs_large(folder) {
            all.extend(self.large.get_or_init(|| find(true)).iter().cloned());
        }
        all
    }

    /// Ours first. Another node would wait forever, and the shell of Git does not start.
    fn path(&self, more: &[PathBuf]) -> io::Result<OsString> {
        let theirs = git_folders();
        let usual = std::env::var_os("PATH").unwrap_or_default();
        let rest = std::env::split_paths(&usual)
            .filter(|one| !theirs.contains(&plain_name(one)) && !one.join("node.exe").is_file());
        let ours = std::iter::once(self.shell.clone()).chain(self.node.clone());
        std::env::join_paths(ours.chain(rest).chain(more.iter().cloned())).map_err(io::Error::other)
    }

    pub(super) fn command(
        &self,
        line: &str,
        folder: &Path,
        temporary: &Path,
        network: bool,
    ) -> io::Result<(Way, Settings)> {
        if folder.starts_with("\\\\") {
            return Err(io::Error::other("A network folder cannot be locked."));
        }
        let mut open: Vec<PathBuf> = vec![folder.into(), temporary.into(), self.shell.clone()];
        // All agents are in the same container, and each of them has a badge for the own folder. Without it they could
        // read and change what the others do.
        let mut security = badge(&self.sid, folder);
        let built = security.clone().build().map_err(io::Error::other)?;
        let own = &built
            .caps
            .first()
            .ok_or_else(|| io::Error::other("no badge"))?;
        let (own, everybody) = (own.sid_sddl.as_str(), self.sid.as_string());
        self.open_once(folder, own, "M")?;
        self.open_once(temporary, own, "M")?;
        for one in home::around(folder) {
            let to = if folder.starts_with(&one) {
                own
            } else {
                everybody
            };
            self.open_once(&one, to, "RX")?;
            open.push(one);
        }
        // Beside every copy that an agent gets lies a file that ends the search of node.
        let last = folder.parent().map(|up| up.join("package.json"));
        if let Some(last) = last.filter(|last| fs::read(last).is_ok_and(|text| text == LAST)) {
            self.open_once(&last, everybody, "RX")?;
        }
        open.extend(self.node.clone());
        open.extend(self.tools(folder));
        let settings_of_apps = temporary.join("appdata");
        // Windows moves LOCALAPPDATA and TEMP of a container to here, but does not make the folders.
        fs::create_dir_all(settings_of_apps.join(format!("Packages/{NAME}/AC/Temp")))?;
        let open: Vec<_> = open.iter().map(|one| one.to_string_lossy()).collect();
        let msvc = needs_large(folder);
        let msvc = msvc.then(|| self.msvc.get_or_init(Msvc::find).as_ref());
        let msvc = msvc.flatten();
        let mut settings = vec![
            ("FLOOR_LINE", line.into()),
            ("PATH", self.path(msvc.map_or(&[], |msvc| &msvc.bin))?),
            ("FLOOR_OPEN", open.join(";").into()),
            ("NODE_OPTIONS", node_options().into()),
            ("SHELL", self.shell.join("sh.exe").into()),
            ("GIT_CONFIG_GLOBAL", "/dev/null".into()),
            ("npm_config_userconfig", temporary.join("npmrc").into()),
            ("APPDATA", settings_of_apps.clone().into()),
            ("LOCALAPPDATA", settings_of_apps.into()),
        ];
        settings.extend(msvc.into_iter().flat_map(|msvc| msvc.settings.clone()));
        if network {
            security = security.with_known(&[
                KnownCapability::InternetClient,
                KnownCapability::PrivateNetworkClientServer,
            ]);
        }
        let start = Start {
            security: security.build().map_err(io::Error::other)?,
            shell: self.shell.join("sh.exe"),
        };
        Ok((Way::Container(start), settings))
    }
}

/// A container with only one right, which nothing in Windows asks for. It has a name that belongs to this folder, so a
/// file can be opened for whoever has it.
fn badge(sid: &AppContainerSid, folder: &Path) -> SecurityCapabilitiesBuilder {
    let mut hasher = DefaultHasher::new();
    plain_name(folder).hash(&mut hasher);
    let name = format!("floorSix{:016x}", hasher.finish());
    SecurityCapabilitiesBuilder::new(sid).with_named(&[&name])
}

/// Git, node and most scripts throw things away into this device. Only newer versions of Windows 11 let a container do
/// that.
fn has_null(sid: &AppContainerSid, shell: &Path) -> io::Result<bool> {
    let start = Start {
        security: badge(sid, shell).build().map_err(io::Error::other)?,
        shell: shell.join("sh.exe"),
    };
    // Without the usual ones, such as LOCALAPPDATA, Windows starts nothing in a container.
    let mut settings = environment(std::env::vars_os());
    settings.push(("FLOOR_LINE".into(), "true > /dev/null || exit 7".into()));
    let (running, out, errors) = start.start(shell, settings)?;
    for print in [out, errors].into_iter().flatten() {
        let _ = io::copy(&mut &print, &mut io::sink());
    }
    match running.code.join() {
        Ok(Some(0)) => Ok(true),
        Ok(Some(7)) => Ok(false),
        other => Err(io::Error::other(format!("the shell ended with {other:?}"))),
    }
}

/// Lets the container into a folder, with everything in it, or into a file.
fn open(sid: &str, path: &Path, rights: &str) -> io::Result<()> {
    let below = if path.is_dir() { "(OI)(CI)" } else { "" };
    icacls(path, &["/grant", &format!("*{sid}:{below}({rights})")])
}

/// Which tools are open. The folder goes when somebody removes the container, and what was opened for it means nothing
/// any more then.
fn notes() -> Option<PathBuf> {
    let store = store()?;
    store.is_dir().then(|| store.join("opened.txt"))
}

/// The folder that Windows makes for the container.
fn store() -> Option<PathBuf> {
    let all = std::env::var_os("LOCALAPPDATA")?;
    Some(Path::new(&all).join("Packages").join(NAME))
}

/// Windows has to know the container before anything runs in it. When two ask for the same new one at once, Windows
/// may take it away from both. So it is asked for by one after the other, also between two servers, and only when it is
/// not there.
fn register() -> io::Result<()> {
    let lock = File::create(std::env::temp_dir().join(format!("{NAME}.lock")))?;
    lock.lock()?;
    if store().is_some_and(|store| store.join("AC").is_dir()) {
        return Ok(());
    }
    AppContainerProfile::ensure(
        NAME,
        "Floor Six agents",
        Some("Where the commands of the agents of Floor Six run."),
    )
    .map(drop)
    .map_err(io::Error::other)
}

/// Takes back what was opened of the tools. The weaker lock cannot start a program that is open for a container.
pub(super) fn close_tools() {
    let Some(noted) = notes() else { return };
    let Ok(text) = fs::read_to_string(&noted) else {
        return;
    };
    let Ok(sid) = derive_sid_from_name(NAME) else {
        return;
    };
    let who = format!("*{}", sid.as_string());
    for tool in text.lines() {
        let _ = icacls(Path::new(tool), &["/remove", &who]);
    }
    let _ = fs::remove_file(noted);
}

/// Closes what was opened, and Windows forgets the container with its folder.
pub(super) fn take_away() -> io::Result<()> {
    if !store().is_some_and(|store| store.is_dir()) {
        return Ok(());
    }
    close_tools();
    AppContainerProfile::ensure(NAME, "Floor Six agents", None)
        .and_then(AppContainerProfile::delete)
        .map_err(io::Error::other)?;
    let _ = fs::remove_file(std::env::temp_dir().join(format!("{NAME}.lock")));
    Ok(())
}

/// Opens a tool for reading and takes a note, because to do it again takes as long as the first time.
fn open_tool(sid: &str, path: &Path, noted: Option<&Path>) -> bool {
    static NOTES: Mutex<()> = Mutex::new(());
    let _one_at_a_time = NOTES.lock().unwrap_or_else(PoisonError::into_inner);
    let note = path.to_string_lossy();
    let before = noted.and_then(|file| fs::read_to_string(file).ok());
    if before.is_some_and(|text| text.lines().any(|line| line == note)) {
        return true;
    }
    if open(sid, path, "RX").is_err() {
        return false;
    }
    if let Some(file) = noted {
        let file = fs::OpenOptions::new().create(true).append(true).open(file);
        let _ = file.and_then(|mut file| writeln!(file, "{note}"));
    }
    true
}

/// Folders with programs that are neither in the home folder nor where every container may read. Only the folder itself:
/// nobody knows what lies around it.
fn elsewhere() -> Vec<PathBuf> {
    let known = [
        "SystemRoot",
        "ProgramFiles",
        "ProgramFiles(x86)",
        "ProgramW6432",
        "ProgramData",
        "USERPROFILE",
    ];
    let known: Vec<_> = known
        .iter()
        .filter_map(std::env::var_os)
        .map(|folder| plain_name(Path::new(&folder)) + "\\")
        .collect();
    let all = std::env::var_os("PATH").unwrap_or_default();
    std::env::split_paths(&all)
        .filter(|one| {
            let name = plain_name(one) + "\\";
            one.is_absolute()
                // The container has a copy of node.
                && !one.join("node.exe").is_file()
                && one.parent().is_some()
                && !known.iter().any(|known| name.starts_with(known.as_str()))
                && one.is_dir()
                // Where cargo builds, which it puts there itself. Such folders are marked as something to throw away.
                && !one.ancestors().any(|up| {
                    [".fingerprint", "CACHEDIR.TAG"].iter().any(|name| up.join(name).exists())
                })
        })
        .collect()
}

/// Whether there is something of Rust or Go in the folder or right below it.
fn needs_large(folder: &Path) -> bool {
    let has = |folder: &Path| {
        ["Cargo.toml", "go.mod"]
            .iter()
            .any(|name| folder.join(name).is_file())
    };
    has(folder)
        || fs::read_dir(folder)
            .into_iter()
            .flatten()
            .flatten()
            .any(|entry| has(&entry.path()))
}

/// Where the node is that the person uses.
fn node_folder() -> Option<PathBuf> {
    let all = std::env::var_os("PATH")?;
    let found = std::env::split_paths(&all).find(|one| one.join("node.exe").is_file())?;
    home::real(&found).ok()
}

fn copy_node(home: &Path, from: &Path, sid: &str) -> io::Result<PathBuf> {
    let npm = stamp(&from.join("node_modules/npm/package.json")).unwrap_or_default();
    let all = home.join(format!("node-{:x}-{npm:x}", stamp(&from.join("node.exe"))?));
    let made = build_once(home, &all, |new| {
        fs::create_dir_all(new)?;
        let mut program = fs::read(from.join("node.exe"))?;
        rename_pipes(&mut program)?;
        fs::write(new.join("node.exe"), program)?;
        for name in WITH_NODE {
            let (from, to) = (from.join(name), new.join(name));
            if from.is_dir() {
                copy_all(&from, &to)?;
            } else if from.is_file() {
                fs::copy(from, to)?;
            }
        }
        open(sid, new, "RX")
    })?;
    if made {
        tidy(home, "node-", &all);
    }
    Ok(all)
}

fn copy_all(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let (entry, kind) = entry.and_then(|entry| entry.file_type().map(|kind| (entry, kind)))?;
        let to = to.join(entry.file_name());
        if kind.is_dir() {
            copy_all(&entry.path(), &to)?;
        } else if kind.is_file() {
            fs::copy(entry.path(), to)?;
        }
    }
    Ok(())
}

/// How node names the pipes to the programs it starts: a number and the number of its process. In a container only names
/// that begin with `LOCAL\` are allowed. Told no, node takes the next number and tries again, forever.
const PIPE: &[u8] = b"\\\\?\\pipe\\uv\\%llu-%lu\0";
/// As long as the other one. The number alone is enough: when it is taken, node tries the next.
const LOCAL_PIPE: &[u8] = b"\\\\?\\pipe\\LOCAL\\%llu\0\0";

fn rename_pipes(program: &mut [u8]) -> io::Result<()> {
    let found: Vec<_> = program
        .windows(PIPE.len())
        .enumerate()
        .filter(|(_, piece)| piece[0] == PIPE[0] && *piece == PIPE)
        .map(|(at, _)| at)
        .collect();
    let [at] = found[..] else {
        return Err(io::Error::other(
            "This version of node is not known: its pipes have no name that could be changed.",
        ));
    };
    program[at..at + PIPE.len()].copy_from_slice(LOCAL_PIPE);
    Ok(())
}

/// `lstat.js` as an address, because node cannot find a file before that has run. The file that is started is not
/// looked up for the same reason.
fn node_options() -> &'static str {
    static OPTIONS: OnceLock<String> = OnceLock::new();
    OPTIONS.get_or_init(|| {
        let mut all = String::from("--preserve-symlinks-main --import=data:text/javascript,");
        let code = LSTAT.lines().filter(|line| !line.starts_with("//"));
        // Without a name of its own, every error of a program would show all of this.
        let code = code.chain(["//# sourceURL=floor-six-lstat.js"]);
        for one in code.flat_map(|line| line.bytes().chain([b'\n'])) {
            if one.is_ascii_alphanumeric() {
                all.push(char::from(one));
            } else {
                all.push_str(&format!("%{one:02X}"));
            }
        }
        all
    })
}

/// Node reads the nearest `package.json` of every program, and gives up when that one is somewhere it may not read, such
/// as in the home folder of the person.
const LAST: &[u8] = floor_repo::worktree::LAST_PACKAGE.as_bytes();

/// What is needed to start one command.
pub(crate) struct Start {
    security: SecurityCapabilities,
    shell: PathBuf,
}

/// A command at work, with everything that it started.
pub(crate) struct Running {
    /// Windows ends whatever is in it when this is dropped, also when the server itself is killed.
    job: Option<JobGuard>,
    code: JoinHandle<Option<u32>>,
}

impl Start {
    /// The line comes to the shell as a setting, and `eval` reads it there exactly as `sh -c` would. With `-X` BusyBox
    /// leaves the settings as they are; otherwise it turns every `\\` in them around, also in this line.
    pub(crate) fn start(
        self,
        folder: &Path,
        settings: Vec<(OsString, OsString)>,
    ) -> io::Result<(Running, Option<File>, Option<File>)> {
        let options = LaunchOptions {
            cmdline: Some(format!(
                r#""{}" -X -c "eval \"unset FLOOR_LINE;$FLOOR_LINE\"""#,
                self.shell.display()
            )),
            exe: self.shell,
            cwd: Some(folder.into()),
            env: Some(one_of_each(settings)),
            stdio: StdioConfig::Pipe,
            join_job: Some(JobLimits {
                kill_on_job_close: true,
                ..JobLimits::default()
            }),
            ..LaunchOptions::default()
        };
        let start = || launch_in_container_with_io(&self.security, &options);
        let mut started = start()
            .or_else(|error| {
                // Somebody may have removed the container since.
                let gone = store().is_none_or(|store| !store.is_dir());
                if gone && register().is_ok() {
                    start()
                } else {
                    Err(error)
                }
            })
            .map_err(io::Error::other)?;
        // Nobody answers.
        drop(started.stdin.take());
        let (job, out, errors) = (
            started.job_guard.take(),
            started.stdout.take(),
            started.stderr.take(),
        );
        let code = thread::spawn(move || started.wait(None).ok());
        Ok((Running { job, code }, out, errors))
    }
}

impl Running {
    pub(crate) fn is_over(&self) -> bool {
        self.code.is_finished()
    }

    /// Ends whatever is still there. The code is only worth something when it was over before.
    pub(crate) fn end(mut self) -> Option<i32> {
        self.job.take();
        // Windows keeps the 32 bits of a code without a sign.
        self.code.join().ok().flatten().map(u32::cast_signed)
    }
}

/// Windows does not care about large and small letters in the name of a setting, and wants them in order. The last one
/// counts.
fn one_of_each(settings: Vec<(OsString, OsString)>) -> Vec<(OsString, OsString)> {
    let mut all = std::collections::BTreeMap::new();
    for (name, value) in settings {
        all.insert(name.to_string_lossy().to_uppercase(), (name, value));
    }
    all.into_values().collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_pipe_gets_a_name_that_is_allowed_or_node_is_left_alone() {
        assert_eq!(PIPE.len(), LOCAL_PIPE.len());
        let mut program = [b"MZ..", PIPE, b"..end"].concat();
        let length = program.len();
        rename_pipes(&mut program).unwrap();
        assert_eq!(program.len(), length);
        assert!(program.windows(12).any(|piece| piece == b"pipe\\LOCAL\\%"));
        assert!(rename_pipes(&mut program).is_err());
        assert!(rename_pipes(&mut [PIPE, PIPE].concat()).is_err());
    }

    #[test]
    fn a_setting_is_there_once_and_the_last_one_counts() {
        let pair = |name: &str, value: &str| (name.into(), value.into());
        let all = one_of_each(vec![pair("Path", "a"), pair("B", "1"), pair("PATH", "b")]);
        assert_eq!(all, [pair("B", "1"), pair("PATH", "b")]);
    }
}
