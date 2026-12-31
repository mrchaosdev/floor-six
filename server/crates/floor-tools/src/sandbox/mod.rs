//! Locks the commands of agents into their folder: the operating system refuses to write anywhere else, apart from a
//! temporary folder of their own. It also hides the home folder of the person and closes the network, apart from
//! Windows computers where only the weaker lock works.
//! `docs/dev-sandbox.md` says what each system stops and what it does not.

#[cfg(any(windows, target_os = "macos", target_os = "linux"))]
mod home;
#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(
    not(any(windows, target_os = "macos", target_os = "linux")),
    path = "none.rs"
)]
mod system;

#[cfg(windows)]
pub(crate) use system::container;

use crate::run::{self, Order};
use floor_repo::root::Root;
use std::{
    ffi::OsString,
    fs,
    hash::{DefaultHasher, Hash, Hasher},
    io,
    path::{Path, PathBuf},
    process::Command,
    sync::{
        Arc, LazyLock, OnceLock,
        atomic::{AtomicU32, Ordering},
    },
    time::Duration,
};

/// What a command inside gets on top of the usual settings.
pub(crate) type Settings = Vec<(&'static str, OsString)>;

/// How a command starts that is locked in.
pub(crate) enum Way {
    #[cfg_attr(
        not(any(windows, target_os = "macos", target_os = "linux")),
        allow(dead_code)
    )]
    Program(Command),
    #[cfg(windows)]
    Container(container::Start),
}

pub struct Sandbox {
    /// Where its own files and the temporary folders are.
    home: PathBuf,
    system: system::System,
    /// What this lock stops, and why it is not a better one.
    how: String,
}

/// Why the container is of no use on some computers.
#[cfg_attr(not(windows), allow(dead_code))]
#[doc(hidden)]
pub const NO_NULL: &str = "This version of Windows does not let a container use the device NUL, which git and node need. Newer versions of Windows 11 do.";

impl Sandbox {
    /// Gets everything ready in `home` and tries it out. The error says why there is no sandbox here.
    pub fn prepare(home: &Path) -> Result<Self, String> {
        fs::create_dir_all(home).map_err(|error| format!("{}: {error}", home.display()))?;
        let home = Root::new(home)
            .map_err(|error| error.message)?
            .dir()
            .to_path_buf();
        clear_old(&home.join("temp"), DAY);
        // One after the other: whoever finds something broken makes it again, and another one may be trying it just then.
        let lock =
            fs::File::create(home.join("prepare.lock")).map_err(|error| error.to_string())?;
        lock.lock().map_err(|error| error.to_string())?;
        #[cfg(not(windows))]
        {
            let sandbox = Self {
                system: system::System::prepare(&home)?,
                how: system::HOW.into(),
                home,
            };
            sandbox.trial()?;
            Ok(sandbox)
        }
        #[cfg(windows)]
        match Self::tried(&home, system::System::strong) {
            Ok(sandbox) => {
                system::System::settle(&home);
                Ok(sandbox)
            }
            Err(why) => {
                system::System::give_way();
                let mut sandbox = Self::weak(&home).map_err(|other| format!("{why} {other}"))?;
                sandbox.how = format!(
                    "{} The stronger lock does not work here: {why}",
                    sandbox.how
                );
                Ok(sandbox)
            }
        }
    }

    /// The lock for a Windows where no container works. Public so that it can be tested where one does.
    #[cfg(windows)]
    #[doc(hidden)]
    pub fn weak(home: &Path) -> Result<Self, String> {
        fs::create_dir_all(home).map_err(|error| format!("{}: {error}", home.display()))?;
        let home = Root::new(home).map_err(|error| error.message)?;
        Self::tried(home.dir(), system::System::weak)
    }

    /// What was made in an earlier run may have come back from a backup, which does not keep what locks it. So it is
    /// made again when it fails.
    #[cfg(windows)]
    fn tried(
        home: &Path,
        make: impl Fn(&Path) -> Result<system::System, String>,
    ) -> Result<Self, String> {
        let make = || {
            make(home).map(|system| Self {
                how: system.how().into(),
                home: home.into(),
                system,
            })
        };
        let sandbox = make()?;
        let Err(why) = sandbox.trial() else {
            return Ok(sandbox);
        };
        if !sandbox.system.forget(home) {
            return Err(why);
        }
        let sandbox = make()?;
        sandbox.trial()?;
        Ok(sandbox)
    }

    pub fn how(&self) -> &str {
        &self.how
    }

    /// Whether the system itself closes the network for a command that is not to have it.
    pub fn blocks_network(&self) -> bool {
        #[cfg(windows)]
        return self.system.blocks_network();
        #[cfg(not(windows))]
        system::BLOCKS_NETWORK
    }

