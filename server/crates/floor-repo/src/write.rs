//! Changes that the person makes by hand: saving, making, moving, throwing away.

use crate::{
    files::{LARGEST, Raw, raw},
    root::{Root, clean},
    text,
};
use floor_core::{
    problem::Result,
    wire::{ApiError, Encoding, EntryKind, ErrorCode, MakeEntry, MoveEntry, SaveFile, Saved},
};
use std::{
    fs,
    io::{self, Write},
    path::Path,
    thread,
    time::Duration,
};
use tempfile::{Builder, NamedTempFile};

/// Where thrown away files go. Tests have their own, so the bin of this computer does not fill up.
pub trait Bin: Send + Sync {
    fn throw(&self, path: &Path) -> std::result::Result<(), String>;
}

/// The bin of this computer. What does not fit in it stays where it is.
pub struct SystemBin;

impl Bin for SystemBin {
    fn throw(&self, path: &Path) -> std::result::Result<(), String> {
        trash::delete(path).map_err(|error| error.to_string())
    }
}

fn taken() -> ApiError {
    ApiError::new(ErrorCode::Exists, "That name is taken.")
}

/// The whole new content next to the old file, on the disk before anything is replaced.
pub(crate) fn beside(path: &Path, bytes: &[u8]) -> Result<NamedTempFile> {
    beside_as(path, bytes, ".floor-six-")
}

/// The same with a beginning for its name by which it is found again when the program was killed before it was in place.
pub(crate) fn beside_as(path: &Path, bytes: &[u8], prefix: &str) -> Result<NamedTempFile> {
    let folder = path
        .parent()
        .ok_or_else(|| ApiError::new(ErrorCode::BadRequest, "That is not a file."))?;
    let mut builder = Builder::new();
    builder.prefix(prefix).suffix(".tmp");
    #[cfg(unix)]
    let anyone = {
        use std::os::unix::fs::PermissionsExt;
        // Less what the settings of the computer take away, as for any new file.
        fs::Permissions::from_mode(0o666)
    };
    #[cfg(unix)]
    builder.permissions(anyone);
    let mut file = builder.tempfile_in(folder)?;
    file.write_all(bytes)?;
    file.as_file().sync_all()?;
    Ok(file)
}

/// On Windows a file cannot be replaced while somebody reads it: a virus scanner, or this program itself. That is over in a moment.
const WAITS: [u64; 4] = [10, 40, 150, 400];

/// `fs::rename` that waits for whoever holds one of the files.
pub fn rename(from: &Path, to: &Path) -> io::Result<()> {
    for wait in WAITS {
        match fs::rename(from, to) {
            Err(error) if error.kind() == io::ErrorKind::PermissionDenied => {
                thread::sleep(Duration::from_millis(wait));
            }
            done => return done,
        }
    }
    fs::rename(from, to)
}

pub(crate) fn replace(mut file: NamedTempFile, path: &Path) -> io::Result<()> {
    for wait in WAITS {
        match file.persist(path) {
            Ok(_) => return Ok(()),
            Err(error) if error.error.kind() == io::ErrorKind::PermissionDenied => {
                file = error.file;
                thread::sleep(Duration::from_millis(wait));
            }
            Err(error) => return Err(error.error),
        }
    }
    file.persist(path).map(drop).map_err(|error| error.error)
}

