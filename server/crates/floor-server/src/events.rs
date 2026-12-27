//! Everything that happens, in order. A page that comes back asks for what it missed.

use axum::body::Bytes;
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, Event, EventBody},
};
use futures_util::{Stream, stream};
use std::{
    collections::VecDeque,
    convert::Infallible,
    sync::{Arc, Mutex, MutexGuard, PoisonError},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::sync::watch;

/// A line that says nothing, so both sides know that it is still open.
const BEAT: Duration = Duration::from_secs(15);
/// How much goes to a page in one piece.
const PIECE: usize = 256 * 1024;

pub fn random() -> std::io::Result<String> {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes)?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

struct Kept {
    /// The number of the first message in `messages`.
    oldest: u64,
    messages: VecDeque<Bytes>,
    size: usize,
}

impl Kept {
    fn latest(&self) -> u64 {
        self.oldest + self.messages.len() as u64 - 1
    }
}

/// Pages read from here at their own speed. Nobody who has something to tell ever waits for one:
/// a page that is so slow that its place is no longer kept is cut off.
pub struct Events {
    /// Another one each time the server starts.
    run: String,
    most: usize,
    most_size: usize,
    kept: Mutex<Kept>,
    latest: watch::Sender<u64>,
}

enum Next {
    Piece(Bytes),
    Nothing,
    TooSlow,
}

pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_millis() as u64)
}

fn message(event: &Event) -> Result<Bytes> {
    let data = serde_json::to_string(event).map_err(|error| {
        ApiError::new(ErrorCode::Internal, "An event could not be written.").with(error)
    })?;
    Ok(format!("id: {}\ndata: {data}\n\n", event.seq).into())
}

/// Only for this connection: these two have no number of their own.
fn aside(body: EventBody) -> Bytes {
    message(&Event {
        seq: 0,
        at: now(),
        job: None,
        agent: None,
        body,
    })
    .unwrap_or_default()
}

impl Events {
    pub fn new(run: String) -> Self {
        Self::keeping(run, 50_000, 32 * 1024 * 1024)
    }

    fn keeping(run: String, most: usize, most_size: usize) -> Self {
        Self {
            run,
            most,
            most_size,
            kept: Mutex::new(Kept {
                oldest: 1,
                messages: VecDeque::new(),
                size: 0,
            }),
            latest: watch::channel(0).0,
        }
    }

    fn kept(&self) -> MutexGuard<'_, Kept> {
        self.kept.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Something about the computer or a project.
    pub fn say(&self, body: EventBody) {
        self.tell(None, None, body);
    }

    /// Something in a job. Comes back at once, however many pages listen.
    pub fn tell(&self, job: Option<String>, agent: Option<String>, body: EventBody) {
        self.tell_at(now(), job, agent, body);
    }

    /// Something that may have happened before this server started.
    pub fn tell_at(&self, at: u64, job: Option<String>, agent: Option<String>, body: EventBody) {
        let mut kept = self.kept();
        let seq = kept.latest() + 1;
        let event = Event {
            seq,
            at,
            job,
            agent,
            body,
        };
        let Ok(message) = message(&event) else { return };
        kept.size += message.len();
        kept.messages.push_back(message);
        while kept.messages.len() > self.most || kept.size > self.most_size {
            let Some(old) = kept.messages.pop_front() else {
                break;
            };
            kept.size -= old.len();
            kept.oldest += 1;
        }
        // Still under the lock, so that the number never goes back.
        self.latest.send_replace(seq);
    }

    /// Moves `at` on to the last message that was taken.
    fn next(&self, at: &mut u64) -> Next {
        let kept = self.kept();
        if *at >= kept.latest() {
            return Next::Nothing;
        }
        if *at + 1 < kept.oldest {
            return Next::TooSlow;
        }
        let mut piece = Vec::new();
        for message in kept.messages.iter().skip((*at + 1 - kept.oldest) as usize) {
            if !piece.is_empty() && piece.len() + message.len() > PIECE {
                break;
            }
            piece.extend_from_slice(message);
            *at += 1;
        }
        Next::Piece(piece.into())
    }

    /// One connection: `hello`, `gap` when something is missing, everything after `after`, and then whatever comes, until `stop` says so.
    pub fn listen(
        self: &Arc<Self>,
        after: u64,
        stop: watch::Receiver<bool>,
    ) -> impl Stream<Item = std::result::Result<Bytes, Infallible>> + Send + 'static {
        let (first, at) = {
            let kept = self.kept();
            let latest = kept.latest();
            let mut first = aside(EventBody::Hello {
                run: self.run.clone(),
                latest,
            })
            .to_vec();
            // A page of another run is ahead of this one. It hears so from `latest` and comes back.
            let mut at = after.min(latest);
            if at + 1 < kept.oldest {
                let oldest = kept.oldest;
                first.extend_from_slice(&aside(EventBody::Gap { oldest }));
                at = oldest - 1;
            }
            (Bytes::from(first), at)
        };
        let line = Line {
            news: self.latest.subscribe(),
            events: self.clone(),
            first: Some(first),
            at,
            stop,
        };
        stream::unfold(line, |mut line| async move {
            let piece = line.next().await?;
            Some((Ok(piece), line))
        })
    }
}

struct Line {
    events: Arc<Events>,
    news: watch::Receiver<u64>,
    first: Option<Bytes>,
    at: u64,
    stop: watch::Receiver<bool>,
}