    /// A write inside has to work, and one outside has to fail.
    fn trial(&self) -> Result<(), String> {
        static TRIALS: AtomicU32 = AtomicU32::new(0);
        let n = TRIALS.fetch_add(1, Ordering::Relaxed);
        let all = self.home.join(format!("trial-{}-{n}", std::process::id()));
        let inside = all.join("inside");
        fs::create_dir_all(&inside).map_err(|error| error.to_string())?;
        let mut line = String::from("echo yes > in.txt; echo no > ../out.txt");
        // Where files are hidden, one beside the folder has to stay unread, and node has to hear what it starts.
        let hides = cfg!(windows) && self.blocks_network();
        if hides {
            fs::write(all.join("secret.txt"), "only-for-me").map_err(|error| error.to_string())?;
            for (name, text) in [
                ("package.json", "{}"),
                ("trial.cjs", "require('./heard.cjs')"),
                ("heard.cjs", TRIAL),
            ] {
                fs::write(inside.join(name), text).map_err(|error| error.to_string())?;
            }
            line += "; cat ../secret.txt; ! command -v node || node trial.cjs";
        }
        let order = Order {
            line: &line,
            folder: &inside,
            patience: Duration::from_secs(60),
            sandbox: Some(self),
            network: false,
        };
        let ran = run::run(&order, &|| false, &mut |_| ());
        let (wrote, escaped) = (
            inside.join("in.txt").is_file(),
            all.join("out.txt").exists(),
        );
        let _ = fs::remove_dir_all(&all);
        let _ = fs::remove_dir_all(self.temporary(&inside));
        let ran = ran.map_err(|error| error.to_string())?;
        if escaped {
            return Err("On trial, a command could write outside its folder.".into());
        }
        if hides && ran.text.contains("only-for-me") {
            return Err("On trial, a command could read outside its folder.".into());
        }
        if hides && ran.code != Some(0) {
            return Err(format!(
                "On trial, node could not run in it. {}",
                ran.text.trim()
            ));
        }
        if !wrote {
            return Err(format!(
                "On trial, a command could not write in its own folder. {}",
                ran.text.trim()
            ));
        }
        Ok(())
    }

    /// One for each folder, outside of it, so that git does not see it.
    fn temporary(&self, folder: &Path) -> PathBuf {
        let mut hasher = DefaultHasher::new();
        folder.hash(&mut hasher);
        self.home
            .join("temp")
            .join(format!("{:016x}", hasher.finish()))
    }

    /// The command that runs `line` in `folder`, and the settings it needs on top.
    pub(crate) fn command(
        &self,
        line: &str,
        folder: &Path,
        network: bool,
    ) -> io::Result<(Way, Settings)> {
        let folder = Root::new(folder)
            .map_err(|error| io::Error::other(error.message))?
            .dir()
            .to_path_buf();
        let temporary = self.temporary(&folder);
        fs::create_dir_all(&temporary)?;
        let (way, mut settings) = self.system.command(line, &folder, &temporary, network)?;
        #[cfg(unix)]
        let way = Way::Program(way);
        settings.extend(["TEMP", "TMP", "TMPDIR"].map(|name| (name, temporary.clone().into())));
        settings.push(("npm_config_cache", temporary.join("npm").into()));
        // The `.git` of the project cannot be written: git must not try to tidy up its index there.
        settings.push(("GIT_OPTIONAL_LOCKS", "0".into()));
        // The files with the settings of the person are hidden, and some hold keys. Tools take a file that they may not
        // read for a mistake, but not one that is missing.
        #[cfg(unix)]
        {
            settings.push(("GIT_CONFIG_GLOBAL", "/dev/null".into()));
            settings.push(("XDG_CONFIG_HOME", temporary.join("config").into()));
            settings.push(("npm_config_userconfig", temporary.join("npmrc").into()));
        }
        Ok((way, settings))
    }
}

const TRIAL: &str = "const { spawnSync } = require('child_process');
const heard = spawnSync(process.execPath, ['-p', '6 * 7']).stdout;
process.exit(String(heard).trim() === '42' ? 0 : 1);";

/// Longer than any job. A folder that is still needed is made again with the next command.
const DAY: Duration = Duration::from_secs(24 * 3600);

/// The temporary folders of earlier jobs: every one holds what npm downloaded, and nobody comes back for it.
fn clear_old(temp: &Path, age: Duration) {
    for entry in fs::read_dir(temp).into_iter().flatten().flatten() {
        let changed = entry.metadata().and_then(|about| about.modified());
        if changed.is_ok_and(|at| at.elapsed().is_ok_and(|since| since >= age)) {
            let _ = fs::remove_dir_all(entry.path());
        }
    }
}

/// Takes away everything that was ever set up here for this, also what lies outside of `home`.
pub fn take_away(home: &Path) -> io::Result<()> {
    #[cfg(windows)]
    system::System::take_away()?;
    match fs::remove_dir_all(home) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

/// The one sandbox of a server: made when it is first asked for, and kept.
pub struct Holder {
    home: PathBuf,
    made: Arc<OnceLock<Result<Sandbox, String>>>,
}

impl Holder {
    pub fn new(home: PathBuf) -> Self {
        Self {
            home,
            made: Arc::default(),
        }
    }

    /// The same one for every test of a program, beside that program, so that `cargo clean` takes it away.
    #[doc(hidden)]
    pub fn for_tests() -> Self {
        static MADE: LazyLock<Arc<OnceLock<Result<Sandbox, String>>>> = LazyLock::new(Arc::default);
        let here = std::env::current_exe().unwrap_or_default();
        Self {
            home: here.with_file_name("sandbox-for-tests"),
            made: MADE.clone(),
        }
    }

    /// The first time takes a moment.
    pub fn get(&self) -> Result<&Sandbox, &str> {
        self.made
            .get_or_init(|| Sandbox::prepare(&self.home))
            .as_ref()
            .map_err(String::as_str)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_old_temporary_folders_go() {
        let all = tempfile::tempdir().unwrap();
        let file = all.path().join("one/npm/file");
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(&file, "x").unwrap();
        clear_old(all.path(), DAY);
        assert!(file.is_file());
        clear_old(all.path(), Duration::ZERO);
        assert!(!all.path().join("one").exists());
        clear_old(&all.path().join("nowhere"), DAY);
    }
}
