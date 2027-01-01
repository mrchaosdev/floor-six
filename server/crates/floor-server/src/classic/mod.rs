//! `/api/floor-six`: the server half of the office, the same as `src/server/server.ts`. It talks to the models and to
//! your own APIs, so their keys never sit in the page. With it the office works from the packed program, without Node.
//!
//! What was typed into the form comes along with every question and is forgotten after it. Nothing of it is written down.

mod check;
mod makers;
mod steps;
mod trouble;
mod words;

use axum::{
    body::{Body, to_bytes},
    extract::Request,
    http::{HeaderMap, HeaderValue, Method, StatusCode, header},
    response::Response,
};
use floor_core::{problem, wire::ApiError, wire::ErrorCode};
use futures_util::{future::join_all, stream};
use makers::{MAKERS, Name, TIERS, Target};
use reqwest::Client;
use serde_json::{Map, Value, json};
use std::{
    collections::HashMap,
    hash::RandomState,
    pin::pin,
    sync::{Arc, Mutex, MutexGuard, PoisonError},
    time::{Duration, Instant},
};
use steps::{Call, Source, length, read_source};
use tokio::{
    sync::{mpsc, watch},
    time::{MissedTickBehavior, interval},
};
use trouble::{Fault, Lang, OURS, Problem, explain};

const LARGEST: usize = 200_000;
const LONGEST_ASK: usize = 2000;
/// Calls of one visitor in so many minutes.
const MOST_CALLS: usize = 150;
const WHILE: Duration = Duration::from_secs(10 * 60);
/// While a model thinks there is nothing to say, so this tells the page that the line is still open.
const BEAT: Duration = Duration::from_secs(15);

/// A setting of the server, such as a key or another address.
pub type Env = Arc<dyn Fn(&str) -> Option<String> + Send + Sync>;

struct Shared {
    client: Client,
    calls: Mutex<HashMap<String, Vec<Instant>>>,
    /// Keys that answered lately where asking costs money, by their mark and since when.
    proven: Mutex<HashMap<u64, Instant>>,
    marks: RandomState,
}

#[derive(Clone)]
pub struct Office {
    env: Env,
    shared: Arc<Shared>,
}

fn held<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

impl Office {
    pub fn new() -> problem::Result<Self> {
        let client = Client::builder()
            .connect_timeout(Duration::from_secs(20))
            // A redirect could carry a key to somewhere else.
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| ApiError::new(ErrorCode::Internal, "No connection could be prepared."))?;
        Ok(Self {
            env: Arc::new(|name| std::env::var(name).ok()),
            shared: Arc::new(Shared {
                client,
                calls: Mutex::default(),
                proven: Mutex::default(),
                marks: RandomState::new(),
            }),
        })
    }

    /// The same one with other settings.
    pub fn with_env(&self, env: Env) -> Self {
        Self {
            env,
            shared: self.shared.clone(),
        }
    }

    fn is_too_much(&self, who: &str) -> bool {
        let mut calls = held(&self.shared.calls);
        let recent = calls.entry(who.into()).or_default();
        recent.retain(|at| at.elapsed() < WHILE);
        recent.push(Instant::now());
        recent.len() > MOST_CALLS
    }

    async fn ready(&self, asked: &Asked) -> Response {
        let one = async |maker: Name| {
            let key = asked.keys.get(maker.id()).map(String::as_str);
            let said = match self.reach(maker, key, asked.other.as_ref()).await {
                Ok(()) => json!({"live": true}),
                Err(fault) => {
                    let own = asked.other.iter().map(|other| other.key.clone());
                    let keys: Vec<String> =
                        key.map(ToOwned::to_owned).into_iter().chain(own).collect();
                    let said = explain(fault, maker, asked.lang, &keys, &self.env);
                    json!({"live": false, "reason": said["error"]})
                }
            };
            (maker.id().to_owned(), said)
        };
        let makers: Map<String, Value> = join_all(MAKERS.map(one)).await.into_iter().collect();
        let live = makers.values().any(|one| one["live"] == true);
        let models = self.models(asked.other.as_ref());
        send(
            StatusCode::OK,
            &json!({"live": live, "makers": makers, "models": models, "local": asked.local, "sources": []}),
        )
    }
}

fn send(status: StatusCode, body: &Value) -> Response {
    let mut answer = Response::new(Body::from(body.to_string()));
    *answer.status_mut() = status;
    let headers = answer.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json; charset=utf-8"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    answer
}

/// A proxy or a tunnel on this computer adds one of these, and then the caller is somewhere else.
const PASSED_ON: [&str; 6] = [
    "x-forwarded-for",
    "x-forwarded-host",
    "x-real-ip",
    "forwarded",
    "cf-connecting-ip",
    "via",
];

