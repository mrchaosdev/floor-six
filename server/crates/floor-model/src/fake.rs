//! A maker that reads its answers from a script. It costs nothing, needs no network and always says the same, so a
//! whole job can be played on a computer that has no key.

use crate::{Count, End, Hear, Maker, Part, Piece, Question, Reply};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use futures_util::future::BoxFuture;
use serde::Deserialize;
use serde_json::Value;
use std::{
    collections::HashMap,
    sync::{Mutex, PoisonError},
    time::Duration,
};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Script {
    /// Milliseconds that every answer takes, when it does not say so itself.
    #[serde(default)]
    pub wait: u64,
    /// Dollars for a million tokens, to try out a limit. Nothing is really paid.
    #[serde(default)]
    pub price: f64,
    /// By thread, such as `lead`, `coder:tax` or `checker:tax`, or by role alone. Each job starts from the top.
    pub turns: HashMap<String, Vec<Turn>>,
}

/// One answer.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Turn {
    #[serde(default)]
    pub say: String,
    #[serde(default)]
    pub calls: Vec<Call>,
    #[serde(default)]
    pub wait: Option<u64>,
    /// Fails with this code instead, such as `offline`.
    #[serde(default)]
    pub fail: Option<ErrorCode>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Call {
    pub tool: String,
    #[serde(default)]
    pub input: Value,
}

pub struct Fake {
    script: Script,
    /// How far each thread is.
    at: Mutex<HashMap<String, usize>>,
}

impl Fake {
    pub fn new(script: Script) -> Self {
        Self {
            script,
            at: Mutex::default(),
        }
    }

    pub fn read(json: &str) -> Result<Self> {
        let script = serde_json::from_str(json).map_err(|error| {
            ApiError::new(ErrorCode::BadRequest, "The script cannot be read.").with(error)
        })?;
        Ok(Self::new(script))
    }

    /// Without another answer in the script it has nothing more to say.
    fn next(&self, thread: &str) -> (Turn, usize) {
        let mut at = self.at.lock().unwrap_or_else(PoisonError::into_inner);
        let at = at.entry(thread.to_owned()).or_default();
        let name = thread.split_once('/').map_or(thread, |(_, name)| name);
        let role = name.split(':').next().unwrap_or(name);
        let turns = &self.script.turns;
        // `j2/lead` is only for the second job.
        let turn = turns
            .get(thread)
            .or_else(|| turns.get(name))
            .or_else(|| turns.get(role))
            .and_then(|turns| turns.get(*at))
            .cloned();
        *at += 1;
        let turn = turn.unwrap_or_else(|| Turn {
            say: "Done.".into(),
            ..Turn::default()
        });
        (turn, *at)
    }
}

/// About four letters make a token.
fn tokens(letters: usize) -> u64 {
    letters.div_ceil(4) as u64
}

impl Maker for Fake {
    fn name(&self) -> &str {
        "fake"
    }

