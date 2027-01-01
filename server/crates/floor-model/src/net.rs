//! What all makers on the network have in common.

use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use futures_util::StreamExt;
use reqwest::{Client, Response};
use serde_json::Value;
use std::time::Duration;

/// Without a word for this long, not even a ping, the line is dead.
const SILENCE: Duration = Duration::from_secs(120);
/// An answer is never this long. Something else is sending.
const MOST: usize = 64 * 1024 * 1024;

pub(crate) fn offline(why: impl std::fmt::Display) -> ApiError {
    ApiError::new(ErrorCode::Offline, "The maker did not answer.").with(why)
}

pub(crate) fn strange(why: impl std::fmt::Display) -> ApiError {
    ApiError::new(
        ErrorCode::Internal,
        "The maker answered something unexpected.",
    )
    .with(why)
}

/// Never the whole error: it may name the address with everything in it.
pub(crate) fn lost(error: &reqwest::Error) -> ApiError {
    offline(if error.is_timeout() {
        "It took too long."
    } else if error.is_connect() {
        "There is no connection."
    } else {
        "The connection was lost."
    })
}

/// How long the maker asks us to stay away, when it says so next to its answer.
pub(crate) struct Wait(Option<u64>);

impl Wait {
    /// Whole seconds. A date is too rare to be read.
    pub(crate) fn of(answer: &Response) -> Self {
        let said = answer.headers().get("retry-after");
        Self(said.and_then(|value| value.to_str().ok()?.trim().parse().ok()))
    }

    /// Puts it into the words of the error, where `wait_asked` finds it. Some makers only ever say it there.
    pub(crate) fn on(&self, mut error: ApiError) -> ApiError {
        if let Some(seconds) = self.0.filter(|_| wait_asked(&error).is_none()) {
            let words = error.detail.unwrap_or_default();
            error.detail = Some(format!("{words} Retry in {seconds}s."));
        }
        error
    }
}

/// How many seconds the maker asks us to stay away: "Please retry in 32.5s", "Please try again in 1m30s".
pub fn wait_asked(error: &ApiError) -> Option<u64> {
    wait_in(error.detail.as_ref()?)
}

/// The same for the bare words.
pub fn wait_in(words: &str) -> Option<u64> {
    let words = words.to_lowercase();
    let rest = ["retry in ", "try again in "]
        .iter()
        .find_map(|one| words.split_once(one))?
        .1;
    let (mut rest, mut seconds) = (rest, 0.0);
    while let Some(end) = rest.find(|one: char| !one.is_ascii_digit() && one != '.') {
        let Ok(number) = rest[..end].parse::<f64>() else {
            break;
        };
        let unit = rest[end..].trim_start();
        let (unit, one) = [("ms", 0.001), ("s", 1.0), ("m", 60.0), ("h", 3600.0)]
            .into_iter()
            .find(|(name, _)| unit.starts_with(name))
            .map(|(name, one)| (&unit[name.len()..], one))?;
        seconds += number * one;
        rest = unit;
    }
    (seconds > 0.0).then_some(seconds.ceil() as u64)
}

pub(crate) fn client() -> Result<Client> {
    Client::builder()
        .connect_timeout(Duration::from_secs(20))
        .read_timeout(SILENCE)
        // The key goes to nobody else.
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| ApiError::new(ErrorCode::Internal, "No connection could be prepared."))
}

/// The body of an error, or nothing when it is not JSON.
pub(crate) async fn short(answer: Response) -> Value {
    whole(answer, 64 * 1024).await
}

/// The body of an answer that is no stream, or nothing when it is longer than `most` or not JSON.
pub(crate) async fn whole(answer: Response, most: usize) -> Value {
    let mut pieces = answer.bytes_stream();
    let mut all = Vec::new();
    while let Some(Ok(piece)) = pieces.next().await {
        all.extend_from_slice(&piece);
        if all.len() > most {
            break;
        }
    }
    serde_json::from_slice(&all).unwrap_or_default()
}

/// Gives the data of every event to `hear`, until that says it was the last one.
pub(crate) async fn events(
    answer: Response,
    mut hear: impl FnMut(&str) -> Result<bool>,
) -> Result<()> {
    let mut pieces = answer.bytes_stream();
    let (mut lines, mut size) = (Lines::default(), 0);
    while let Some(piece) = pieces.next().await {
        let piece = piece.map_err(|error| lost(&error))?;
        size += piece.len();
        if size > MOST {
            return Err(strange("It does not end."));
        }
        for data in lines.add(&piece) {
            if hear(&data)? {
                return Ok(());
            }
        }
    }
    Ok(())
}

