//! Until agents are also kept from the network and the lock was looked over, they only work on copies of the sample
//! project. This makes such a copy, and knows one when it sees it.

use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use floor_repo::{git, root::Root};
use std::{
    fs, io,
    path::{Path, PathBuf},
};

/// The name in `package.json` of the sample.
const NAME: &str = "corner-shop";

macro_rules! sample {
    ($($path:literal)*) => {
        /// The sample of the repository, inside the program.
        const SAMPLE: &[(&str, &str)] = &[$((
            $path,
            include_str!(concat!("../../../../test/sample-repo/", $path)),
        )),*];
    };
}

sample! {
    ".gitignore" "README.md" "package.json" "docs/supplier-notes.md"
    "src/cart.js" "src/coupons.js" "src/main.js" "src/money.js" "src/receipt.js" "src/tax.js"
    "test/cart.test.js" "test/money.test.js" "test/tax.test.js"
}

/// A new copy in our data folder, with a repository of its own. Earlier copies stay.
pub fn make(data: &Path) -> Result<PathBuf> {
    let all = data.join("practice");
    fs::create_dir_all(&all)?;
    for n in 1..10_000 {
        let dir = all.join(format!("{NAME}-{n}"));
        match fs::create_dir(&dir) {
            Err(error) if error.kind() == io::ErrorKind::AlreadyExists => continue,
            made => made?,
        }
        for (path, text) in SAMPLE {
            let file = dir.join(path);
            if let Some(folder) = file.parent() {
                fs::create_dir_all(folder)?;
            }
            fs::write(file, text.replace("\r\n", "\n"))?;
        }
        git::begin(&dir, "Open the corner shop")?;
        return Ok(dir);
    }
    Err(ApiError::new(
        ErrorCode::Exists,
        "There are too many practice copies.",
    ))
}

/// The copies in our data folder, without the ones in `keep`.
pub fn old(data: &Path, keep: &[PathBuf]) -> Vec<PathBuf> {
    let keep: Vec<_> = keep.iter().filter_map(|one| Root::new(one).ok()).collect();
    let Ok(all) = fs::read_dir(data.join("practice")) else {
        return Vec::new();
    };
    all.flatten()
        // A link to somewhere else is no folder here.
        .filter(|entry| entry.file_type().is_ok_and(|kind| kind.is_dir()))
        .filter(|entry| {
            let name = entry.file_name();
            let n = name
                .to_str()
                .and_then(|name| name.strip_prefix(NAME)?.strip_prefix('-'));
            n.is_some_and(|n| n.parse::<u32>().is_ok())
        })
        .map(|entry| entry.path())
        .filter(|path| {
            Root::new(path).is_ok_and(|root| keep.iter().all(|one| one.dir() != root.dir()))
        })
        .collect()
}

/// Whether agents may work here. All of these have to be true:
/// - the folder is really inside the temporary folder of this computer or the `practice` folder of our data folder,
/// - it is the top of a repository of its own, so nothing around it is shared,
/// - that repository knows no other computer it could send something to,
/// - its `package.json` has the name of the sample.
pub fn check(root: &Root, data: &Path) -> Result<()> {
    let refuse = |why: &str| {
        Err(ApiError::new(
            ErrorCode::NotAllowed,
            "Agents only work on practice copies of the sample project for now. Start the server with --practice to get one.",
        )
        .with(why))
    };
    let homes = [std::env::temp_dir(), data.join("practice")];
    let ours = homes
        .iter()
        .filter_map(|home| Root::new(home).ok())
        .any(|home| root.dir() != home.dir() && root.dir().starts_with(home.dir()));
    if !ours {
        return refuse("The folder is not in a temporary folder and not in the practice folder.");
    }
    if !root.dir().join(".git").is_dir() {
        return refuse("The folder has no repository of its own.");
    }
    // With this file in it, the history and the branches are those of another repository.
    if root.dir().join(".git/commondir").exists() {
        return refuse("The repository is part of another one.");
    }
    let config = fs::read_to_string(root.dir().join(".git/config"))?.to_lowercase();
    if config.contains("[remote") || config.contains("[include") {
        return refuse("The repository is connected to another one.");
    }
    let package = fs::read_to_string(root.dir().join("package.json")).unwrap_or_default();
    let package: serde_json::Value = serde_json::from_str(&package).unwrap_or_default();
    if package["name"] != NAME {
        return refuse("It is not the sample project.");
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_program_carries_the_whole_sample() {
        fn walk(dir: &Path, top: &Path, all: &mut Vec<String>) {
            for entry in fs::read_dir(dir).unwrap() {
                let path = entry.unwrap().path();
                if path.is_dir() {
                    walk(&path, top, all);
                } else {
                    let path = path.strip_prefix(top).unwrap().to_string_lossy();
                    all.push(path.replace('\\', "/"));
                }
            }
        }
        let top = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../test/sample-repo");
        let mut there = Vec::new();
        walk(&top, &top, &mut there);
        let mut ours: Vec<_> = SAMPLE.iter().map(|(path, _)| (*path).to_owned()).collect();
        there.sort();
        ours.sort();
        assert_eq!(ours, there);
    }

    #[test]
    fn only_our_own_copies_are_old() {
        let all = tempfile::tempdir().unwrap();
        let data = all.path();
        assert!(old(data, &[]).is_empty());
        let (first, second) = (make(data).unwrap(), make(data).unwrap());
        for other in ["mine", "corner-shop-mine", "corner-shop"] {
            fs::create_dir(data.join("practice").join(other)).unwrap();
        }
        assert_eq!(old(data, &[]).len(), 2);
        assert_eq!(old(data, &[second]), [first]);
    }

    #[test]
    fn only_a_copy_that_stands_alone_is_practice() {
        let all = tempfile::tempdir().unwrap();
        let data = all.path().join("data");
        let copy = make(&data).unwrap();
        let root = Root::new(&copy).unwrap();
        check(&root, &data).unwrap();
        assert_ne!(make(&data).unwrap(), copy);
        assert_eq!(git::status(&root).unwrap().files.len(), 0);

        // The sample itself is part of a real repository.
        let real = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../test/sample-repo");
        let refused = |root: &Root| check(root, &data).unwrap_err().code == ErrorCode::NotAllowed;
        assert!(refused(&Root::new(&real).unwrap()));
        assert!(refused(&Root::new(&copy.join("src")).unwrap()));
        let config = fs::read_to_string(copy.join(".git/config")).unwrap();
        fs::write(
            copy.join(".git/config"),
            format!("{config}[remote \"origin\"]\nurl = x\n"),
        )
        .unwrap();
        assert!(refused(&root));
        fs::write(copy.join(".git/config"), config).unwrap();
        fs::write(copy.join(".git/commondir"), "../../real/.git").unwrap();
        assert!(refused(&root));
        fs::remove_file(copy.join(".git/commondir")).unwrap();
        check(&root, &data).unwrap();
        fs::write(copy.join("package.json"), r#"{"name":"my-shop"}"#).unwrap();
        assert!(refused(&root));
    }
}
