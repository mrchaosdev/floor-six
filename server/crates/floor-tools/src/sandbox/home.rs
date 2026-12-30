//! What a command may still read in the home folder of the person, where keys, mails and other projects are. Everything
//! else in there is hidden from it.

use std::{
    ffi::OsString,
    fs, io,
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
    let home = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })?;
    let home = PathBuf::from(home);
    find(&home, folder, |name| std::env::var_os(name))
}

/// The real name. On Windows without the `\\?\` in front of it, which many programs do not know.
pub(super) fn real(path: &Path) -> io::Result<PathBuf> {
    let real = fs::canonicalize(path)?;
    #[cfg(windows)]
    if let Some(rest) = real.to_string_lossy().strip_prefix(r"\\?\")
        && !rest.starts_with("UNC\\")
    {
        return Ok(rest.into());
    }
    Ok(real)
}

fn find(home: &Path, folder: &Path, set: impl Fn(&str) -> Option<OsString>) -> Option<Home> {
    let home = real(home).ok()?;
    // The whole disk, or a folder with the one of the agent as its own: nothing would be left to work with.
    home.parent()?;
    if folder == home || home.starts_with(folder) {
        return None;
    }
    let mut open = Vec::new();
    open.extend(around(folder));
    let cargo = set("CARGO_HOME").map_or_else(|| home.join(".cargo"), PathBuf::from);
    open.extend(CARGO.iter().map(|name| cargo.join(name)));
    for (name, usual) in TOOLS {
        open.push(set(name).map_or_else(|| home.join(usual), PathBuf::from));
    }
    for bin in std::env::split_paths(&set("PATH").unwrap_or_default()) {
        // A tool has its libraries next to its programs, as in `node/24/bin`. Next to `~/bin` and `~/.local/bin` is
        // everything else, and next to the one of cargo are its keys.
        let shared = |up: &Path| {
            up == home
                || up == cargo
                || [
                    ".local",
                    "AppData",
                    "AppData/Local",
                    "AppData/Local/Programs",
                    "AppData/Roaming",
                ]
                .iter()
                .any(|name| up == home.join(name))
        };
        let is_bin = bin.file_name().is_some_and(|name| name == "bin");
        match bin.parent() {
            Some(up) if is_bin && !shared(up) => open.push(up.into()),
            _ => open.push(bin),
        }
    }
    // The real place as well: on macOS only that one counts.
    let names: Vec<_> = open.iter().filter_map(|one| real(one).ok()).collect();
    open.extend(names);
    // A setting must not open the home folder itself, or what is around it.
    open.retain(|one| one.starts_with(&home) && *one != home && one.exists());
    open.sort();
    open.dedup();
    Some(Home { hidden: home, open })
}

/// What a worktree needs from outside: the top of it, when `folder` is only a part, and the repository that it belongs
/// to. Git needs both to say what changed, and tools look for their settings on the way up.
pub(super) fn around(folder: &Path) -> Vec<PathBuf> {
    let top = folder.ancestors().find(|up| up.join(".git").exists());
    let Some((top, git)) = top.and_then(|top| Some((top, common_git(top)?))) else {
        return Vec::new();
    };
    let part = (top != folder).then(|| top.to_path_buf());
    part.into_iter().chain([git]).collect()
}

fn common_git(top: &Path) -> Option<PathBuf> {
    let file = top.join(".git");
    let link = fs::read_to_string(&file).ok()?;
    let own = real(&top.join(link.strip_prefix("gitdir:")?.trim())).ok()?;
    let common = fs::read_to_string(own.join("commondir")).ok()?;
    let common = real(&own.join(common.trim())).ok()?;
    // The agent can write the file that leads there. So the repository has to know this worktree as well, in a place
    // where the agent cannot write.
    let back = fs::read_to_string(own.join("gitdir")).ok()?;
    let knows = own.starts_with(common.join("worktrees"))
        && real(&own.join(back.trim())).ok()? == real(&file).ok()?;
    (knows && common.join("HEAD").is_file() && common.join("objects").is_dir()).then_some(common)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tools_stay_open_and_keys_do_not() {
        let all = tempfile::tempdir().unwrap();
        let home = real(all.path()).unwrap().join("an");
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

    #[test]
    fn only_the_repository_of_the_worktree_itself_is_opened() {
        let all = tempfile::tempdir().unwrap();
        let all = real(all.path()).unwrap();
        for name in ["mine", "other"] {
            let git = all.join(name).join(".git");
            fs::create_dir_all(git.join("objects")).unwrap();
            fs::create_dir_all(git.join("worktrees/floor")).unwrap();
            fs::write(git.join("HEAD"), "ref: refs/heads/main").unwrap();
            fs::write(git.join("worktrees/floor/commondir"), "../..\n").unwrap();
            fs::write(
                git.join("worktrees/floor/gitdir"),
                all.join(name).join("x").to_str().unwrap(),
            )
            .unwrap();
        }
        let floor = all.join("floor");
        fs::create_dir(&floor).unwrap();
        let part = floor.join("packages/one");
        fs::create_dir_all(&part).unwrap();
        let lead = |to: &Path| {
            fs::write(floor.join(".git"), format!("gitdir: {}\n", to.display())).unwrap();
            let git = common_git(&floor);
            let all: Vec<_> = git.iter().map(|git| [floor.clone(), git.clone()]).collect();
            assert_eq!(around(&part), all.concat());
            git
        };
        let own = all.join("mine/.git/worktrees/floor");
        assert_eq!(lead(&own), None);
        fs::write(own.join("gitdir"), floor.join(".git").to_str().unwrap()).unwrap();
        assert_eq!(lead(&own), Some(real(&all.join("mine/.git")).unwrap()));
        assert_eq!(lead(&all.join("other/.git/worktrees/floor")), None);
        // One that the agent made itself, and that leads to the other repository.
        let made = floor.join("made");
        fs::create_dir(&made).unwrap();
        fs::write(
            made.join("commondir"),
            all.join("other/.git").to_str().unwrap(),
        )
        .unwrap();
        fs::write(made.join("gitdir"), floor.join(".git").to_str().unwrap()).unwrap();
        assert_eq!(lead(&made), None);
    }
}
