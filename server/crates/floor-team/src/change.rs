//! A few lines of an open file, changed by one question to a model. Nothing is written and nothing is run: the person
//! gets the new lines and decides.

use crate::{
    Team,
    agent::{as_data, new_mark},
    budget::Budget,
    live::now,
    practice,
};
use floor_core::{
    problem::Result,
    store::Store,
    wire::{ApiError, ChangeLines, ChangedLines, ErrorCode, Role},
};
use floor_model::{Asked, Count, End, Maker, Message, Part, Piece, Question, Tool, ask};
use floor_repo::{files, root::Root};
use floor_tools::{
    read::allowed,
    redact::{Secrets, has_sign},
};
use serde_json::json;
use std::{sync::Arc, time::Duration};
use tokio::sync::watch;

const PROMPT: &str = include_str!("../prompts/change.md");
/// Of the wish, in letters.
const LONGEST_WISH: usize = 5_000;
/// Of the chosen lines, in bytes. More than this is a job for the team.
const MOST: usize = 40_000;
/// Lines before and after the chosen ones that go along, and how many bytes of them.
const AROUND: usize = 150;
const MOST_AROUND: usize = 16_000;
/// Tokens of the answer.
const LONGEST: u32 = 16_000;
const PATIENCE: Duration = Duration::from_secs(180);

fn wrong(why: &str) -> ApiError {
    ApiError::new(ErrorCode::BadRequest, why)
}

/// Writes the bill, also when nobody waits for the answer any more: what was written until then is paid for.
struct Bill {
    store: Arc<Store>,
    maker: Arc<dyn Maker>,
    model: String,
    count: Count,
}

impl Drop for Bill {
    fn drop(&mut self) {
        if self.count != Count::default() {
            let cost = self.count.spend(self.maker.price(&self.model, &self.count));
            // Nobody is left to hear about it. The next question looks at the limit again.
            let _ = self.store.pay_aside(&self.model, &cost, now());
        }
    }
}

/// A question that may be asked.
pub struct Change {
    question: Question,
    bill: Bill,
}

/// With a limit, a model without a price cannot be asked: afterwards nobody could tell what it cost.
fn may_spend(budget: &Budget, maker: &dyn Maker, model: &str) -> Result<()> {
    if budget.most()?.is_some() && maker.price(model, &Count::default()).is_none() {
        return Err(ApiError::new(
            ErrorCode::Budget,
            "Nobody knows the price of this model, so the limit cannot be kept. Write its price in the settings, 0 when it is free, or take the limit away.",
        ));
    }
    budget.may_spend()
}

/// The lines around, no more than fit. `near` are the ones next to the chosen lines first.
fn around<'a>(near: impl Iterator<Item = &'a str>) -> Vec<&'a str> {
    let mut size = 0;
    near.take(AROUND)
        .take_while(|line| {
            size += line.len() + 1;
            size <= MOST_AROUND
        })
        .collect()
}

/// What the model gets to read.
fn words(project: &Root, wanted: &ChangeLines) -> Result<String> {
    let path = allowed(project, &wanted.path, &[])?;
    let (from, to) = (wanted.from as usize, wanted.to as usize);
    let count = wanted.text.split('\n').count();
    if from == 0 || from > to || to > count {
        return Err(wrong("There are no such lines."));
    }
    let wish = wanted.wish.trim();
    if wish.is_empty() {
        return Err(wrong("Say what should change."));
    }
    if wish.chars().count() > LONGEST_WISH || wanted.text.len() as u64 > files::LARGEST {
        return Err(ApiError::new(ErrorCode::TooLarge, "That is too long."));
    }
    let secrets = Secrets::of(&[project.dir()]);
    let hidden = secrets.hide(&wanted.text);
    let chosen = |text: &str| {
        let lines = text.split('\n').skip(from - 1).take(to - from + 1);
        lines.collect::<Vec<_>>().join("\n")
    };
    let mine = chosen(&wanted.text);
    if mine.len() > MOST {
        return Err(ApiError::new(
            ErrorCode::TooLarge,
            "These are too many lines at once. Give them to the team as a job.",
        ));
    }
    // A key of several lines moves all the others, so then nobody knows any more which ones were chosen.
    if hidden.split('\n').count() != count || chosen(&hidden) != mine {
        return Err(ApiError::new(
            ErrorCode::NotAllowed,
            "There is a key or a password in it, and no model gets to see that.",
        ));
    }
    let lines: Vec<&str> = hidden.split('\n').collect();
    let mut before = around(lines[..from - 1].iter().rev().copied());
    before.reverse();
    let after = around(lines[to..].iter().copied());
    let mark = new_mark();
    let mut all = String::new();
    for (what, text) in [
        ("The lines before, only to read", before.join("\n")),
        ("The chosen lines", mine),
        ("The lines after, only to read", after.join("\n")),
    ] {
        if !text.is_empty() {
            all.push_str(&format!("{what}:\n{}\n\n", as_data(&mark, &path, &text)));
        }
    }
    Ok(format!("{all}The wish: {}", secrets.hide(wish)))
}

