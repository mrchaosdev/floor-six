//! Calls to the makers of models, in one shape for all of them.
//!
//! A call is a future. Whoever drops it hangs up, and nothing more is paid for than what was written by then.
//! [`ask`] does that as soon as somebody says stop.

pub mod claude;
pub mod fake;
mod net;
pub mod openai;

pub use net::{Lines, wait_asked, wait_in};

use floor_core::{
    cost::{Use, price_of},
    problem::Result,
    wire::{ApiError, Spend},
};
use futures_util::future::BoxFuture;
use serde_json::Value;
use std::borrow::Cow;
use tokio::sync::watch;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Who {
    /// The person, or this program in their name.
    Us,
    Model,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Part {
    Text(String),
    /// The model wants a tool to be used.
    Call {
        id: String,
        tool: String,
        input: Value,
    },
    /// What came of it.
    Result {
        call: String,
        text: String,
        failed: bool,
    },
    /// Something of the maker itself, such as a thought. It goes back with the next call exactly as it came.
    Own(Value),
}

#[derive(Debug, Clone, PartialEq)]
pub struct Message {
    pub who: Who,
    pub parts: Vec<Part>,
}

impl Message {
    pub fn us(text: impl Into<String>) -> Self {
        Self {
            who: Who::Us,
            parts: vec![Part::Text(text.into())],
        }
    }
}

/// A tool as the model sees it. `input` is a JSON schema.
#[derive(Debug, Clone, PartialEq)]
pub struct Tool {
    pub name: Cow<'static, str>,
    pub about: Cow<'static, str>,
    pub input: Value,
}

#[derive(Debug, Clone)]
pub struct Question {
    /// Who asks: `j1/coder:tax`. For our own records and the scripted maker. It is never sent.
    pub thread: String,
    pub model: String,
    pub system: String,
    pub tools: Vec<Tool>,
    pub messages: Vec<Message>,
    /// Tokens the answer may have.
    pub most: u32,
}

/// Tokens of one call. The four never count the same token twice.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Count {
    /// Read at the full price.
    pub input: u64,
    /// Read from the cache of the maker.
    pub cached: u64,
    /// Read and put into that cache.
    pub stored: u64,
    pub output: u64,
    /// It declined before it wrote anything, and the maker does not charge for that.
    pub free: bool,
    /// It stayed inside the United States, which costs more.
    pub us: bool,
}

impl Count {
    /// In dollars, from the list that the page has as well.
    pub fn price(&self, model: &str) -> Option<f64> {
        let used = Use {
            input: self.input,
            write: self.stored,
            write_long: 0,
            read: self.cached,
            output: self.output,
            free: self.free,
            us: self.us,
        };
        price_of(model, &used)
    }

    pub fn spend(&self, usd: Option<f64>) -> Spend {
        Spend {
            input: self.input + self.stored,
            cached: self.cached,
            output: self.output,
            usd,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum End {
    /// It has said what it had to say.
    Done,
    /// It waits for the results of its calls.
    Calls,
    /// The answer was longer than allowed, so its end is missing.
    Cut,
    /// It does not want to do this.
    Refused,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Reply {
    pub parts: Vec<Part>,
    pub count: Count,
    pub end: End,
}

impl Reply {
    pub fn text(&self) -> String {
        let texts = self.parts.iter().filter_map(|part| match part {
            Part::Text(text) => Some(text.trim()),
            _ => None,
        });
        texts
            .filter(|text| !text.is_empty())
            .collect::<Vec<_>>()
            .join("\n\n")
    }
}

/// What is heard while the answer is written.
#[derive(Debug, Clone, PartialEq)]
pub enum Piece {
    Text(String),
    /// It begins to write a call of this tool.
    Call(String),
    /// What was used up to now. A later one replaces it, so a call that is stopped still has its bill.
    Count(Count),
}

pub type Hear<'a> = &'a mut (dyn FnMut(Piece) + Send);

pub trait Maker: Send + Sync {
    /// As in `/keys/{maker}`.
    fn name(&self) -> &str;
    /// One answer. Overload and a lost connection are `offline`: worth another try. Everything else is not.
    fn ask<'a>(&'a self, question: &'a Question, hear: Hear<'a>) -> BoxFuture<'a, Result<Reply>>;
    /// In dollars. Nothing when the price of this model is not known.
    fn price(&self, model: &str, count: &Count) -> Option<f64>;
}

#[derive(Debug)]
pub enum Asked {
    Reply(Reply),
    Failed(ApiError),
    Stopped,
}

/// One answer, or `Stopped` at once when `stop` becomes true. Gives back what it used as well, whatever happened.
pub async fn ask(
    maker: &dyn Maker,
    question: &Question,
    stop: &mut watch::Receiver<bool>,
    hear: Hear<'_>,
) -> (Asked, Count) {
    let mut used = Count::default();
    let mut listen = |piece: Piece| {
        if let Piece::Count(count) = &piece {
            used = *count;
        }
        hear(piece);
    };
    let asked = tokio::select! {
        // Looked at first, so that nothing is asked after a stop.
        biased;
        Ok(_) = stop.wait_for(|stop| *stop) => Asked::Stopped,
        reply = maker.ask(question, &mut listen) => match reply {
            Ok(reply) => Asked::Reply(reply),
            Err(error) => Asked::Failed(error),
        },
    };
    let count = match &asked {
        Asked::Reply(reply) => reply.count,
        _ => used,
    };
    (asked, count)
}
