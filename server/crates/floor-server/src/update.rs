//! Whether there is a newer 3AM. It is asked for only when the person wants to know, nothing about them is sent, and
//! nothing is ever installed: they get the address of the page and decide there.

use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, Update},
};
use futures_util::StreamExt;
use reqwest::{Client, StatusCode, header, redirect::Policy};
use serde::Deserialize;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

/// The newest one that is published. Drafts and trial versions are not told here.
pub const ASK: &str = "https://api.github.com/repos/mrchaosdev/floor-six/releases/latest";
/// Never the address that comes with the answer: the person is only sent to this one.
const PAGE: &str = "https://github.com/mrchaosdev/floor-six/releases";
const PATIENCE: Duration = Duration::from_secs(10);
const DAY: Duration = Duration::from_secs(24 * 60 * 60);
/// The answer has the notes of the release in it, but it is no book.
const MOST: usize = 1024 * 1024;

#[derive(Deserialize)]
struct Release {
    tag_name: String,
}

/// `v0.2.0` in three numbers. Anything else is no version of ours.
fn numbers(version: &str) -> Option<[u32; 3]> {
    let mut parts = version.strip_prefix('v').unwrap_or(version).split('.');
    let mut next = || {
        let part = parts.next()?;
        let good = !part.is_empty() && part.bytes().all(|one| one.is_ascii_digit());
        good.then(|| part.parse().ok())?
    };
    let all = [next()?, next()?, next()?];
    parts.next().is_none().then_some(all)
}

fn offline(why: &str) -> ApiError {
    ApiError::new(ErrorCode::Offline, "The page of releases did not answer.").with(why)
}

/// What was said last. However many pages are open, it is asked once a day, unless the person presses the button.
#[derive(Default)]
pub struct News(Mutex<Option<(Instant, Update)>>);

impl News {
    pub async fn get(&self, address: &str, again: bool) -> Result<Update> {
        let mut last = self.0.lock().await;
        if let Some((at, update)) = &*last
            && !again
            && at.elapsed() < DAY
        {
            return Ok(update.clone());
        }
        let update = look(address, env!("CARGO_PKG_VERSION")).await?;
        *last = Some((Instant::now(), update.clone()));
        Ok(update)
    }
}

/// Asks `address` for the newest version and holds it against `here`.
async fn look(address: &str, here: &str) -> Result<Update> {
    let found = |latest: Option<[u32; 3]>| Update {
        newer: latest > numbers(here),
        latest: latest.map(|[a, b, c]| format!("{a}.{b}.{c}")),
        page: PAGE.into(),
    };
    let client = Client::builder()
        .timeout(PATIENCE)
        // A project that got a new name answers with where it is now.
        .redirect(Policy::limited(2))
        .build()
        .map_err(|_| ApiError::new(ErrorCode::Internal, "No connection could be prepared."))?;
    // GitHub wants a name. This one is the same for everybody, and it does not say which version asks.
    let asked = client.get(address).header(header::USER_AGENT, "3am");
    let answer = asked.send().await;
    let answer = answer.map_err(|_| offline("There is no connection, or it took too long."))?;
    match answer.status() {
        StatusCode::OK => {}
        // Nothing is published yet.
        StatusCode::NOT_FOUND => return Ok(found(None)),
        status => return Err(offline(status.as_str())),
    }
    let (mut pieces, mut all) = (answer.bytes_stream(), Vec::new());
    while let Some(piece) = pieces.next().await {
        all.extend_from_slice(&piece.map_err(|_| offline("The connection was lost."))?);
        if all.len() > MOST {
            return Err(offline("The answer does not end."));
        }
    }
    let release: Option<Release> = serde_json::from_slice(&all).ok();
    match release.and_then(|one| numbers(&one.tag_name)) {
        Some(latest) => Ok(found(Some(latest))),
        None => Err(offline("The answer has no version in it.")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::{
        io::{AsyncReadExt, AsyncWriteExt},
        net::TcpListener,
        task::JoinHandle,
    };

    /// Answers once, and gives what it was asked.
    async fn github(status: u16, body: &str) -> (String, JoinHandle<String>) {
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let address = format!("http://{}/latest", listener.local_addr().unwrap());
        let body = body.to_owned();
        let heard = tokio::spawn(async move {
            let (mut line, _) = listener.accept().await.unwrap();
            let mut all = Vec::new();
            while !all.ends_with(b"\r\n\r\n") {
                all.push(line.read_u8().await.unwrap());
            }
            let answer = format!("HTTP/1.1 {status} X\r\nconnection: close\r\n\r\n{body}");
            line.write_all(answer.as_bytes()).await.unwrap();
            String::from_utf8(all).unwrap()
        });
        (address, heard)
    }

    #[test]
    fn versions_are_numbers_and_not_words() {
        assert_eq!(numbers("v0.10.2"), Some([0, 10, 2]));
        assert!(numbers("0.10.0") > numbers("0.9.9"));
        assert!(numbers(env!("CARGO_PKG_VERSION")).is_some());
        for odd in [
            "",
            "v1",
            "1.2",
            "1.2.3.4",
            "1.2.3-beta",
            "1.+2.3",
            "1..3",
            "<b>",
        ] {
            assert_eq!(numbers(odd), None, "{odd}");
        }
    }

    #[tokio::test]
    async fn a_newer_one_is_told_and_nothing_about_the_person() {
        let body = r#"{"tag_name":"v0.10.0","html_url":"https://bad.test"}"#;
        for (here, newer) in [("0.9.1", true), ("0.10.0", false), ("1.0.0", false)] {
            let (address, heard) = github(200, body).await;
            let update = look(&address, here).await.unwrap();
            assert_eq!(
                (update.newer, update.latest.as_deref()),
                (newer, Some("0.10.0"))
            );
            assert_eq!(update.page, PAGE);
            let heard = heard.await.unwrap().to_lowercase();
            assert!(!heard.contains(here), "{heard}");
            let names = heard
                .lines()
                .skip(1)
                .filter_map(|line| line.split_once(':'));
            let mut names: Vec<_> = names.map(|(name, _)| name).collect();
            names.sort_unstable();
            assert_eq!(names, ["accept", "host", "user-agent"]);
        }
    }

    #[tokio::test]
    async fn it_is_asked_once_a_day_or_when_the_button_is_pressed() {
        let news = News::default();
        let (first, _heard) = github(200, r#"{"tag_name":"v7.0.0"}"#).await;
        assert!(news.get(&first, false).await.unwrap().newer);
        // Nobody answers there any more, and nobody needs to.
        assert!(news.get(&first, false).await.unwrap().newer);
        let (second, _heard) = github(200, r#"{"tag_name":"v8.0.0"}"#).await;
        let latest = news.get(&second, true).await.unwrap().latest;
        assert_eq!(latest.as_deref(), Some("8.0.0"));
        // A failure does not make it forget.
        assert!(news.get(&second, true).await.is_err());
        assert!(news.get(&second, false).await.unwrap().newer);
    }

    #[tokio::test]
    async fn nothing_published_is_no_failure_and_the_rest_is() {
        let (address, _heard) = github(404, "{}").await;
        let update = look(&address, "0.1.0").await.unwrap();
        assert_eq!((update.newer, update.latest), (false, None));
        for (status, body) in [(403, "{}"), (200, "hello"), (200, r#"{"tag_name":"next"}"#)] {
            let (address, _heard) = github(status, body).await;
            let error = look(&address, "0.1.0").await.unwrap_err();
            assert_eq!(error.code, ErrorCode::Offline, "{status} {body}");
        }
    }
}
