//! What an agent may look at in its folder. Long answers are cut, and say how to go on.

use crate::{policy::is_secret, redact::cut_end};
use floor_core::{
    problem::Result,
    wire::{ApiError, EntryKind, ErrorCode, FileState},
};
use floor_repo::{
    files::{self, LONGEST_LINE, Search},
    root::{Root, clean},
};

const LINES: usize = 400;
const ENTRIES: usize = 200;
const HITS: usize = 80;
/// Of one answer, in bytes.
const LARGEST: usize = 32 * 1024;
/// Of one line. A file that a program made may be a single line.
const LONGEST: usize = 1000;

fn keys() -> ApiError {
    ApiError::new(
        ErrorCode::NotAllowed,
        "That file may hold keys, so agents do not read it.",
    )
}

/// Also under the name that a link leads to.
pub fn allowed(root: &Root, path: &str, shown: &[String]) -> Result<String> {
    let path = clean(path)?;
    if shown.contains(&path) {
        return Ok(path);
    }
    let real = root.real(&path)?;
    let real = real.strip_prefix(root.dir()).unwrap_or(&real);
    if is_secret(&path) || is_secret(&real.to_string_lossy()) {
        return Err(keys());
    }
    Ok(path)
}

fn short(line: &str) -> String {
    match line.char_indices().nth(LONGEST) {
        Some((at, _)) => format!("{} [this line goes on]", cut_end(&line[..at])),
        None => line.into(),
    }
}

/// One folder. `from` counts from 1.
pub fn list(root: &Root, path: &str, from: usize) -> Result<String> {
    let tree = files::tree(root, path)?;
    let from = from.max(1);
    let count = tree.entries.len();
    let mut out = String::new();
    for entry in tree.entries.iter().skip(from - 1).take(ENTRIES) {
        match entry.kind {
            EntryKind::Folder => out.push_str(&format!("{}/\n", entry.path)),
            EntryKind::Link => out.push_str(&format!("{} (link)\n", entry.path)),
            EntryKind::File => out.push_str(&format!("{} ({} bytes)\n", entry.path, entry.size)),
        }
    }
    let last = from - 1 + ENTRIES;
    if count == 0 {
        out.push_str("This folder is empty.\n");
    } else if last < count {
        out.push_str(&format!(
            "[Entries {from} to {last} of {count}. Go on with from: {}.]\n",
            last + 1
        ));
    }
    Ok(out)
}

/// Some lines of a file with their numbers. `from` counts from 1. `shown` are files that the person allowed although they
/// may hold keys.
pub fn read(
    root: &Root,
    path: &str,
    from: usize,
    count: usize,
    shown: &[String],
) -> Result<String> {
    let path = allowed(root, path, shown)?;
    let file = files::read(root, &path)?;
    let text = match (file.state, file.text) {
        (FileState::Text, Some(text)) => text,
        (FileState::TooLarge, _) => {
            return Err(ApiError::new(
                ErrorCode::TooLarge,
                "The file is larger than 5 MB. Search in it instead.",
            ));
        }
        _ => return Err(ApiError::new(ErrorCode::NotText, "That file is not text.")),
    };
    if text.is_empty() {
        return Ok("This file is empty.\n".into());
    }
    let lines: Vec<&str> = text
        .strip_suffix('\n')
        .unwrap_or(&text)
        .split('\n')
        .collect();
    let from = from.max(1);
    if from > lines.len() {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            format!("The file has only {} lines.", lines.len()),
        ));
    }
    let mut out = String::new();
    let mut last = from - 1;
    for (n, line) in lines
        .iter()
        .enumerate()
        .skip(from - 1)
        .take(count.clamp(1, LINES))
    {
        if out.len() > LARGEST {
            break;
        }
        out.push_str(&format!("{}\t{}\n", n + 1, short(line)));
        last = n + 1;
    }
    if last < lines.len() {
        out.push_str(&format!(
            "[Lines {from} to {last} of {}. Read on with from: {}.]\n",
            lines.len(),
            last + 1
        ));
    }
    Ok(out)
}

