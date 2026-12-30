//! Windows: a program file with a low integrity label starts at low integrity, and so does everything it starts. That
//! may read as usual, but writes only where the label is low as well.
//!
//! The program is a copy of `cmd.exe`. The shell is a copy of the one of Git for Windows: the original shares things
//! with the Git Bash that the person has open, which is not reachable from below. A copy at another path shares nothing.

use super::Settings;
use crate::shells;
use std::{
    collections::HashMap,
    ffi::OsString,
    fs, io,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{
        Mutex, PoisonError,
        atomic::{AtomicU32, Ordering},
    },
    time::{Duration, SystemTime, UNIX_EPOCH},
};

pub(super) const HOW: &str = "Windows runs the commands of agents at low integrity: they can only write in their own folder and their own temporary folder. Reading files is not blocked. Neither is the network: programs are only told not to use it.";
/// Nothing here keeps a program from the network.
pub(super) const BLOCKS_NETWORK: bool = false;

/// What of `usr\bin` goes into the copy, besides every library. Nothing that signs in or connects anywhere.
const TOOLS: &str = "arch awk b2sum base32 base64 basename basenc bash bunzip2 bzcat bzip2 cat chmod cksum cmp column \
    comm cp csplit cut cygpath d2u dash date dd df diff diff3 dir dirname dos2unix du echo env expand expr factor false \
    file find fmt fold gawk getopt grep groups gzip head hostname iconv id install join kill ln locale ls md5sum mkdir \
    mktemp mv nice nl nohup nproc numfmt od paste patch pathchk pr printenv printf ps ptx pwd readlink realpath rm \
    rmdir sdiff sed seq sh sha1sum sha224sum sha256sum sha384sum sha512sum shuf sleep sort split stat stdbuf stty sum \
    sync tac tail tar tee test timeout touch tr true truncate tsort tty uname unexpand uniq unix2dos unlink unzip \
    users wc which who whoami xargs xxd yes";
/// Shell scripts among the tools.
const SCRIPTS: &[&str] = &["egrep", "fgrep", "gunzip", "zcat"];

pub(super) struct System {
    /// The launcher and the shell.
    all: PathBuf,
    git: PathBuf,
    /// The folders that have their label, with when they were made.
    labelled: Mutex<HashMap<PathBuf, SystemTime>>,
}

fn system32(program: &str) -> PathBuf {
    let system = std::env::var_os("SystemRoot").map_or("C:\\Windows".into(), PathBuf::from);
    system.join("System32").join(program)
}

fn icacls(file: &Path, words: &[&str]) -> io::Result<()> {
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let out = Command::new(system32("icacls.exe"))
        .arg(file)
        .args(words)
        .stdin(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .output()?;
    if out.status.success() {
        return Ok(());
    }
    Err(io::Error::other(format!(
        "icacls could not protect {}: {}",
        file.display(),
        String::from_utf8_lossy(&out.stderr).trim()
    )))
}

/// Gives a low label. That takes a right that the owner of a file does not have by itself everywhere, on a second
/// drive for instance. The owner may always give it to himself first.
fn lower(file: &Path, label: &str) -> io::Result<()> {
    let words = ["/setintegritylevel", label];
    if icacls(file, &words).is_ok() {
        return Ok(());
    }
    let owner = if label == "L" {
        "*S-1-3-4:(F)"
    } else {
        "*S-1-3-4:(OI)(CI)(F)"
    };
    icacls(file, &["/grant", owner])?;
    icacls(file, &words)
}

/// Changes when the file does, for instance after an update.
fn stamp(file: &Path) -> io::Result<u64> {
    let about = fs::metadata(file)?;
    let changed = about.modified()?.duration_since(UNIX_EPOCH);
    Ok(about.len() ^ changed.map_or(0, |time| time.as_secs()).rotate_left(32))
}

fn build(to: &Path, git: &Path) -> io::Result<()> {
    let (bin, etc) = (to.join("usr\\bin"), to.join("etc"));
    for folder in [&bin, &etc, &to.join("tmp")] {
        fs::create_dir_all(folder)?;
    }
    for entry in fs::read_dir(git.join("usr\\bin"))? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().to_lowercase();
        let wanted = name.ends_with(".dll")
            || SCRIPTS.contains(&name.as_str())
            || name
                .strip_suffix(".exe")
                .is_some_and(|name| TOOLS.split_whitespace().any(|tool| tool == name));
        if wanted && entry.file_type()?.is_file() {
            fs::copy(entry.path(), bin.join(entry.file_name()))?;
        }
    }
    // Without them the drives are not where Git Bash has them.
    for name in ["fstab", "nsswitch.conf"] {
        fs::copy(git.join("etc").join(name), etc.join(name))?;
    }
    let launcher = to.join("low.exe");
    fs::copy(system32("cmd.exe"), &launcher)?;
    lower(&launcher, "L")?;
    // Its label would let what it starts change it. So everybody may only run it, and the owner loses the right to
    // give rights back ("S-1-3-4"). Whoever owns the folder can still delete it.
    icacls(
        &launcher,
        &[
            "/inheritance:r",
            "/grant:r",
            "*S-1-1-0:(RX)",
            "*S-1-3-4:(RX)",
            "*S-1-5-18:(F)",
        ],
    )
}