/// Someone at this computer, and not a visitor from outside or another website using their browser.
fn is_local(who: &str, headers: &HeaderMap) -> bool {
    let host = headers
        .get(header::HOST)
        .and_then(|host| host.to_str().ok())
        .unwrap_or_default();
    let named = ["localhost", "127.0.0.1", "[::1]"].iter().any(|name| {
        host.strip_prefix(name).is_some_and(|port| {
            port.is_empty()
                || port.strip_prefix(':').is_some_and(|port| {
                    !port.is_empty() && port.bytes().all(|one| one.is_ascii_digit())
                })
        })
    });
    (who == "::1" || who.starts_with("127."))
        && named
        && !PASSED_ON.iter().any(|name| headers.contains_key(*name))
}

/// Whether a page of somebody else asks through the browser of a visitor.
fn is_foreign(headers: &HeaderMap) -> bool {
    let of = |name| {
        headers
            .get(name)
            .and_then(|value: &HeaderValue| value.to_str().ok())
    };
    let Some(origin) = of(header::ORIGIN) else {
        return false;
    };
    let Some((_, origin)) = origin.split_once("://") else {
        return true;
    };
    of(header::HOST) != Some(origin)
}

/// What came with a question, apart from the question itself.
struct Asked {
    lang: Lang,
    local: bool,
    keys: HashMap<&'static str, String>,
    other: Option<Target>,
}

/// The address typed into the page, with the key typed for it. Anything typed counts, good or not, so a bad address is
/// complained about instead of quietly swapped for the one of the server.
fn typed(other: &Value, key: Option<&String>) -> Option<Target> {
    other.as_object()?;
    let field = |name: &str, most: usize| {
        let text = other[name].as_str().filter(|text| length(text) <= most);
        text.unwrap_or_default().trim().to_owned()
    };
    Some(Target {
        url: field("url", 500),
        model: field("model", 200),
        key: key.cloned().unwrap_or_default(),
    })
}

impl Asked {
    fn read(&mut self, body: &Value) {
        for maker in MAKERS {
            let key = body["keys"][maker.id()].as_str();
            if let Some(key) = key.filter(|key| length(key) < 400 && !key.trim().is_empty()) {
                self.keys.insert(maker.id(), key.trim().to_owned());
            }
        }
        // Only for whoever runs the server, like the sources.
        if self.local {
            self.other = typed(&body["other"], self.keys.get(Name::Other.id()));
        }
    }

    fn all_keys(&self) -> Vec<String> {
        self.keys.values().cloned().collect()
    }
}

/// Lines of JSON, as they come. When the page hangs up, whoever writes them hears that.
fn lines(from: mpsc::UnboundedReceiver<Value>) -> Response {
    let lines = stream::unfold(from, async |mut from| {
        let line = from.recv().await?;
        Some((Ok::<_, std::convert::Infallible>(format!("{line}\n")), from))
    });
    let mut answer = Response::new(Body::from_stream(lines));
    let headers = answer.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/x-ndjson; charset=utf-8"),
    );
    headers.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-store, no-transform"),
    );
    answer
}

fn line(value: Value) -> Response {
    let (tell, told) = mpsc::unbounded_channel();
    // It cannot be closed yet: `told` is right here.
    let _ = tell.send(value);
    lines(told)
}

/// GET says whether the crew can work. POST does one step and streams it back as lines of JSON. `who` is the address of
/// the caller. A true in `stop` ends every step.
pub async fn handle(
    office: Office,
    who: &str,
    stop: watch::Receiver<bool>,
    request: Request,
) -> Response {
    let headers = request.headers();
    let query = request.uri().query().unwrap_or_default();
    let vietnamese = query.split('&').any(|one| one == "lang=vi");
    let mut asked = Asked {
        lang: if vietnamese { Lang::Vi } else { Lang::En },
        local: is_local(who, headers),
        keys: HashMap::new(),
        other: None,
    };
    if request.method() == Method::GET {
        return office.ready(&asked).await;
    }
    let is_json = headers
        .get(header::CONTENT_TYPE)
        .is_some_and(|kind| kind.as_bytes().starts_with(b"application/json"));
    if request.method() != Method::POST || !is_json {
        return send(
            StatusCode::METHOD_NOT_ALLOWED,
            &json!({"error": "Send JSON with POST."}),
        );
    }
    // Other websites must not be able to spend your credits through a visitor's browser.
    if is_foreign(headers) {
        return send(StatusCode::FORBIDDEN, &json!({"error": "Wrong origin."}));
    }
    if office.is_too_much(who) {
        let words = if vietnamese {
            "Máy chủ này nhận quá nhiều lượt gọi."
        } else {
            "This server gets too many requests."
        };
        return send(
            StatusCode::TOO_MANY_REQUESTS,
            &json!({"error": words, "again": true, "all": true, "wait": 60}),
        );
    }

    let wrong = |en: &str, vi: &str| {
        let fault = Problem::new(en, vi, OURS).into();
        line(explain(fault, Name::Claude, asked.lang, &[], &office.env))
    };
    let Ok(body) = to_bytes(request.into_body(), LARGEST).await else {
        return wrong("That is too long.", "Nội dung gửi đi quá dài.");
    };
    let Ok(body) = serde_json::from_slice::<Value>(&body) else {
        return wrong("That was not JSON.", "Dữ liệu gửi lên không phải JSON.");
    };
    asked.read(&body);
    let maker = MAKERS.into_iter().find(|one| body["maker"] == one.id());
    let maker = maker.unwrap_or(Name::Claude);
    match body["step"].as_str() {
        Some("ready") => return office.ready(&asked).await,
        // What the address typed so far has on offer. Without one, or from outside, there is nothing to list.
        Some("models") => {
            let models = match &asked.other {
                Some(other) => office.list_other(other).await.unwrap_or_default(),
                None => Vec::new(),
            };
            return send(StatusCode::OK, &json!({"models": models}));
        }
        Some("source") => {
            let said = try_source(&office, &asked, maker, &body["sources"][0]).await;
            return send(StatusCode::OK, &said);
        }
        _ => {}
    }
    let (tell, told) = mpsc::unbounded_channel();
    tokio::spawn(work(office, asked, maker, body, tell, stop));
    lines(told)
}

