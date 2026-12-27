//! Which tests fail. A project may have red ones before anybody begins, and then "it fails" says nothing about a new
//! change: what counts is whether something fails that did not fail before.

use floor_tools::run::plain;
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

/// More names than this say no more than their number.
const MOST: usize = 2000;
/// Of one line that has no end.
const LONGEST: usize = 10_000;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Red {
    pub names: BTreeSet<String>,
    /// How many the program itself says there are.
    pub count: Option<u32>,
}

/// How the tests ended.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Tests {
    /// Nothing when they did not run.
    pub good: Option<bool>,
    pub red: Red,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Compared {
    /// Nothing fails that did not fail before.
    Fine,
    /// What is new, in words for whoever has to repair it.
    Worse(String),
    /// It failed before and fails now, and the output does not say what.
    Unknown,
}

impl Tests {
    pub fn since(&self, before: &Self) -> Compared {
        match (before.good, self.good) {
            (Some(true), Some(false)) => Compared::Worse(if self.red.names.is_empty() {
                "The tests passed before, and now they fail.".into()
            } else {
                format!(
                    "The tests passed before, and now these fail: {}.",
                    list(self.red.names.iter())
                )
            }),
            (Some(false), Some(false)) => self.red.since(&before.red),
            _ => Compared::Fine,
        }
    }
}

impl Red {
    fn since(&self, before: &Self) -> Compared {
        let new: Vec<&String> = self.names.difference(&before.names).collect();
        if !new.is_empty() {
            return Compared::Worse(format!(
                "Some tests failed before already, but these did not: {}.",
                list(new.into_iter())
            ));
        }
        if let (Some(old), Some(now)) = (before.count, self.count)
            && now > old
        {
            return Compared::Worse(format!("{old} tests failed before, and now it is {now}."));
        }
        if self.names.is_empty() && !before.names.is_empty() {
            // As a rule they do not even start any more.
            return Compared::Worse(
                "Some tests failed before already, but now they do not even say which ones.".into(),
            );
        }
        if self.names.is_empty() && (self.count.is_none() || before.count.is_none()) {
            return Compared::Unknown;
        }
        Compared::Fine
    }
}

/// The first ten, so that a sentence stays one.
pub fn list<'a>(names: impl ExactSizeIterator<Item = &'a String>) -> String {
    let more = names.len().saturating_sub(10);
    let mut text = names
        .take(10)
        .map(|name| format!("\"{name}\""))
        .collect::<Vec<_>>()
        .join(", ");
    if more > 0 {
        text.push_str(&format!(" and {more} more"));
    }
    text
}

/// Reads along while the tests run, because only the start and the end of a long output are kept.
#[derive(Default)]
pub struct Reader {
    waiting: String,
    red: Red,
}

impl Reader {
    pub fn add(&mut self, text: &str) {
        self.waiting.push_str(text);
        while let Some(at) = self.waiting.find('\n') {
            let line: String = self.waiting.drain(..=at).collect();
            self.line(&line);
        }
        if self.waiting.len() > LONGEST {
            self.waiting.clear();
        }
    }

    pub fn end(mut self) -> Red {
        let last = std::mem::take(&mut self.waiting);
        self.line(&last);
        self.red
    }

    fn line(&mut self, line: &str) {
        let line = plain(line);
        let line = line.trim();
        if let Some(name) = failed(line)
            && self.red.names.len() < MOST
        {
            self.red.names.insert(name);
        }
        if let Some(count) = counted(line) {
            // Several programs in a row, such as the crates of cargo, each count for themselves.
            let all = self.red.count.unwrap_or(0).saturating_add(count);
            self.red.count = Some(all);
        }
    }
}

/// Without how long it took, which is different every time.
fn untimed(name: &str) -> &str {
    let name = name.trim();
    let is_time = |text: &str| {
        let number = text.trim_end_matches(['m', 's', ' ']);
        number.len() < text.len()
            && !number.is_empty()
            && number
                .bytes()
                .all(|one| one.is_ascii_digit() || one == b'.')
    };
    if let Some((before, time)) = name
        .strip_suffix(')')
        .and_then(|name| name.rsplit_once('('))
    {
        if is_time(time) {
            return before.trim_end();
        }
    } else if let Some((before, time)) = name.rsplit_once(' ')
        && is_time(time)
    {
        return before.trim_end();
    }
    name
}