/// Cuts a stream of server-sent events into the data of each.
#[derive(Default)]
pub struct Lines {
    rest: Vec<u8>,
    data: String,
}

impl Lines {
    /// The data of every event that ended in these bytes.
    pub fn add(&mut self, bytes: &[u8]) -> Vec<String> {
        self.rest.extend_from_slice(bytes);
        let mut events = Vec::new();
        let mut from = 0;
        while let Some(length) = self.rest[from..].iter().position(|byte| *byte == b'\n') {
            let line = String::from_utf8_lossy(&self.rest[from..from + length]);
            let line = line.trim_end_matches('\r');
            from += length + 1;
            if line.is_empty() {
                if !self.data.is_empty() {
                    events.push(std::mem::take(&mut self.data));
                }
            } else if let Some(data) = line.strip_prefix("data:") {
                self.data.push_str(data.strip_prefix(' ').unwrap_or(data));
            }
        }
        self.rest.drain(..from);
        events
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_wait_that_a_maker_asks_for_is_found_in_its_words() {
        let error = |words: &str| ApiError::new(ErrorCode::Offline, "No.").with(words);
        for (words, seconds) in [
            ("Free Tier.\nPlease retry in 32.568834769s.", Some(33)),
            ("Please retry in 818.335902ms.", Some(1)),
            (
                "Limit 3, Used 3. Please try again in 1m30s. Visit",
                Some(90),
            ),
            ("Please try again in 20 seconds", Some(20)),
            ("Please retry in 5h12m3.5s.", Some(18_724)),
            ("Please retry in a moment.", None),
            ("Overloaded", None),
        ] {
            assert_eq!(wait_asked(&error(words)), seconds, "{words}");
        }
        assert_eq!(wait_asked(&Wait(Some(7)).on(error("Overloaded"))), Some(7));
        assert_eq!(wait_asked(&Wait(Some(7)).on(error("Retry in 3s"))), Some(3));
    }
}

/// Somebody on this computer who answers like a maker.
#[cfg(test)]
pub(crate) mod stand_in {
    use std::sync::Arc;
    use tokio::{
        io::{AsyncReadExt, AsyncWriteExt},
        net::TcpListener,
        sync::Mutex,
    };

    pub(crate) struct StandIn {
        pub address: String,
        /// Every request as it came.
        pub heard: Arc<Mutex<Vec<String>>>,
    }

    /// Answers one request after the other. The body comes in small pieces, so that letters and lines are cut anywhere.
    /// `hang` never ends the answer.
    pub(crate) async fn stand_in(answers: Vec<(u16, String)>, hang: bool) -> StandIn {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let heard = Arc::new(Mutex::new(Vec::new()));
        let seen = heard.clone();
        tokio::spawn(async move {
            for (status, body) in answers {
                let (mut line, _) = listener.accept().await.unwrap();
                let mut all = Vec::new();
                loop {
                    let mut piece = [0; 4096];
                    let n = line.read(&mut piece).await.unwrap();
                    all.extend_from_slice(&piece[..n]);
                    let text = String::from_utf8_lossy(&all).into_owned();
                    let Some((head, body)) = text.split_once("\r\n\r\n") else {
                        continue;
                    };
                    let length = head
                        .lines()
                        .find_map(|one| {
                            one.to_lowercase()
                                .strip_prefix("content-length: ")?
                                .parse()
                                .ok()
                        })
                        .unwrap_or(0);
                    if body.len() >= length {
                        break;
                    }
                }
                seen.lock().await.push(String::from_utf8(all).unwrap());
                let head = format!(
                    "HTTP/1.1 {status} X\r\ncontent-type: text/event-stream\r\nconnection: close\r\n\r\n"
                );
                line.write_all(head.as_bytes()).await.unwrap();
                for piece in body.as_bytes().chunks(7) {
                    if line.write_all(piece).await.is_err() {
                        break;
                    }
                }
                if hang {
                    let _ = line.read(&mut [0; 1]).await;
                }
            }
        });
        StandIn { address, heard }
    }
}