/// Puts `text` in the file when it still is what the page read. Whoever stops halfway leaves the old file whole.
pub fn save(root: &Root, wanted: &SaveFile) -> Result<Saved> {
    let path = clean(&wanted.path)?;
    let too_large = || ApiError::new(ErrorCode::TooLarge, "The file would be too large to open.");
    let Some(stamp) = &wanted.stamp else {
        let place = root.place(&path)?;
        if fs::symlink_metadata(&place).is_ok() {
            return Err(taken());
        }
        let bytes = text::encode(&text::unify(&wanted.text), &Encoding::Utf8);
        if bytes.len() as u64 > LARGEST {
            return Err(too_large());
        }
        if let Some(folder) = place.parent() {
            fs::create_dir_all(folder)?;
            root.still_inside(folder)?;
        }
        beside(&place, &bytes)?
            .persist_noclobber(&place)
            .map_err(|error| error.error)?;
        return Ok(Saved {
            path,
            stamp: text::stamp(&bytes),
            size: bytes.len() as u64,
        });
    };
    let place = root.real(&path)?;
    let unchanged = || -> Result<Vec<u8>> {
        match raw(&place)? {
            Raw::Bytes(bytes) if text::stamp(&bytes) == *stamp => Ok(bytes),
            _ => Err(ApiError::new(
                ErrorCode::Changed,
                "The file changed after it was read.",
            )),
        }
    };
    let old = unchanged()?;
    let (own, encoding) = text::decode(&old)
        .ok_or_else(|| ApiError::new(ErrorCode::NotText, "That file is not text."))?;
    let bytes = text::encode(&text::restore(&own, &wanted.text), &encoding);
    if bytes.len() as u64 > LARGEST {
        return Err(too_large());
    }
    if bytes != old {
        let rights = fs::metadata(&place)?.permissions();
        if rights.readonly() {
            return Err(ApiError::new(
                ErrorCode::NotAllowed,
                "The file is read-only.",
            ));
        }
        let file = beside(&place, &bytes)?;
        fs::set_permissions(file.path(), rights)?;
        // Once more, because writing takes time and somebody else may have saved.
        unchanged()?;
        root.still_inside(&place)?;
        replace(file, &place)?;
    }
    Ok(Saved {
        path,
        stamp: text::stamp(&bytes),
        size: bytes.len() as u64,
    })
}

/// Gives back the path as the page writes it.
pub fn make(root: &Root, wanted: &MakeEntry) -> Result<String> {
    let place = root.place(&wanted.path)?;
    if fs::symlink_metadata(&place).is_ok() {
        return Err(taken());
    }
    if wanted.kind == EntryKind::Link {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "Links are not made here.",
        ));
    }
    if let Some(folder) = place.parent() {
        fs::create_dir_all(folder)?;
        root.still_inside(folder)?;
    }
    if wanted.kind == EntryKind::Folder {
        fs::create_dir(&place)?;
    } else {
        fs::File::create_new(&place)?;
    }
    clean(&wanted.path)
}

/// Gives back both paths as the page writes them.
pub fn shift(root: &Root, wanted: &MoveEntry) -> Result<[String; 2]> {
    let paths = [clean(&wanted.from)?, clean(&wanted.to)?];
    let (from, to) = (root.place(&paths[0])?, root.place(&paths[1])?);
    fs::symlink_metadata(&from)?;
    if from == to {
        return Ok(paths);
    }
    if to.starts_with(&from) {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "A folder cannot go into itself.",
        ));
    }
    if fs::symlink_metadata(&to).is_ok() {
        // `tax.js` to `Tax.js` is the same file where large and small letters are the same.
        let same = from.parent() == to.parent()
            && paths[0].to_lowercase() == paths[1].to_lowercase()
            && fs::canonicalize(&from)? == fs::canonicalize(&to)?;
        if !same {
            return Err(taken());
        }
    }
    if let Some(folder) = to.parent() {
        fs::create_dir_all(folder)?;
        root.still_inside(folder)?;
    }
    rename(&from, &to)?;
    Ok(paths)
}

