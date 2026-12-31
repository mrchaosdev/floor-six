//! The folder of a project, and the only way from a path the page sent to a path on disk.

use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

#[derive(Debug, Clone)]
pub struct Root {
    dir: PathBuf,
}

fn outside() -> ApiError {
    ApiError::new(ErrorCode::Outside, "The path leads out of the project.")
}

/// Windows gives `\\?\C:\x` for a real path, which git and most shells do not understand.
pub(crate) fn plain(path: PathBuf) -> PathBuf {
    let Some(text) = path.to_str() else {
        return path;
    };
    if let Some(share) = text.strip_prefix(r"\\?\UNC\") {
        return PathBuf::from(format!(r"\\{share}"));
    }
    match text.strip_prefix(r"\\?\") {
        Some(rest) if rest.as_bytes().get(1) == Some(&b':') => PathBuf::from(rest),
        _ => path,
    }
}

/// `CON`, `nul.txt`, `COM1 .log`: Windows opens a device for these in any folder.
fn is_device(name: &str) -> bool {
    let stem = name.split(['.', ':']).next().unwrap_or(name).trim_end();
    let upper = stem.to_uppercase();
    if matches!(
        upper.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) {
        return true;
    }
    let Some(number) = upper
        .strip_prefix("COM")
        .or_else(|| upper.strip_prefix("LPT"))
    else {
        return false;
    };
    matches!(
        number,
        "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
    )
}

/// `.git`, and the other names under which a computer finds the same folder: the short one of Windows, and with
/// the letters that nobody sees and that the disks of older Macs leave out.
fn is_git(name: &str) -> bool {
    let seen: String = name
        .chars()
        .filter(|one| !matches!(*one, '\u{200c}'..='\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{206a}'..='\u{206f}' | '\u{feff}'))
        .collect();
    seen.eq_ignore_ascii_case(".git") || (cfg!(windows) && seen.eq_ignore_ascii_case("git~1"))
}

/// The path as the page writes it: from the project folder, with `/`, without `.` or empty parts.
/// This looks at the letters only; [`Root`] also looks at what is on disk.
pub fn clean(path: &str) -> Result<String> {
    let path = if cfg!(windows) {
        path.replace('\\', "/")
    } else {
        path.to_owned()
    };
    if path.starts_with('/') {
        return Err(outside());
    }
    let mut parts = Vec::new();
    for part in path.split('/') {
        if part.is_empty() || part == "." {
            continue;
        }
        if part == ".." {
            return Err(outside());
        }
        if part.contains('\0') {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "A name cannot hold that.",
            ));
        }
        if cfg!(windows) {
            // A colon is a drive or a hidden stream of a file.
            if part.contains(':') || is_device(part) {
                return Err(outside());
            }
            // Windows drops a dot or a space at the end, so the file would not be the one that was named.
            if part.ends_with(['.', ' '])
                || part.contains(|c: char| c < ' ' || "<>\"|?*".contains(c))
            {
                return Err(ApiError::new(
                    ErrorCode::BadRequest,
                    "Windows does not allow that name.",
                ));
            }
        }
        parts.push(part);
    }
    Ok(parts.join("/"))
}

