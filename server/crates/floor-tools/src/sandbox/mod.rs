//! Locks the commands of agents into their folder: the operating system refuses to write anywhere else, apart from a
//! temporary folder of their own. macOS and Linux also hide the home folder of the person and close the network.
//! `docs/dev-sandbox.md` says what each system stops and what it does not.

#[cfg(any(target_os = "macos", target_os = "linux"))]
mod home;
#[cfg_attr(windows, path = "windows.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(
    not(any(windows, target_os = "macos", target_os = "linux")),
    path = "none.rs"
)]
mod system;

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
        OnceLock,
        atomic::{AtomicU32, Ordering},
    },
    time::Duration,
};

/// What a command inside gets on top of the usual settings.
pub(crate) type Settings = Vec<(&'static str, OsString)>;

pub struct Sandbox {
    /// Where its own files and the temporary folders are.
    home: PathBuf,
    system: system::System,
}

impl Sandbox {
    /// Gets everything ready in `home` and tries it out. The error says why there is no sandbox here.
    pub fn prepare(home: &Path) -> Result<Self, String> {
        fs::create_dir_all(home).map_err(|error| format!("{}: {error}", home.display()))?;
        let home = Root::new(home)
            .map_err(|error| error.message)?
            .dir()
            .to_path_buf();
        clear_old(&home.join("temp"), DAY);
        let system = system::System::prepare(&home)?;
        let sandbox = Self { home, system };
        let tried = sandbox.trial();
        // What was made in an earlier run may have come back from a backup, which does not keep what locks it.
        #[cfg(windows)]
        if tried.is_err() && sandbox.system.forget(&sandbox.home) {
            let system = system::System::prepare(&sandbox.home)?;
            let home = sandbox.home;
            let sandbox = Self { home, system };
            sandbox.trial()?;
            return Ok(sandbox);
        }
        tried?;
        Ok(sandbox)
    }

    pub fn how(&self) -> &'static str {
        system::HOW
    }

    /// Whether the system itself closes the network for a command that is not to have it.
    pub fn blocks_network(&self) -> bool {
        system::BLOCKS_NETWORK
    }

    /// A write inside has to work, and one outside has to fail.
    fn trial(&self) -> Result<(), String> {
        static TRIALS: AtomicU32 = AtomicU32::new(0);
        let n = TRIALS.fetch_add(1, Ordering::Relaxed);
        let all = self.home.join(format!("trial-{}-{n}", std::process::id()));
        let inside = all.join("inside");
        fs::create_dir_all(&inside).map_err(|error| error.to_string())?;
        let order = Order {
            line: "echo yes > in.txt; echo no > ../out.txt",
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
        let ran = ran.map_err(|error| error.message)?;
        if escaped {
            return Err("On trial, a command could write outside its folder.".into());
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
    ) -> io::Result<(Command, Settings)> {
        let folder = Root::new(folder)
            .map_err(|error| io::Error::other(error.message))?
            .dir()
            .to_path_buf();
        let temporary = self.temporary(&folder);
        fs::create_dir_all(&temporary)?;
        let (command, mut settings) = self.system.command(line, &folder, &temporary, network)?;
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
        Ok((command, settings))
    }
}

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

/// The one sandbox of a server: made when it is first asked for, and kept.
pub struct Holder {
    home: PathBuf,
    made: OnceLock<Result<Sandbox, String>>,
}

impl Holder {
    pub fn new(home: PathBuf) -> Self {
        Self {
            home,
            made: OnceLock::new(),
        }
    }

    /// Beside the test program that runs, so that all tests share one and `cargo clean` takes it away.
    #[doc(hidden)]
    pub fn for_tests() -> Self {
        let here = std::env::current_exe().unwrap_or_default();
        Self::new(here.with_file_name("sandbox-for-tests"))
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