    fn ask<'a>(&'a self, question: &'a Question, hear: Hear<'a>) -> BoxFuture<'a, Result<Reply>> {
        Box::pin(async move {
            let (turn, n) = self.next(&question.thread);
            let read = question.messages.iter().flat_map(|one| &one.parts);
            let read: usize = read
                .map(|part| match part {
                    Part::Text(text) | Part::Result { text, .. } => text.len(),
                    Part::Call { input, .. } | Part::Own(input) => input.to_string().len(),
                })
                .sum();
            let mut count = Count {
                input: tokens(question.system.len() + read),
                ..Count::default()
            };
            hear(Piece::Count(count));
            let words: Vec<&str> = turn.say.split_inclusive(' ').collect();
            let wait = turn.wait.unwrap_or(self.script.wait);
            let pause = Duration::from_millis(wait) / (words.len() as u32 + 1);
            tokio::time::sleep(pause).await;
            if let Some(code) = turn.fail {
                return Err(ApiError::new(code, "The script says that this fails."));
            }
            for word in &words {
                hear(Piece::Text((*word).to_owned()));
                tokio::time::sleep(pause).await;
            }
            let mut parts = Vec::new();
            if !turn.say.is_empty() {
                parts.push(Part::Text(turn.say.clone()));
            }
            let mut written = turn.say.len();
            for (place, call) in turn.calls.iter().enumerate() {
                hear(Piece::Call(call.tool.clone()));
                written += call.input.to_string().len();
                parts.push(Part::Call {
                    id: format!("call-{n}-{place}"),
                    tool: call.tool.clone(),
                    input: call.input.clone(),
                });
            }
            count.output = tokens(written);
            hear(Piece::Count(count));
            Ok(Reply {
                parts,
                count,
                end: if turn.calls.is_empty() {
                    End::Done
                } else {
                    End::Calls
                },
            })
        })
    }

    fn price(&self, _model: &str, count: &Count) -> Option<f64> {
        let all = count.input + count.cached + count.stored + count.output;
        Some(all as f64 * self.script.price / 1e6)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Asked, Message, ask};
    use std::time::Instant;
    use tokio::sync::watch;

    fn question(thread: &str) -> Question {
        Question {
            thread: thread.into(),
            model: "fake".into(),
            system: "You are a test.".into(),
            tools: Vec::new(),
            messages: vec![Message::us("Hello")],
            most: 100,
        }
    }

    const SCRIPT: &str = r#"{"turns":{
        "coder":[{"say":"I look at it.","calls":[{"tool":"read","input":{"path":"a.js"}}]},{"say":"Good."}],
        "coder:tax":[{"say":"The tax.","wait":60000}],
        "lead":[{"fail":"offline"}]
    }}"#;

    #[tokio::test]
    async fn it_plays_its_script_for_every_job_from_the_top() {
        let fake = Fake::read(SCRIPT).unwrap();
        let (_keep, mut stop) = watch::channel(false);
        for job in ["j1", "j2"] {
            let mut heard = String::new();
            let mut hear = |piece| {
                if let Piece::Text(text) = piece {
                    heard.push_str(&text);
                }
            };
            let question = question(&format!("{job}/coder:money"));
            let (asked, count) = ask(&fake, &question, &mut stop, &mut hear).await;
            let Asked::Reply(reply) = asked else {
                panic!("{asked:?}")
            };
            assert_eq!((reply.end, heard.as_str()), (End::Calls, "I look at it."));
            assert!(matches!(&reply.parts[1], Part::Call { tool, .. } if tool == "read"));
            assert!(count.input > 0 && count.output > 0);
            for end in ["Good.", "Done."] {
                let (asked, _) = ask(&fake, &question, &mut stop, &mut |_| ()).await;
                let Asked::Reply(reply) = asked else {
                    panic!("{asked:?}")
                };
                assert_eq!((reply.text().as_str(), reply.end), (end, End::Done));
            }
        }
        let (asked, _) = ask(&fake, &question("j1/lead"), &mut stop, &mut |_| ()).await;
        assert!(matches!(asked, Asked::Failed(error) if error.code == ErrorCode::Offline));
        assert!(Fake::read(r#"{"turns":{"coder":[{"sya":""}]}}"#).is_err());
    }

    #[tokio::test]
    async fn a_stop_ends_it_at_once_and_what_was_read_is_still_counted() {
        let fake = Fake::read(SCRIPT).unwrap();
        let (say, mut stop) = watch::channel(false);
        let start = Instant::now();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(50)).await;
            say.send_replace(true);
            // Kept, because a stop that nobody can say any more is no stop.
            tokio::time::sleep(Duration::from_secs(5)).await;
        });
        let question = question("j1/coder:tax");
        let (asked, count) = ask(&fake, &question, &mut stop, &mut |_| ()).await;
        assert!(matches!(asked, Asked::Stopped));
        assert!(count.input > 0);
        assert!(
            start.elapsed() < Duration::from_secs(2),
            "{:?}",
            start.elapsed()
        );
    }
}