/// Reads a source once, so that you know it works before a job needs it.
async fn try_source(office: &Office, asked: &Asked, maker: Name, source: &Value) -> Value {
    let source = Source::read(source).filter(|_| asked.local);
    let Some(source) = source else {
        return json!({"error": "Add this one in server.ts. The form only works on your own computer."});
    };
    match read_source(office, &source, "test").await {
        Ok(text) => json!({"sample": text.chars().take(300).collect::<String>()}),
        Err(problem) => {
            let keys = asked.all_keys();
            let said = explain(problem.into(), maker, asked.lang, &keys, &office.env);
            json!({"error": said["error"]})
        }
    }
}

/// Does one step and tells it, until it is done, the page has gone or the server ends.
async fn work(
    office: Office,
    asked: Asked,
    maker: Name,
    body: Value,
    tell: mpsc::UnboundedSender<Value>,
    mut stop: watch::Receiver<bool>,
) {
    let say = |value: Value| {
        // Nobody listens any more: the loop below ends this in a moment.
        let _ = tell.send(value);
    };
    let step = async {
        let long = |name: &str| body[name].as_str().map_or(0, length) > LONGEST_ASK;
        let empty = body["ask"].as_str().is_none_or(|ask| ask.trim().is_empty());
        if empty || long("ask") || long("text") {
            return Err(Fault::from(Problem::new(
                "Say it in one or two sentences.",
                "Bạn nói gọn trong một hai câu nhé.",
                OURS,
            )));
        }
        let tier = TIERS.iter().position(|one| body["tier"] == *one);
        let call = Call {
            office: &office,
            maker,
            tier: tier.unwrap_or(TIERS.len() - 1),
            key: asked.keys.get(maker.id()).map(String::as_str),
            other: asked.other.as_ref(),
        };
        // Addresses from the form are only fetched for whoever runs the server. On a public one they could reach into your network.
        let sources: Vec<Source> = body["sources"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Source::read)
            .filter(|source| asked.local || source.text.is_some())
            .take(8)
            .collect();
        call.step(&body, &sources, &say).await
    };
    let mut step = pin!(step);
    let mut beat = interval(BEAT);
    beat.set_missed_tick_behavior(MissedTickBehavior::Delay);
    // The first one comes at once.
    beat.tick().await;
    loop {
        tokio::select! {
            done = &mut step => {
                say(match done {
                    Ok(done) => json!({"done": done}),
                    Err(fault) => explain(fault, maker, asked.lang, &asked.all_keys(), &office.env),
                });
                return;
            }
            _ = beat.tick() => say(json!({})),
            () = tell.closed() => return,
            Ok(_) = stop.wait_for(|stop| *stop) => return,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_somebody_at_this_computer_is_local() {
        let local = |who: &str, given: &[(&'static str, &'static str)]| {
            let mut headers = HeaderMap::new();
            for (name, value) in given {
                headers.insert(*name, HeaderValue::from_static(value));
            }
            is_local(who, &headers)
        };
        assert!(local("127.0.0.1", &[("host", "localhost:4777")]));
        assert!(local("::1", &[("host", "[::1]")]));
        assert!(!local("10.0.0.2", &[("host", "localhost")]));
        for host in [
            "evil.example",
            "localhost.evil.example",
            "localhost:",
            "localhost:8a",
        ] {
            assert!(!local("127.0.0.1", &[("host", host)]), "{host}");
        }
        assert!(!local("127.0.0.1", &[("host", "localhost"), ("via", "x")]));
    }
}
