//! The line to the browser: questions go out as JSON, answers and news come back in any order.

use base64::{Engine, engine::general_purpose::STANDARD};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use serde_json::{Value, json};
use std::{
    collections::HashSet,
    io::ErrorKind,
    net::TcpStream,
    time::{Duration, Instant},
};
use tungstenite::{Error, Message, WebSocket, client, protocol::WebSocketConfig};

/// The page has come to rest when nothing was loaded for this long.
const QUIET: Duration = Duration::from_millis(400);
/// Some pages never do.
const LONGEST_WAIT: Duration = Duration::from_secs(8);
const MOST_TROUBLES: usize = 20;

fn broken(text: &str) -> ApiError {
    ApiError::new(ErrorCode::Internal, text)
}

pub struct Line<'a> {
    socket: WebSocket<TcpStream>,
    session: Option<String>,
    target: String,
    last: u64,
    until: Instant,
    stop: &'a dyn Fn() -> bool,
    /// What is being loaded right now.
    loading: HashSet<String>,
    /// When something last happened.
    moved: Instant,
    loaded: bool,
    /// What went wrong on the page, in words.
    pub troubles: Vec<String>,
}

impl<'a> Line<'a> {
    pub fn open(address: &str, until: Instant, stop: &'a dyn Fn() -> bool) -> Result<Self> {
        let door = address
            .strip_prefix("ws://")
            .and_then(|rest| rest.split('/').next())
            .unwrap_or_default();
        let stream = TcpStream::connect(door)?;
        stream.set_read_timeout(Some(Duration::from_secs(10)))?;
        let config = WebSocketConfig::default()
            .max_message_size(Some(64 << 20))
            .max_frame_size(Some(64 << 20));
        let (socket, _) = client::client_with_config(address, stream, Some(config))
            .map_err(|error| broken("The browser did not answer.").with(error))?;
        // So that a stop is heard.
        socket
            .get_ref()
            .set_read_timeout(Some(Duration::from_millis(50)))?;
        let mut line = Self {
            socket,
            session: None,
            target: String::new(),
            last: 0,
            until,
            stop,
            loading: HashSet::new(),
            moved: Instant::now(),
            loaded: false,
            troubles: Vec::new(),
        };
        line.ask("Browser.setDownloadBehavior", json!({"behavior": "deny"}))?;
        let made = line.ask("Target.createTarget", json!({"url": "about:blank"}))?;
        line.target = made["targetId"].as_str().unwrap_or_default().to_owned();
        let about = json!({"targetId": line.target, "flatten": true});
        let met = line.ask("Target.attachToTarget", about)?;
        line.session = met["sessionId"].as_str().map(str::to_owned);
        for part in ["Page", "Runtime", "Log", "Network"] {
            line.ask(&format!("{part}.enable"), json!({}))?;
        }
        Ok(line)
    }

    fn trouble(&mut self, text: String) {
        let text: String = text.chars().take(400).collect();
        if self.troubles.len() < MOST_TROUBLES && !self.troubles.contains(&text) {
            self.troubles.push(text);
        }
    }

    /// One message, or nothing when none came for a moment.
    fn hear(&mut self) -> Result<Option<Value>> {
        if (self.stop)() {
            return Err(ApiError::new(ErrorCode::NotNow, "This was stopped."));
        }
        if Instant::now() > self.until {
            return Err(broken(
                "The page took longer than a minute, so the look at it ended.",
            ));
        }
        match self.socket.read() {
            Ok(Message::Text(text)) => Ok(serde_json::from_str(&text).ok()),
            Ok(_) => Ok(None),
            Err(Error::Io(error))
                if matches!(error.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) =>
            {
                Ok(None)
            }
            Err(error) => Err(broken("The browser went away.").with(error)),
        }
    }

    fn send(&mut self, what: &str, with: Value) -> Result<u64> {
        self.last += 1;
        let mut text = json!({"id": self.last, "method": what, "params": with});
        if let Some(session) = &self.session {
            text["sessionId"] = json!(session);
        }
        self.socket
            .send(Message::text(text.to_string()))
            .map_err(|error| broken("The browser went away.").with(error))?;
        Ok(self.last)
    }