impl Team {
    /// Everything that can be said without a model. The practice rule is the same as for jobs.
    pub fn change(&self, project: &Root, wanted: &ChangeLines) -> Result<Change> {
        practice::check(project, self.data())?;
        self.makers().any()?;
        let mates = self.crew()?.mates;
        let coder = mates.into_iter().find(|mate| mate.role == Role::Coder);
        let model = coder.map_or_else(|| self.makers().roles().coder, |mate| mate.model);
        let maker: Arc<dyn Maker> = self.makers().of(&model)?;
        may_spend(self.budget(), maker.as_ref(), &model)?;
        let mark = new_mark();
        Ok(Change {
            question: Question {
                // One of its own for every question, so that a script begins at its top.
                thread: format!("{mark}/change"),
                model: model.clone(),
                system: PROMPT.into(),
                tools: vec![Tool {
                    name: "replace".into(),
                    about: "Puts these lines where the chosen ones are.".into(),
                    input: json!({"type": "object", "properties": {"lines": {"type": "string", "description": "The new lines, as they should stand in the file. Empty to take the chosen ones out."}}, "required": ["lines"]}),
                }],
                messages: vec![Message::us(words(project, wanted)?)],
                most: LONGEST,
            },
            bill: Bill {
                store: self.store().clone(),
                maker,
                model,
                count: Count::default(),
            },
        })
    }
}

impl Change {
    /// Dropping this hangs up.
    pub async fn go(self, mut stop: watch::Receiver<bool>) -> Result<ChangedLines> {
        let Self { question, mut bill } = self;
        let maker = bill.maker.clone();
        let mut hear = |piece| {
            if let Piece::Count(count) = piece {
                bill.count = count;
            }
        };
        let asked = ask(maker.as_ref(), &question, &mut stop, &mut hear);
        let late = || ApiError::new(ErrorCode::Offline, "The maker did not answer in time.");
        let asked = tokio::time::timeout(PATIENCE, asked).await;
        let (asked, count) = asked.map_err(|_| late())?;
        bill.count = count;
        let reply = match asked {
            Asked::Reply(reply) => reply,
            Asked::Failed(error) => return Err(error),
            Asked::Stopped => return Err(late()),
        };
        if reply.end == End::Cut {
            return Err(ApiError::new(
                ErrorCode::TooLarge,
                "The answer was too long, so its end is missing. Choose fewer lines.",
            ));
        }
        let lines = reply.parts.iter().find_map(|part| match part {
            Part::Call { tool, input, .. } if tool == "replace" => input["lines"].as_str(),
            _ => None,
        });
        let text = lines.map(|lines| {
            let lines = lines.replace("\r\n", "\n");
            lines.strip_suffix('\n').unwrap_or(&lines).to_owned()
        });
        // A real key would be lost.
        if text.as_deref().is_some_and(has_sign) {
            return Err(ApiError::new(
                ErrorCode::NotAllowed,
                "The answer has a sign for a hidden key in it.",
            ));
        }
        Ok(ChangedLines {
            said: reply.text(),
            text,
            model: bill.model.clone(),
            spend: count.spend(maker.price(&bill.model, &count)),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn a_model_reads_the_lines_and_no_key() {
        let all = tempfile::tempdir().unwrap();
        fs::write(all.path().join("a.js"), "x").unwrap();
        fs::write(all.path().join(".env"), "TOKEN=abc123def456ghi789\n").unwrap();
        let root = Root::new(all.path()).unwrap();
        let mut wanted = ChangeLines {
            path: "a.js".into(),
            text: "one\nconst t = \"abc123def456ghi789\";\nthree\nfour\n".into(),
            from: 3,
            to: 3,
            wish: "Say it louder".into(),
        };
        let text = words(&root, &wanted).unwrap();
        assert!(text.contains("The chosen lines:\n") && text.contains("\nthree\n"));
        assert!(text.ends_with("The wish: Say it louder"), "{text}");
        assert!(text.contains("[hidden") && !text.contains("abc123def456ghi789"));
        wanted.from = 2;
        let code = |wanted: &ChangeLines| words(&root, wanted).unwrap_err().code;
        assert_eq!(code(&wanted), ErrorCode::NotAllowed);
        (wanted.from, wanted.to) = (4, 9);
        assert_eq!(code(&wanted), ErrorCode::BadRequest);
        (wanted.from, wanted.to) = (1, 1);
        wanted.path = ".env".into();
        assert_eq!(code(&wanted), ErrorCode::NotAllowed);
        wanted.path = "../a.js".into();
        assert_eq!(code(&wanted), ErrorCode::Outside);
    }

    #[test]
    fn only_the_nearest_lines_go_along() {
        let far = "x".repeat(MOST_AROUND);
        assert_eq!(around(["near", &far, "farther"].into_iter()), ["near"]);
        assert_eq!(around(std::iter::repeat_n("a", 1000)).len(), AROUND);
    }
}