impl Root {
    pub fn new(path: &Path) -> Result<Self> {
        let dir = plain(fs::canonicalize(path)?);
        if !dir.is_dir() {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "That is not a folder.",
            ));
        }
        Ok(Self { dir })
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    /// Follows every link and says where it ends, when that is still in the project and not in the folder of git.
    fn inside(&self, path: &Path) -> Result<PathBuf> {
        let real = plain(fs::canonicalize(path)?);
        let rest = real.strip_prefix(&self.dir).map_err(|_| outside())?;
        if rest
            .components()
            .any(|part| part.as_os_str().eq_ignore_ascii_case(".git"))
        {
            return Err(ApiError::new(
                ErrorCode::NotAllowed,
                "The folder of git is left alone.",
            ));
        }
        Ok(real)
    }

    /// Looks once more, right after or right before a file is used: a program in the project may have put a link in its
    /// place since the first look. This makes the gap small. Only a sandbox closes it.
    pub(crate) fn still_inside(&self, place: &Path) -> Result<()> {
        self.inside(place).map(drop)
    }

    /// What the page calls this file, when it is one of the project.
    pub fn name(&self, file: &Path) -> Option<String> {
        let real = self.inside(file).ok()?;
        let name = real.strip_prefix(&self.dir).ok()?;
        Some(name.to_string_lossy().replace('\\', "/"))
    }

    /// Something that is there, for reading it. Links are followed as long as they stay in the project.
    pub fn real(&self, path: &str) -> Result<PathBuf> {
        let clean = clean(path)?;
        if clean.is_empty() {
            return Ok(self.dir.clone());
        }
        let place = self.place(&clean)?;
        match fs::symlink_metadata(&place) {
            // A link to nowhere is not a free place: writing there would follow it.
            Ok(_) => self.inside(&place).map_err(|error| match error.code {
                ErrorCode::NotFound => outside(),
                _ => error,
            }),
            Err(error) => Err(error.into()),
        }
    }

    /// The entry itself, which may not be there yet. A link is not followed when it is the last part, so it can be moved or thrown away.
    pub fn place(&self, path: &str) -> Result<PathBuf> {
        let clean = clean(path)?;
        let mut parts: Vec<&str> = clean.split('/').collect();
        let last = parts.pop().unwrap_or_default();
        if last.is_empty() {
            return Err(ApiError::new(
                ErrorCode::BadRequest,
                "This cannot be done to the project folder itself.",
            ));
        }
        if clean.split('/').any(is_git) {
            return Err(ApiError::new(
                ErrorCode::NotAllowed,
                "The folder of git is left alone.",
            ));
        }
        let mut at = self.dir.clone();
        let mut there = true;
        for part in parts {
            at.push(part);
            if !there {
                continue;
            }
            match fs::symlink_metadata(&at) {
                Ok(_) => {
                    at = self.inside(&at).map_err(|error| match error.code {
                        ErrorCode::NotFound => outside(),
                        _ => error,
                    })?;
                    if !at.is_dir() {
                        return Err(ApiError::new(
                            ErrorCode::NotFound,
                            "There is a file where a folder should be.",
                        ));
                    }
                }
                Err(error) if error.kind() == io::ErrorKind::NotFound => there = false,
                Err(error) => return Err(error.into()),
            }
        }
        at.push(last);
        // `GIT~1` is another name for `.git` on Windows.
        if there && fs::symlink_metadata(&at).is_ok_and(|about| !about.is_symlink()) {
            self.inside(&at)?;
        }
        Ok(at)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::link_folder;

    fn code<T: std::fmt::Debug>(result: Result<T>) -> ErrorCode {
        result.unwrap_err().code
    }

    #[test]
    fn letters_that_lead_out_are_refused() {
        for path in ["..", "../x", "a/../../x", "/etc/passwd", "a/.."] {
            assert_eq!(code(clean(path)), ErrorCode::Outside, "{path}");
        }
        assert_eq!(clean("./a//b/").unwrap(), "a/b");
        assert_eq!(clean("").unwrap(), "");
        assert_eq!(clean("Dự án/tệp mới.js").unwrap(), "Dự án/tệp mới.js");
    }

    #[cfg(windows)]
    #[test]
    fn the_tricks_of_windows_are_refused() {
        for path in [
            r"..\x",
            r"C:\Windows\win.ini",
            "C:x",
            r"\\server\share\x",
            r"\\?\C:\x",
            r"\\.\pipe\x",
            "a.txt:secret",
            "a.txt::$DATA",
            "NUL",
            "src/con.txt",
            "aux",
            "com1.log",
            "LPT¹",
            "nul .txt",
            "CONOUT$",
        ] {
            assert_eq!(code(clean(path)), ErrorCode::Outside, "{path}");
        }
        for path in ["a.", "a ", "a?b", "a*"] {
            assert_eq!(code(clean(path)), ErrorCode::BadRequest, "{path}");
        }
        assert_eq!(clean(r"src\tax.js").unwrap(), "src/tax.js");
        assert_eq!(clean("console.js").unwrap(), "console.js");
    }

    #[test]
    fn links_that_lead_out_are_refused() {
        let all = tempfile::tempdir().unwrap();
        let project = all.path().join("project");
        let other = all.path().join("other");
        fs::create_dir_all(project.join("src")).unwrap();
        fs::create_dir_all(&other).unwrap();
        fs::write(other.join("secret"), "x").unwrap();
        fs::write(project.join("src/a.js"), "a").unwrap();
        link_folder(&other, &project.join("out"));
        link_folder(&project.join("src"), &project.join("in"));
        let root = Root::new(&project).unwrap();
        assert_eq!(code(root.real("out/secret")), ErrorCode::Outside);
        assert_eq!(code(root.real("out")), ErrorCode::Outside);
        assert_eq!(code(root.place("out/new")), ErrorCode::Outside);
        assert_eq!(code(root.place("out/deep/new")), ErrorCode::Outside);
        // The link itself can be moved or thrown away.
        assert!(root.place("out").is_ok());
        assert_eq!(
            root.real("in/a.js").unwrap(),
            root.real("src/a.js").unwrap()
        );
        // A link to nowhere is no free place.
        fs::remove_dir_all(&other).unwrap();
        assert_eq!(code(root.real("out")), ErrorCode::Outside);
        assert_eq!(code(root.place("out/new")), ErrorCode::Outside);
        // A folder next door whose name starts the same is still outside.
        fs::create_dir_all(all.path().join("project-two")).unwrap();
        assert_eq!(code(root.real("../project-two")), ErrorCode::Outside);
    }

    #[test]
    fn the_folder_of_git_is_left_alone() {
        let all = tempfile::tempdir().unwrap();
        fs::create_dir_all(all.path().join(".git/hooks")).unwrap();
        fs::write(all.path().join(".git/config"), "").unwrap();
        let root = Root::new(all.path()).unwrap();
        for path in [
            ".git",
            ".git/config",
            ".GIT/hooks/pre-commit",
            "a/.git/x",
            ".g\u{200c}it/config",
        ] {
            assert_eq!(code(root.place(path)), ErrorCode::NotAllowed, "{path}");
            assert_eq!(code(root.real(path)), ErrorCode::NotAllowed, "{path}");
        }
        if cfg!(windows) {
            assert_eq!(code(root.place("GIT~1")), ErrorCode::NotAllowed);
            assert_eq!(code(root.real("GIT~1/config")), ErrorCode::NotAllowed);
        }
    }
}