/// Older copies, and what a build that was cut off left behind. One that is in use cannot be renamed and stays.
fn tidy(home: &Path, keep: &Path) {
    let Ok(entries) = fs::read_dir(home) else {
        return;
    };
    let hour = Duration::from_secs(3600);
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let old = || {
            let made = entry.metadata().and_then(|about| about.modified());
            made.is_ok_and(|made| made.elapsed().is_ok_and(|since| since > hour))
        };
        let gone = home.join(format!("gone-{name}"));
        if name.starts_with("box-")
            && entry.path() != keep
            && fs::rename(entry.path(), &gone).is_ok()
        {
            let _ = fs::remove_dir_all(gone);
        } else if (name.starts_with("new-") || name.starts_with("gone-")) && old() {
            let _ = fs::remove_dir_all(entry.path());
        }
    }
}

impl System {
    pub(super) fn prepare(home: &Path) -> Result<Self, String> {
        let git = shells::git_folder().ok_or(
            "Git for Windows was not found. Its shell is needed to keep agents in their folder.",
        )?;
        // It stands on the line of cmd, which would read these as its own.
        if home.to_string_lossy().contains(['%', '"']) || home.starts_with("\\\\") {
            return Err(format!("{} cannot be used for this.", home.display()));
        }
        let failed = |error: io::Error| format!("The sandbox could not be set up: {error}");
        let msys = stamp(&git.join("usr\\bin\\msys-2.0.dll")).map_err(failed)?;
        let cmd = stamp(&system32("cmd.exe")).map_err(failed)?;
        let all = home.join(format!("box-{msys:x}-{cmd:x}"));
        if !all.is_dir() {
            // Built beside and then renamed: it is there as a whole or not at all, also when two do this at once.
            // The clock stands still for a moment on some computers, so two at once need a number as well.
            static BUILT: AtomicU32 = AtomicU32::new(0);
            let now = SystemTime::now().duration_since(UNIX_EPOCH);
            let new = home.join(format!(
                "new-{}-{}-{}",
                std::process::id(),
                now.map_or(0, |time| time.as_nanos()),
                BUILT.fetch_add(1, Ordering::Relaxed)
            ));
            let built = build(&new, &git).and_then(|()| fs::rename(&new, &all));
            if let Err(error) = built {
                let _ = fs::remove_dir_all(&new);
                if !all.is_dir() {
                    return Err(failed(error));
                }
            }
            tidy(home, &all);
        }
        Ok(Self {
            all,
            git,
            labelled: Mutex::default(),
        })
    }

    /// Puts the launcher and the shell away, so that they are made again. Not while somebody uses them.
    pub(super) fn forget(&self, home: &Path) -> bool {
        let now = SystemTime::now().duration_since(UNIX_EPOCH);
        let gone = home.join(format!("gone-{}", now.map_or(0, |time| time.as_nanos())));
        let put_away = fs::rename(&self.all, &gone).is_ok();
        if put_away {
            let _ = fs::remove_dir_all(gone);
        }
        put_away
    }

    /// Gives the folder, and all that is in it, the low label. Once: what is made in it later gets it by itself.
    /// Windows does not follow junctions while it does that.
    fn label(&self, folder: &Path) -> io::Result<()> {
        let made = fs::metadata(folder)?.created()?;
        let mut labelled = self.labelled.lock().unwrap_or_else(PoisonError::into_inner);
        if labelled.get(folder) != Some(&made) {
            lower(folder, "(OI)(CI)L")?;
            labelled.insert(folder.into(), made);
        }
        Ok(())
    }

    /// The copied tools come first. The ones of Git would end with an error down there, so they are left out.
    fn path(&self) -> io::Result<OsString> {
        let plain = |folder: &Path| {
            let folder = folder.to_string_lossy().replace('/', "\\").to_lowercase();
            folder.trim_end_matches('\\').to_owned()
        };
        let theirs = [self.git.join("usr\\bin"), self.git.join("bin")].map(|one| plain(&one));
        let usual = std::env::var_os("PATH").unwrap_or_default();
        let rest = std::env::split_paths(&usual).filter(|one| !theirs.contains(&plain(one)));
        std::env::join_paths(std::iter::once(self.all.join("usr\\bin")).chain(rest))
            .map_err(io::Error::other)
    }

    pub(super) fn command(
        &self,
        line: &str,
        folder: &Path,
        temporary: &Path,
        _network: bool,
    ) -> io::Result<(Command, Settings)> {
        // cmd cannot work in a folder on another computer, and would go to another one instead.
        if folder.starts_with("\\\\") {
            return Err(io::Error::other("A network folder cannot be locked."));
        }
        self.label(folder)?;
        self.label(temporary)?;
        let shell = self.all.join("usr\\bin\\sh.exe");
        let mut command = Command::new(self.all.join("low.exe"));
        // The line of the agent is never on the line of cmd, which would read `&`, `%` and others its own way. It
        // comes to the shell as a setting, and `eval` reads it there exactly as `sh -c` would.
        command.raw_arg(format!(
            r#"/d /v:off /s /c ""{}" -c "eval \"unset FLOOR_LINE;$FLOOR_LINE\""""#,
            shell.display()
        ));
        Ok((
            command,
            vec![("FLOOR_LINE", line.into()), ("PATH", self.path()?)],
        ))
    }
}