/// Places in all files, best to be read with `read` afterwards. `from` counts from 1.
pub fn search(root: &Root, words: &str, regex: bool, from: usize) -> Result<String> {
    if words.trim().is_empty() {
        return Err(ApiError::new(
            ErrorCode::BadRequest,
            "Search for something.",
        ));
    }
    let wanted = Search {
        words: words.into(),
        regex,
        ..Search::default()
    };
    let found = files::search(root, &wanted)?;
    let hits: Vec<_> = found
        .hits
        .iter()
        .filter(|hit| !is_secret(&hit.path))
        .collect();
    if hits.is_empty() {
        return Ok("Nothing was found.\n".into());
    }
    let from = from.max(1);
    let mut out = String::new();
    let mut last = from - 1;
    for (n, hit) in hits.iter().enumerate().skip(from - 1).take(HITS) {
        if out.len() > LARGEST {
            break;
        }
        // A longer line comes without its end.
        let whole = hit.text.chars().count() < LONGEST_LINE;
        let text = if whole { &hit.text } else { cut_end(&hit.text) };
        out.push_str(&format!("{}:{}: {}\n", hit.path, hit.line, text.trim()));
        last = n + 1;
    }
    if last < hits.len() || found.cut {
        let more = if found.cut { "more than " } else { "" };
        out.push_str(&format!(
            "[Places {from} to {last} of {more}{}. Go on with from: {}, or search for something rarer.]\n",
            hits.len(),
            last + 1
        ));
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    fn project() -> (TempDir, Root) {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("floor");
        fs::create_dir_all(dir.join("many")).unwrap();
        for n in 0..450 {
            fs::write(dir.join(format!("many/{n:03}.txt")), "needle\r\n").unwrap();
        }
        let long: String = (1..=1000).map(|n| format!("line {n}\n")).collect();
        fs::write(dir.join("long.txt"), long).unwrap();
        fs::write(dir.join("wide.txt"), "ẩ".repeat(5000)).unwrap();
        // A key right where lines are cut.
        for (name, before) in [("cut400.js", 370), ("cut1000.js", 970)] {
            let text = format!(
                "begin {}\"quiet-as-a-mouse-in-the-attic\"",
                "x ".repeat(before / 2)
            );
            fs::write(dir.join(name), text).unwrap();
        }
        fs::write(dir.join(".env"), "needle KEY=1\n").unwrap();
        fs::write(all.path().join("out.txt"), "needle").unwrap();
        let root = Root::new(&dir).unwrap();
        (all, root)
    }

    /// Follows what an answer says until there is nothing more.
    fn follow(ask: impl Fn(usize) -> String) -> (Vec<String>, usize) {
        let (mut lines, mut from, mut asked) = (Vec::new(), 1, 0);
        loop {
            let text = ask(from);
            asked += 1;
            let (notes, more): (Vec<&str>, Vec<&str>) =
                text.lines().partition(|line| line.starts_with('['));
            lines.extend(more.into_iter().map(str::to_owned));
            let Some(note) = notes.first() else {
                return (lines, asked);
            };
            let (_, next) = note.split_once("from: ").unwrap();
            from = next
                .split(|one: char| !one.is_ascii_digit())
                .next()
                .unwrap()
                .parse()
                .unwrap();
        }
    }

    #[test]
    fn whoever_goes_on_gets_everything_once() {
        let (_all, root) = project();
        let (lines, asked) = follow(|from| read(&root, "long.txt", from, 400, &[]).unwrap());
        assert_eq!((lines.len(), asked), (1000, 3));
        assert_eq!(lines[999], "1000\tline 1000");
        let (lines, asked) = follow(|from| list(&root, "many", from).unwrap());
        assert_eq!((lines.len(), asked), (450, 3));
        let (lines, _) = follow(|from| search(&root, "needle", false, from).unwrap());
        assert_eq!(lines.len(), 450);
        assert_eq!(lines[449], "many/449.txt:1: needle");
        assert!(
            read(&root, "wide.txt", 1, 1, &[])
                .unwrap()
                .ends_with("goes on]\n")
        );
    }

    #[test]
    fn keys_and_everything_outside_stay_unread() {
        let (_all, root) = project();
        for (path, code) in [
            (".env", ErrorCode::NotAllowed),
            ("./.env", ErrorCode::NotAllowed),
            ("../out.txt", ErrorCode::Outside),
            (".git/config", ErrorCode::NotAllowed),
            ("nothing.txt", ErrorCode::NotFound),
        ] {
            assert_eq!(
                read(&root, path, 1, 10, &[]).unwrap_err().code,
                code,
                "{path}"
            );
        }
        assert!(!search(&root, "KEY", false, 1).unwrap().contains("KEY"));
        let found = search(&root, "begin", false, 1).unwrap();
        assert!(
            found.contains("cut400.js:1: begin x") && !found.contains("quiet"),
            "{found}"
        );
        let line = read(&root, "cut1000.js", 1, 1, &[]).unwrap();
        assert!(
            line.contains("goes on") && !line.contains("quiet"),
            "{line}"
        );
        assert!(read(&root, "long.txt", 5000, 10, &[]).is_err());
        let shown = [".env".to_owned()];
        assert!(read(&root, ".env", 1, 10, &shown).unwrap().contains("KEY"));
    }
}