    /// Asks the browser for something, and takes note of the news that come before the answer.
    pub fn ask(&mut self, what: &str, with: Value) -> Result<Value> {
        let id = self.send(what, with)?;
        loop {
            let Some(mut told) = self.hear()? else {
                continue;
            };
            if told["id"].as_u64() == Some(id) {
                if let Some(why) = told["error"]["message"].as_str() {
                    return Err(broken("The browser could not do that.").with(why));
                }
                return Ok(told["result"].take());
            }
            self.news(&told)?;
        }
    }

    fn news(&mut self, told: &Value) -> Result<()> {
        let about = &told["params"];
        let word = |value: &Value| value.as_str().unwrap_or_default().to_owned();
        let id = word(&about["requestId"]);
        match told["method"].as_str().unwrap_or_default() {
            "Page.loadEventFired" => self.loaded = true,
            "Page.javascriptDialogOpening" => {
                self.trouble(format!(
                    "The page opened a box: {}",
                    word(&about["message"])
                ));
                // Nobody is there to press it, and the page stands still until somebody does.
                self.send("Page.handleJavaScriptDialog", json!({"accept": true}))?;
            }
            "Runtime.exceptionThrown" => {
                let about = &about["exceptionDetails"];
                let more = word(&about["exception"]["description"]);
                let text = if more.is_empty() {
                    word(&about["text"])
                } else {
                    more
                };
                self.trouble(format!("Error: {text}"));
            }
            "Runtime.consoleAPICalled" if about["type"] == "error" => {
                let words: Vec<_> = about["args"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .map(|one| match (&one["value"], &one["description"]) {
                        (Value::String(text), _) | (Value::Null, Value::String(text)) => {
                            text.clone()
                        }
                        (value, _) => value.to_string(),
                    })
                    .collect();
                self.trouble(format!("Error in the console: {}", words.join(" ")));
            }
            "Network.requestWillBeSent" => {
                let address = word(&about["request"]["url"]);
                if address.starts_with("http") && !is_ours(&address) {
                    self.trouble(format!("The page wants {address}, and only the files of the project can be reached here."));
                }
                self.loading.insert(id);
                self.moved = Instant::now();
            }
            "Network.responseReceived" => {
                let (address, status) = (
                    word(&about["response"]["url"]),
                    &about["response"]["status"],
                );
                // Every browser asks for this one by itself.
                if status.as_u64().is_some_and(|status| status >= 400)
                    && is_ours(&address)
                    && !address.ends_with("/favicon.ico")
                {
                    self.trouble(format!("{address} answered with {status}."));
                }
            }
            "Network.loadingFinished" | "Network.loadingFailed" => {
                self.loading.remove(&id);
                self.moved = Instant::now();
            }
            _ => {}
        }
        Ok(())
    }

    /// Waits until the page has loaded and nothing more comes.
    pub fn settle(&mut self) -> Result<()> {
        let begin = Instant::now();
        self.moved = begin;
        while begin.elapsed() < LONGEST_WAIT {
            if let Some(told) = self.hear()? {
                self.news(&told)?;
            }
            if self.loaded && self.loading.is_empty() && self.moved.elapsed() > QUIET {
                break;
            }
        }
        Ok(())
    }

    pub fn go(&mut self, address: &str) -> Result<()> {
        self.loaded = false;
        let went = self.ask("Page.navigate", json!({"url": address}))?;
        if let Some(why) = went["errorText"].as_str() {
            return Err(broken("The page did not open.").with(why));
        }
        self.settle()
    }

    /// What a piece of script on the page gives back.
    pub fn run(&mut self, script: &str) -> Result<Value> {
        let about = json!({"expression": script, "returnByValue": true});
        let mut ran = self.ask("Runtime.evaluate", about)?;
        if ran.get("exceptionDetails").is_some() {
            return Err(broken("The page could not be read."));
        }
        Ok(ran["result"]["value"].take())
    }

    pub fn picture(&mut self) -> Result<Vec<u8>> {
        let about = json!({"format": "webp", "quality": 85});
        let taken = self.ask("Page.captureScreenshot", about)?;
        STANDARD
            .decode(taken["data"].as_str().unwrap_or_default())
            .map_err(|error| broken("The picture could not be taken.").with(error))
    }

    /// Asks the browser to go. Whoever started it makes sure of that.
    pub fn close(&mut self) {
        self.session = None;
        drop(self.send("Browser.close", json!({})));
    }
}

fn is_ours(address: &str) -> bool {
    address
        .strip_prefix("http://localhost")
        .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
}
