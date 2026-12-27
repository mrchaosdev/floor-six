//! Where the programs are that this one needs.

use crate::policy::Shell;
use std::path::{Path, PathBuf};

pub(crate) fn on_path(program: &str) -> Option<PathBuf> {
    std::env::split_paths(&std::env::var_os("PATH")?)
        .filter(|folder| folder.is_absolute())
        .map(|folder| folder.join(program))
        .find(|file| file.is_file())
}

/// Where Git for Windows is, which brings a shell along.
pub(crate) fn git_folder() -> Option<PathBuf> {
    let git = on_path("git.exe");
    let near = git.iter().flat_map(|git| git.ancestors().skip(1));
    let usual = ["ProgramFiles", "ProgramW6432", "LOCALAPPDATA"]
        .into_iter()
        .filter_map(std::env::var_os)
        .flat_map(|folder| {
            let folder = PathBuf::from(folder);
            [folder.join("Git"), folder.join("Programs\\Git")]
        });
    near.map(Path::to_path_buf)
        .chain(usual)
        .find(|folder| folder.join("git-bash.exe").is_file())
}

/// The shell that runs the commands of agents. The same language on every computer when it can be: what is judged has
/// to be what runs.
pub fn for_agents() -> (PathBuf, Shell) {
    if !cfg!(windows) {
        return ("/bin/sh".into(), Shell::Sh);
    }
    let sh = git_folder().map(|folder| folder.join("bin\\sh.exe"));
    if let Some(sh) = sh.filter(|sh| sh.is_file()) {
        return (sh, Shell::Sh);
    }
    let system = std::env::var_os("SystemRoot").map_or("C:\\Windows".into(), PathBuf::from);
    (
        system.join("System32\\WindowsPowerShell\\v1.0\\powershell.exe"),
        Shell::PowerShell,
    )
}
