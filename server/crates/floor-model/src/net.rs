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
