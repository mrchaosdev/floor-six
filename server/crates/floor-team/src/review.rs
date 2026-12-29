//! Somebody else looks at the work of a coder: in a copy of their own, without hearing how it was meant.

use crate::{
    agent::{Kit, Outcome, Talk, as_data},
    failures::{Compared, Tests, list},
    live::{CHECKER, Going, Halt, Live},
};
use floor_core::wire::{
    ApiError, Diff, ErrorCode, EventBody, LineKind, PlanPart, Review, ReviewNote,
};
use floor_repo::{
    accept::made,
    root::Root,
    worktree::{Floor, Start},
};
use floor_tools::policy::is_secret;
use serde::Deserialize;
use serde_json::Value;

const PROMPT: &str = include_str!("../prompts/checker.md");
/// Of a change that goes along with the question. The rest can be read in the files.
const LONGEST: usize = 60_000;

#[derive(Deserialize)]
struct Verdict {
    passed: bool,
    #[serde(default)]
    notes: Vec<VerdictNote>,
}

#[derive(Deserialize)]
struct VerdictNote {
    path: Option<String>,
    line: Option<u32>,
    text: String,
}

fn read(input: &Value) -> Result<Verdict, ApiError> {
    serde_json::from_value(input.clone()).map_err(|error| {
        ApiError::new(ErrorCode::BadRequest, "The verdict cannot be read.").with(error)
    })
}

pub fn as_text(diff: &Diff) -> String {
    let mut out = String::new();
    for file in &diff.files {
        out.push_str(&format!("=== {}\n", file.path));
        if [Some(&file.path), file.from.as_ref()]
            .into_iter()
            .flatten()
            .any(|path| is_secret(path))
        {
            out.push_str("(may hold keys, so it is not shown)\n");
            continue;
        }
        if file.binary {
            out.push_str("(not text)\n");
        }
        'file: for hunk in &file.hunks {
            out.push_str(&format!("@@ line {}\n", hunk.new_start));
            for line in &hunk.lines {
                let sign = match line.kind {
                    LineKind::Same => ' ',
                    LineKind::Add => '+',
                    LineKind::Del => '-',
                };
                out.push_str(&format!("{sign}{}\n", line.text));
                // One file alone can be megabytes.
                if out.len() > LONGEST {
                    break 'file;
                }
            }
        }
        if out.len() > LONGEST {
            out.push_str("\n[There is more. Read the files.]\n");
            break;
        }
    }
    if out.is_empty() {
        out.push_str("Nothing was changed.\n");
    }
    out
}

pub fn notes_text(notes: &[ReviewNote]) -> String {
    notes
        .iter()
        .map(|note| match (&note.path, note.line) {
            (Some(path), Some(line)) => format!("- {path}:{line}: {}\n", note.text),
            (Some(path), None) => format!("- {path}: {}\n", note.text),
            _ => format!("- {}\n", note.text),
        })
        .collect()
}

/// `tests` is how the tests ended before this part began. `before` is what was found the last time.
pub fn review(
    live: &Live,
    part: &PlanPart,
    work: &Floor,
    round: u32,
    before: &[ReviewNote],
    tests: &Tests,
) -> Going<Review> {
    let changes = made(&live.floors, work)?.shown();
    let start = Start::at(work, &live.floors.snapshot(work)?)?;
    let floor = live.floors.make(&start, &live.id, CHECKER)?;
    live.has_part(CHECKER, &part.id);
    let judged = judge(live, part, &floor, &changes, before, tests);
    // The next start cleans up what does not go now.
    let _ = live.floors.remove(&floor);
    let verdict = judged?;
    let review = Review {
        part: part.id.clone(),
        round,
        passed: verdict.passed,
        notes: verdict
            .notes
            .into_iter()
            .map(|note| ReviewNote {
                path: note.path,
                line: note.line,
                text: note.text,
            })
            .collect(),
    };
    let body = EventBody::Review {
        review: review.clone(),
    };
    live.tell(Some(CHECKER), body);
    Ok(review)
}

fn judge(
    live: &Live,
    part: &PlanPart,
    floor: &Floor,
    changes: &Diff,
    before: &[ReviewNote],
    was: &Tests,
) -> Going<Verdict> {
    let kit = Kit::Check(Root::new(&live.floors.folder(floor))?);
    let thread = format!("checker:{}", part.id);
    let mut talk = Talk::new(live, CHECKER, &thread, PROMPT, kit);
    let mut words = format!(
        "The whole job, in the words of the person:\n{}\n\nThe part to check: {}\n{}\nIt is done when: {}\n",
        live.job().text,
        part.title,
        part.brief,
        part.done
    );
    if let Some(test) = &live.test {
        words.push_str(&format!("\nThe tests run with: {test}\n"));
        if was.good == Some(false) {
            words.push_str("They did not all pass before this part began. Other parts of the job may repair that, so look at which ones fail.\n");
            if !was.red.names.is_empty() {
                let names = list(was.red.names.iter());
                let names = as_data(talk.mark(), "tests", &names);
                words.push_str(&format!("These failed before:\n{names}\n"));
            }
        }
    }
    words.push_str(&talk.guide());
    if !before.is_empty() {
        words.push_str(&format!(
            "\nThis came back after an earlier check, which found:\n{}",
            notes_text(before)
        ));
    }
    words.push_str(&format!(
        "\nThis was changed:\n{}",
        as_data(talk.mark(), "changes", &as_text(changes))
    ));
    let handed = talk.go(&words, &|input, tests| {
        let verdict = read(input)?;
        let wrong = |why: String| Err(ApiError::new(ErrorCode::BadRequest, why));
        if !verdict.passed && verdict.notes.is_empty() {
            return wrong("Say in a note what is wrong.".into());
        }
        if let (true, Some(test)) = (verdict.passed, &live.test) {
            // Whoever says that it is good has seen it.
            if tests.good.is_none() {
                return wrong(format!("Run the tests yourself first: {test}"));
            }
            if let Compared::Worse(why) = tests.since(was) {
                return wrong(format!("{why} That cannot be right."));
            }
        }
        Ok(())
    })?;
    match handed {
        Outcome::Handed(input) => Ok(read(&input)?),
        Outcome::Said(_) => Err(Halt::Stopped),
    }
}