/// Gives back the path as the page writes it.
pub fn trash(root: &Root, path: &str, bin: &dyn Bin) -> Result<String> {
    let place = root.place(path)?;
    fs::symlink_metadata(&place)?;
    bin.throw(&place).map_err(|error| {
        ApiError::new(
            ErrorCode::NotAllowed,
            "The bin of this computer did not take it, so it is still there.",
        )
        .with(error)
    })?;
    clean(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{files::read, testing::link_folder, testing::put};
    use std::path::PathBuf;
    use tempfile::TempDir;

    struct Folder(PathBuf);
    impl Bin for Folder {
        fn throw(&self, path: &Path) -> std::result::Result<(), String> {
            let name = path.file_name().unwrap();
            fs::rename(path, self.0.join(name)).map_err(|error| error.to_string())
        }
    }

    fn project() -> (TempDir, Root) {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("dự án");
        put(&dir, "src/tax.js", "export const RATE = 0.1;\n");
        let root = Root::new(&dir).unwrap();
        (all, root)
    }

    #[test]
    fn a_file_that_somebody_reads_is_replaced_all_the_same() {
        let all = tempfile::tempdir().unwrap();
        let file = all.path().join("a.json");
        fs::write(&file, "0").unwrap();
        let done = std::sync::atomic::AtomicBool::new(false);
        let order = std::sync::atomic::Ordering::Relaxed;
        thread::scope(|scope| {
            scope.spawn(|| {
                while !done.load(order) {
                    let _ = fs::read(&file);
                    thread::sleep(Duration::from_micros(200));
                }
            });
            let last = (0..300).find_map(|n| {
                let new = all.path().join("a.new");
                fs::write(&new, n.to_string()).unwrap();
                let first = rename(&new, &file);
                let second = replace(beside(&file, b"x").unwrap(), &file);
                first.and(second).err()
            });
            done.store(true, order);
            assert!(last.is_none(), "{last:?}");
        });
    }

    fn put_back(root: &Root, path: &str, text: &str, stamp: Option<String>) -> Result<Saved> {
        save(
            root,
            &SaveFile {
                path: path.into(),
                text: text.into(),
                stamp,
            },
        )
    }

    #[test]
    fn a_save_keeps_endings_and_encoding_and_never_overwrites_somebody_else() {
        let (_all, root) = project();
        put(
            root.dir(),
            "a.txt",
            text::encode("một\r\nhai\nba\r\n", &Encoding::Utf16le),
        );
        let file = read(&root, "a.txt").unwrap();
        let saved = put_back(
            &root,
            "a.txt",
            "một\nHAI\nba\nbốn\n",
            Some(file.stamp.clone()),
        )
        .unwrap();
        let bytes = fs::read(root.dir().join("a.txt")).unwrap();
        assert_eq!(
            bytes,
            text::encode("một\r\nHAI\nba\r\nbốn\r\n", &Encoding::Utf16le)
        );
        assert_eq!(saved.stamp, read(&root, "a.txt").unwrap().stamp);
        assert_eq!(saved.size, bytes.len() as u64);
        let error = put_back(&root, "a.txt", "mine", Some(file.stamp)).unwrap_err();
        assert_eq!(error.code, ErrorCode::Changed);
        assert_eq!(fs::read(root.dir().join("a.txt")).unwrap(), bytes);
        // Nothing of the way there is left behind.
        assert_eq!(fs::read_dir(root.dir()).unwrap().count(), 2);
    }

    #[test]
    fn a_new_file_never_takes_the_place_of_another() {
        let (_all, root) = project();
        let saved = put_back(&root, "src/deep/new.js", "x\n", None).unwrap();
        assert_eq!((saved.path.as_str(), saved.size), ("src/deep/new.js", 2));
        let codes = [
            ("src/tax.js", None, ErrorCode::Exists),
            ("src", None, ErrorCode::Exists),
            ("gone.js", Some("x".to_string()), ErrorCode::NotFound),
            ("../x.js", None, ErrorCode::Outside),
            (".git/hooks/pre-commit", None, ErrorCode::NotAllowed),
            ("", None, ErrorCode::BadRequest),
        ];
        for (path, stamp, code) in codes {
            assert_eq!(
                put_back(&root, path, "x", stamp).unwrap_err().code,
                code,
                "{path}"
            );
        }
        put(root.dir(), "logo.png", b"\0\x01");
        let stamp = read(&root, "logo.png").unwrap().stamp;
        assert_eq!(
            put_back(&root, "logo.png", "x", Some(stamp))
                .unwrap_err()
                .code,
            ErrorCode::NotText
        );
        let long = "x".repeat(LARGEST as usize + 1);
        assert_eq!(
            put_back(&root, "long", &long, None).unwrap_err().code,
            ErrorCode::TooLarge
        );
    }

    #[test]
    fn a_read_only_file_stays_as_it_is() {
        let (_all, root) = project();
        let file = root.dir().join("src/tax.js");
        let stamp = read(&root, "src/tax.js").unwrap().stamp;
        let free = fs::metadata(&file).unwrap().permissions();
        let mut rights = free.clone();
        rights.set_readonly(true);
        fs::set_permissions(&file, rights).unwrap();
        let error = put_back(&root, "src/tax.js", "x", Some(stamp)).unwrap_err();
        assert_eq!(error.code, ErrorCode::NotAllowed);
        fs::set_permissions(&file, free).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_program_can_still_be_run_after_a_save() {
        use std::os::unix::fs::PermissionsExt;
        let (_all, root) = project();
        let file = root.dir().join("src/tax.js");
        fs::set_permissions(&file, fs::Permissions::from_mode(0o755)).unwrap();
        let stamp = read(&root, "src/tax.js").unwrap().stamp;
        put_back(&root, "src/tax.js", "x", Some(stamp)).unwrap();
        let mode = fs::metadata(&file).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o755);
    }

    #[test]
    fn entries_are_made_moved_and_thrown_away() {
        let (all, root) = project();
        let new = |path: &str, kind| {
            let path = path.into();
            make(&root, &MakeEntry { path, kind })
        };
        new("money", EntryKind::Folder).unwrap();
        new("money/a.js", EntryKind::File).unwrap();
        assert_eq!(
            new("money", EntryKind::File).unwrap_err().code,
            ErrorCode::Exists
        );
        let go = |from: &str, to: &str| {
            let (from, to) = (from.into(), to.into());
            shift(&root, &MoveEntry { from, to })
        };
        go("src/tax.js", "money/tax.js").unwrap();
        go("money/tax.js", "money/Tax.js").unwrap();
        assert_eq!(read(&root, "money/Tax.js").unwrap().size, 25);
        assert_eq!(
            go("money/Tax.js", "money/a.js").unwrap_err().code,
            ErrorCode::Exists
        );
        assert_eq!(
            go("money", "money/in/it").unwrap_err().code,
            ErrorCode::BadRequest
        );
        assert_eq!(go("nope", "x").unwrap_err().code, ErrorCode::NotFound);
        assert_eq!(go("money", "../x").unwrap_err().code, ErrorCode::Outside);

        let bin = Folder(all.path().join("bin"));
        fs::create_dir(&bin.0).unwrap();
        trash(&root, "money", &bin).unwrap();
        assert!(bin.0.join("money/Tax.js").exists());
        assert!(!root.dir().join("money").exists());
        for (path, code) in [
            ("money", ErrorCode::NotFound),
            ("", ErrorCode::BadRequest),
            (".", ErrorCode::BadRequest),
            ("../bin", ErrorCode::Outside),
        ] {
            assert_eq!(trash(&root, path, &bin).unwrap_err().code, code, "{path}");
        }
        // A bin that does not take it changes nothing.
        let full = Folder(all.path().join("no such bin"));
        assert_eq!(
            trash(&root, "src", &full).unwrap_err().code,
            ErrorCode::NotAllowed
        );
        assert!(root.dir().join("src").exists());
    }

    #[test]
    fn throwing_away_a_link_leaves_what_it_points_to() {
        let (all, root) = project();
        put(all.path(), "other/keep", "x");
        link_folder(&all.path().join("other"), &root.dir().join("out"));
        let bin = Folder(all.path().join("bin"));
        fs::create_dir(&bin.0).unwrap();
        trash(&root, "out", &bin).unwrap();
        assert!(all.path().join("other/keep").exists());
        assert!(!root.dir().join("out").exists());
    }
}
