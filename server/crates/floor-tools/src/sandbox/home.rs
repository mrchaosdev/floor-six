//! What a command may still read in the home folder of the person, where keys, mails and other projects are. Everything
//! else in there is hidden from it on macOS and Linux.

use std::{
    ffi::OsString,
    fs,
    path::{Path, PathBuf},
};

/// Settings that name the folder of a tool, with where it is when nobody set them.
const TOOLS: &[(&str, &str)] = &[
    ("RUSTUP_HOME", ".rustup"),
    ("GOPATH", "go"),
    ("GOROOT", ".go"),
    ("NVM_DIR", ".nvm"),
    ("VOLTA_HOME", ".volta"),
    ("PYENV_ROOT", ".pyenv"),
    ("DOTNET_ROOT", ".dotnet"),
    ("JAVA_HOME", ".jdk"),
    ("PNPM_HOME", ".pnpm"),
];
/// Cargo keeps its keys in the same folder, so only these.
const CARGO: &[&str] = &["bin", "registry", "git", "env", "config.toml"];

pub(super) struct Home {
    pub(super) hidden: PathBuf,
    /// Folders and files in it that stay readable.
    pub(super) open: Vec<PathBuf>,
}

/// Nothing when there is no home folder that could be hidden.
pub(super) fn look(folder: &Path) -> Option<Home> {
    let home = std::env::var_os("HOME").map(PathBuf::from)?;
    find(&home, folder, |name| std::env::var_os(name))
}

fn find(home: &Path, folder: &Path, set: impl Fn(&str) -> Option<OsString>) -> Option<Home> {
    let home = fs::canonicalize(home).ok()?;
    // The whole disk, or a folder with the one of the agent as its own: nothing would be left to work with.
    home.parent()?;
    if folder == home || home.starts_with(folder) {
        return None;
    }
    let mut open = Vec::new();
    if let Some(git) = common_git(folder) {
        open.push(git);
    }
    let cargo = set("CARGO_HOME").map_or_else(|| home.join(".cargo"), PathBuf::from);
    open.extend(CARGO.iter().map(|name| cargo.join(name)));
    for (name, usual) in TOOLS {
        open.push(set(name).map_or_else(|| home.join(usual), PathBuf::from));
    }
    for bin in std::env::split_paths(&set("PATH").unwrap_or_default()) {
        // A tool has its libraries next to its programs, as in `node/24/bin`. Next to `~/bin` and `~/.local/bin` is
        // everything else, and next to the one of cargo are its keys.
        let shared = |up: &Path| up == home || up == home.join(".local") || up == cargo;
        let is_bin = bin.file_name().is_some_and(|name| name == "bin");
        match bin.parent() {
            Some(up) if is_bin && !shared(up) => open.push(up.into()),
            _ => open.push(bin),
        }
    }
    // The real place as well: on macOS only that one counts.
    let real: Vec<_> = open
        .iter()
        .filter_map(|one| fs::canonicalize(one).ok())
        .collect();
    open.extend(real);
    // A setting must not open the home folder itself, or what is around it.
    open.retain(|one| one.starts_with(&home) && *one != home && one.exists());
    open.sort();
    open.dedup();
    Some(Home { hidden: home, open })
}

/// The repository that a worktree belongs to. Git needs it to say what changed.
fn common_git(folder: &Path) -> Option<PathBuf> {
    let link = fs::read_to_string(folder.join(".git")).ok()?;
    let own = folder.join(link.strip_prefix("gitdir:")?.trim());
    let common = fs::read_to_string(own.join("commondir")).ok()?;
    let common = fs::canonicalize(own.join(common.trim())).ok()?;
    // The agent can write the file that leads there, so only a real repository is opened.
    (common.join("HEAD").is_file() && common.join("objects").is_dir()).then_some(common)
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;

    #[test]
    fn tools_stay_open_and_keys_do_not() {
        let all = tempfile::tempdir().unwrap();
        let home = fs::canonicalize(all.path()).unwrap().join("an");
        for folder in [
            ".cargo/bin",
            ".cargo/registry",
            ".ssh",
            ".local/bin",
            ".local/share",
            "node/24/bin",
            "bin",
            "work/floor",
        ] {
            fs::create_dir_all(home.join(folder)).unwrap();
        }
        fs::write(home.join(".cargo/credentials.toml"), "x").unwrap();
        let path = [".cargo/bin", ".local/bin", "node/24/bin", "bin", ""].map(|one| home.join(one));
        let path = std::env::join_paths(path).unwrap();
        let set = |name: &str| match name {
            "PATH" => Some(path.clone()),
            "GOPATH" => Some(home.clone().into()),
            _ => None,
        };
        let found = find(&home, &home.join("work/floor"), set).unwrap();
        let wanted = [
            ".cargo/bin",
            ".cargo/registry",
            ".local/bin",
            "bin",
            "node/24",
        ];
        assert_eq!(found.open, wanted.map(|one| home.join(one)));
        assert!(find(&home, &home, set).is_none());
    }
}