/// The name of a test that failed, in the ways of node, tap, cargo, pytest, go, jest and vitest.
fn failed(line: &str) -> Option<String> {
    let after = |start: &str| line.strip_prefix(start);
    let name = if let Some(rest) = after("not ok ") {
        // `not ok 3 - name # TODO` is allowed to fail.
        let (_, name) = rest.split_once(" - ")?;
        let (name, note) = name.split_once(" # ").unwrap_or((name, ""));
        if note.to_uppercase().starts_with("TODO") || note.to_uppercase().starts_with("SKIP") {
            return None;
        }
        name
    } else if let Some(rest) = after("test ") {
        rest.strip_suffix(" ... FAILED")?
    } else if let Some(rest) = after("FAILED ") {
        rest.split(" - ").next()?
    } else if let Some(rest) = after("--- FAIL: ") {
        rest
    } else {
        let marks = ["\u{2716} ", "\u{2715} ", "\u{d7} ", "\u{25cf} "];
        marks.iter().find_map(|mark| line.strip_prefix(mark))?
    };
    let name = untimed(name).replace('\\', "/");
    (!name.is_empty() && name != "failing tests:" && !name.starts_with("Console")).then_some(name)
}

/// What the program says about how many failed.
fn counted(line: &str) -> Option<u32> {
    if let Some(rest) = line
        .strip_prefix("# fail ")
        .or_else(|| line.strip_prefix("\u{2139} fail "))
    {
        return rest.trim().parse().ok();
    }
    let is_sum = line.starts_with("test result:")
        || line.starts_with("Tests ")
        || line.starts_with("Tests:")
        || (line.starts_with('=') && line.ends_with('='));
    if !is_sum {
        return None;
    }
    let (before, _) = line.split_once(" failed")?;
    before.rsplit(' ').next()?.parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn red(text: &str) -> Red {
        let mut reader = Reader::default();
        // In pieces, as a program prints them.
        for one in text.chars() {
            reader.add(&one.to_string());
        }
        reader.end()
    }

    fn names(text: &str) -> Vec<String> {
        red(text).names.into_iter().collect()
    }

    #[test]
    fn the_ways_of_several_programs_are_read() {
        let node = "✔ good (0.5ms)\n\u{1b}[31m✖ tax is rounded (1.25ms)\u{1b}[39m\nℹ pass 1\nℹ fail 1\n\n✖ failing tests:\n\n✖ tax is rounded (1.25ms)\n";
        assert_eq!(names(node), ["tax is rounded"]);
        assert_eq!(red(node).count, Some(1));
        let tap = "ok 1 - a\nnot ok 2 - b # TODO later\n    not ok 3 - c\n# fail 1\n";
        assert_eq!((names(tap), red(tap).count), (vec!["c".into()], Some(1)));
        let cargo = "test a::b ... ok\ntest a::c ... FAILED\ntest result: FAILED. 1 passed; 1 failed; 0 ignored\ntest result: FAILED. 1 passed; 2 failed; 0 ignored\n";
        assert_eq!(
            (names(cargo), red(cargo).count),
            (vec!["a::c".into()], Some(3))
        );
        let pytest = "FAILED tests/test_a.py::test_x - AssertionError: 1 - 2\n=== 1 failed, 2 passed in 0.1s ===";
        assert_eq!(names(pytest), ["tests/test_a.py::test_x"]);
        assert_eq!(red(pytest).count, Some(1));
        assert_eq!(names("--- FAIL: TestTax (0.00s)\nFAIL\n"), ["TestTax"]);
        let jest =
            "  ● shop › adds up\n  ✕ adds up (3 ms)\nTests:       1 failed, 3 passed, 4 total\n";
        assert_eq!((names(jest).len(), red(jest).count), (2, Some(1)));
        assert_eq!(names("everything is fine\n"), [""; 0]);
    }

    #[test]
    fn only_what_is_new_counts() {
        let tests = |good, text: &str| Tests {
            good: Some(good),
            red: red(text),
        };
        let green = tests(true, "");
        let one = tests(false, "✖ a (1ms)\nℹ fail 1\n");
        let worse = |now: &Tests, before: &Tests| matches!(now.since(before), Compared::Worse(_));
        assert!(worse(&one, &green));
        assert_eq!(green.since(&one), Compared::Fine);
        assert_eq!(one.since(&one), Compared::Fine);
        // One is repaired and another one broken: the number alone would not tell.
        let other = tests(false, "✖ b (1ms)\nℹ fail 1\n");
        assert_eq!(
            other.since(&one),
            Compared::Worse("Some tests failed before already, but these did not: \"b\".".into())
        );
        assert!(worse(&tests(false, "✖ a (1ms)\nℹ fail 2\n"), &one));
        assert!(worse(&tests(false, "SyntaxError\n"), &one));
        let silent = tests(false, "it broke\n");
        assert_eq!(silent.since(&silent), Compared::Unknown);
        assert_eq!(Tests::default().since(&one), Compared::Fine);
    }
}