impl Line {
    async fn next(&mut self) -> Option<Bytes> {
        if let Some(first) = self.first.take() {
            return Some(first);
        }
        loop {
            // Before looking, so that what comes while looking is noticed.
            self.news.borrow_and_update();
            match self.events.next(&mut self.at) {
                Next::Piece(piece) => return Some(piece),
                Next::TooSlow => return None,
                Next::Nothing => {}
            }
            tokio::select! {
                _ = self.stop.wait_for(|stop| *stop) => return None,
                changed = self.news.changed() => changed.ok()?,
                () = tokio::time::sleep(BEAT) => return Some(Bytes::from_static(b":\n\n")),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use futures_util::StreamExt;
    use std::time::Instant;

    fn some(n: u64) -> EventBody {
        EventBody::TerminalClosed { id: n.to_string() }
    }

    fn read(piece: &[u8]) -> Vec<Event> {
        let text = std::str::from_utf8(piece).unwrap();
        text.split("\n\n")
            .filter(|one| one.starts_with("id: "))
            .map(|one| {
                let (id, data) = one.split_once("\ndata: ").unwrap();
                let event: Event = serde_json::from_str(data).unwrap();
                assert_eq!(id, format!("id: {}", event.seq));
                event
            })
            .collect()
    }

    /// The numbers that come in until there are `enough`, or the line is cut.
    async fn numbers(
        events: &Arc<Events>,
        stop: &watch::Sender<bool>,
        after: u64,
        enough: usize,
    ) -> (Vec<Event>, Vec<u64>) {
        let mut line = Box::pin(events.listen(after, stop.subscribe()));
        let mut got = Vec::new();
        while got.iter().filter(|one: &&Event| one.seq > 0).count() < enough {
            let Some(piece) = line.next().await else {
                break;
            };
            got.extend(read(&piece.unwrap()));
        }
        let (asides, got): (Vec<_>, Vec<_>) = got.into_iter().partition(|one| one.seq == 0);
        (asides, got.iter().map(|one| one.seq).collect())
    }

    #[tokio::test]
    async fn a_page_that_comes_back_gets_everything_once() {
        let events = Arc::new(Events::new("run".into()));
        let (stop, _) = watch::channel(false);
        let writer = events.clone();
        let producer = tokio::spawn(async move {
            for n in 0..5000 {
                writer.say(some(n));
                if n % 50 == 0 {
                    tokio::task::yield_now().await;
                }
            }
        });
        let mut all = Vec::new();
        let mut connections = 0;
        while all.len() < 5000 {
            let after = all.last().copied().unwrap_or(0);
            let (asides, mut got) = numbers(&events, &stop, after, 1).await;
            assert!(
                matches!(&asides[..], [Event { body: EventBody::Hello { run, .. }, .. }] if run == "run")
            );
            all.append(&mut got);
            connections += 1;
        }
        producer.await.unwrap();
        assert!(connections > 1);
        assert_eq!(all, (1..=5000).collect::<Vec<u64>>());
    }

    #[tokio::test]
    async fn a_page_that_was_away_too_long_is_told_so() {
        let events = Arc::new(Events::keeping("run".into(), 10, 1 << 20));
        let (stop, _) = watch::channel(false);
        for n in 0..30 {
            events.say(some(n));
        }
        let (asides, got) = numbers(&events, &stop, 5, 10).await;
        assert_eq!(asides[1].body, EventBody::Gap { oldest: 21 });
        assert_eq!(got, (21..=30).collect::<Vec<u64>>());
        let (asides, got) = numbers(&events, &stop, 20, 10).await;
        assert_eq!((asides.len(), got.len()), (1, 10));
        // One from before a restart only hears that the count is lower than its own.
        let mut line = Box::pin(events.listen(900, stop.subscribe()));
        let hello = read(&line.next().await.unwrap().unwrap());
        assert!(matches!(
            hello[..],
            [Event {
                body: EventBody::Hello { latest: 30, .. },
                ..
            }]
        ));
    }

    #[tokio::test]
    async fn a_slow_page_is_cut_off_and_holds_nobody_up() {
        let events = Arc::new(Events::keeping("run".into(), 100_000, 200_000));
        let (stop, _) = watch::channel(false);
        let mut slow = Box::pin(events.listen(0, stop.subscribe()));
        slow.next().await.unwrap().unwrap();
        let start = Instant::now();
        for n in 0..50_000 {
            events.say(some(n));
        }
        assert!(start.elapsed() < Duration::from_secs(20));
        assert!(events.kept().size <= 200_000);
        assert!(slow.next().await.is_none());
        let (asides, _) = numbers(&events, &stop, 3, 1).await;
        assert!(matches!(asides[1].body, EventBody::Gap { .. }));
    }

    #[tokio::test(start_paused = true)]
    async fn an_open_line_beats_and_ends_with_the_server() {
        let events = Arc::new(Events::new("run".into()));
        let (stop, _) = watch::channel(false);
        let mut line = Box::pin(events.listen(0, stop.subscribe()));
        line.next().await.unwrap().unwrap();
        let start = tokio::time::Instant::now();
        assert_eq!(&line.next().await.unwrap().unwrap()[..], b":\n\n");
        assert_eq!(start.elapsed().as_secs(), 15);
        stop.send_replace(true);
        assert!(line.next().await.is_none());
    }
}
