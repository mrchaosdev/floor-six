//! How the office talks to each maker. All of them get the same instructions, the same material and the same schema, and
//! answer with JSON. The same as `src/server/engines.ts`.

use super::{
    Office,
    check::{json_of, visible},
    trouble::{
        AGAIN, BOTH, DOWN, Fault, NOTHING, Problem, Result, declined, early, no_key, reported, word,
    },
};
use floor_model::Lines;
use futures_util::StreamExt;
use reqwest::{RequestBuilder, Response, Url};
use serde_json::{Map, Value, json};
use std::{
    hash::BuildHasher,
    time::{Duration, Instant},
};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(super) enum Name {
    Claude,
    Gpt,
    Gemini,
    DeepSeek,
    Glm,
    Other,
}

pub(super) const MAKERS: [Name; 6] = [
    Name::Claude,
    Name::Gpt,
    Name::Gemini,
    Name::DeepSeek,
    Name::Glm,
    Name::Other,
];

impl Name {
    pub fn id(self) -> &'static str {
        match self {
            Self::Claude => "claude",
            Self::Gpt => "gpt",
            Self::Gemini => "gemini",
            Self::DeepSeek => "deepseek",
            Self::Glm => "glm",
            Self::Other => "other",
        }
    }

    pub fn en(self) -> &'static str {
        match self {
            Self::Claude => "Claude",
            Self::Gpt => "GPT",
            Self::Gemini => "Gemini",
            Self::DeepSeek => "DeepSeek",
            Self::Glm => "GLM",
            Self::Other => "Other",
        }
    }

    /// “Other” is a word rather than a name, so it is translated.
    pub fn vi(self) -> &'static str {
        match self {
            Self::Other => "Hãng khác",
            _ => self.en(),
        }
    }

    /// What its three sizes are called in the settings, and the models behind them.
    fn sizes(self) -> [(&'static str, &'static str); 3] {
        match self {
            Self::Claude => [
                ("FLOOR_SIX_HAIKU", "claude-haiku-5-5"),
                ("FLOOR_SIX_SONNET", "claude-sonnet-5-6"),
                ("FLOOR_SIX_OPUS", "claude-opus-5-6"),
            ],
            Self::Gpt => [
                ("FLOOR_SIX_GPT_SMALL", "gpt-6-luna"),
                ("FLOOR_SIX_GPT_MEDIUM", "gpt-6.2-sol"),
                ("FLOOR_SIX_GPT_LARGE", "gpt-6.3-astra"),
            ],
            Self::Gemini => [
                ("FLOOR_SIX_GEMINI_SMALL", "gemini-3.5-flash-lite"),
                ("FLOOR_SIX_GEMINI_MEDIUM", "gemini-helium"),
                ("FLOOR_SIX_GEMINI_LARGE", "gemini-4-carbon"),
            ],
            Self::DeepSeek => [
                ("FLOOR_SIX_DEEPSEEK_SMALL", "deepseek-flash"),
                ("FLOOR_SIX_DEEPSEEK_MEDIUM", "deepseek-flash"),
                ("FLOOR_SIX_DEEPSEEK_LARGE", "deepseek-v4-pro"),
            ],
            Self::Glm => [
                ("FLOOR_SIX_GLM_SMALL", "glm-5.3-flash"),
                ("FLOOR_SIX_GLM_MEDIUM", "glm-5.3"),
                ("FLOOR_SIX_GLM_LARGE", "glm-5.4"),
            ],
            Self::Other => [("", "other:my-model"); 3],
        }
    }
}

/// Three sizes, cheapest first. They go by the names Claude gave them, whoever makes the model.
pub(super) const TIERS: [&str; 3] = ["haiku", "sonnet", "opus"];
const LARGE: usize = 2;

/// An API that talks like OpenAI, at an address somebody chose. The key belongs to that address and goes nowhere else.
#[derive(Clone, Debug)]
pub(super) struct Target {
    pub url: String,
    pub key: String,
    pub model: String,
}

/// Tokens of one call, as `Use` in `src/team/cost.ts`.
type Uses = Vec<Value>;

pub(super) enum Heard {
    /// Everything used so far. The last word replaces what came before.
    Used(Uses),
    Text(String),
    /// It starts over.
    Start,
}

pub(super) type Hear<'a> = &'a mut (dyn FnMut(Heard) + Send);

pub(super) struct Question<'a> {
    pub maker: Name,
    pub tier: usize,
    pub key: Option<&'a str>,
    pub other: Option<&'a Target>,
    pub system: String,
    pub input: String,
    pub schema: &'a Value,
    pub effort: &'a str,
}

/// For a question that costs nothing.
const QUICK: Duration = Duration::from_secs(8);
/// How long a key counts as good where asking costs money.
const PROVEN: Duration = Duration::from_secs(10 * 60);
const ANTHROPIC: &str = "2026-10-21";
/// An answer is never this long. Something else is sending.
const MOST: usize = 32 * 1024 * 1024;
/// Refusals in these categories are charged even when nothing was written.
const CHARGED: [&str; 3] = ["bio", "frontier_llm", "reasoning_extraction"];

fn number(value: &Value) -> u64 {
    value.as_u64().unwrap_or(0)
}

fn usage(model: &str, [input, output, read, write, write_long]: [u64; 5]) -> Value {
    json!({"model": model, "input": input, "output": output, "read": read, "write": write, "writeLong": write_long})
}

fn nothing_yet(model: &str) -> Uses {
    let mut one = usage(model, [0; 5]);
    one["partial"] = true.into();
    vec![one]
}

fn claude_use(model: &str, counts: &Value) -> Value {
    let long = number(&counts["cache_creation"]["ephemeral_1h_input_tokens"]);
    let write = number(&counts["cache_creation_input_tokens"]).saturating_sub(long);
    let [input, output, read] = ["input_tokens", "output_tokens", "cache_read_input_tokens"]
        .map(|name| number(&counts[name]));
    usage(model, [input, output, read, write, long])
}

/// Everything one Claude answer is charged for. When a model declined and another one stepped in, both are in here, each at its own price.
fn claude_uses(message: &Value, asked: &str) -> Uses {
    let model = message["model"].as_str().unwrap_or(asked);
    let counts = &message["usage"];
    let refused = message["stop_reason"] == "refusal";
    let details = &message["stop_details"];
    let why = (details["type"] == "refusal")
        .then(|| details["category"].as_str())
        .flatten();
    let mark = |mut one: Value, declined: bool, category: Option<&str>| {
        if counts["inference_geo"] == "us" {
            one["us"] = true.into();
        }
        if declined && one["output"] == 0 && !category.is_some_and(|it| CHARGED.contains(&it)) {
            one["free"] = true.into();
        }
        one
    };
    let all = counts["iterations"].as_array();
    let tries: Vec<&Value> = all
        .into_iter()
        .flatten()
        .filter(|it| it["type"] == "message" || it["type"] == "fallback_message")
        .collect();
    // Without a second model the totals say it all.
    if !tries.iter().any(|it| it["type"] == "fallback_message") {
        return vec![mark(claude_use(model, counts), refused, why)];
    }
    let blocks = message["content"].as_array();
    let handed: Vec<&Value> = blocks
        .into_iter()
        .flatten()
        .filter(|block| block["type"] == "fallback")
        .collect();
    let last = tries.len() - 1;
    let of = |(at, it): (usize, &&Value)| {
        let category = if at == last {
            why
        } else {
            handed
                .get(at)
                .and_then(|block| block["trigger"]["category"].as_str())
        };
        let one = claude_use(it["model"].as_str().unwrap_or(asked), it);
        mark(one, at != last || refused, category)
    };
    tries.iter().enumerate().map(of).collect()
}

/// OpenAI counts cached tokens and thinking inside the totals.
fn gpt_use(model: &str, counts: &Value) -> Value {
    let details = &counts["input_tokens_details"];
    let (read, wrote) = (
        number(&details["cached_tokens"]),
        number(&details["cache_write_tokens"]),
    );
    let long = number(&details["cache_write_tokens_details"]["ttl_12h_tokens"]);
    let input = number(&counts["input_tokens"]).saturating_sub(read + wrote);
    let output = number(&counts["output_tokens"]);
    usage(
        model,
        [input, output, read, wrote.saturating_sub(long), long],
    )
}

/// Gemini counts thinking next to the answer, and charges both as written.
fn gemini_use(model: &str, counts: &Value) -> Value {
    let of = |name: &str| number(&counts[name]);
    let read = of("total_cached_tokens");
    let output = of("total_output_tokens") + of("total_thought_tokens");
    let input = of("total_input_tokens").saturating_sub(read);
    usage(model, [input, output, read, 0, 0])
}

/// Cached tokens are counted inside the prompt, thinking inside the answer.
fn compatible_use(model: &str, counts: &Value) -> Value {
    let read = counts["prompt_tokens_details"]["cached_tokens"]
        .as_u64()
        .unwrap_or_else(|| number(&counts["prompt_cache_hit_tokens"]));
    let input = number(&counts["prompt_tokens"]).saturating_sub(read);
    usage(
        model,
        [input, number(&counts["completion_tokens"]), read, 0, 0],
    )
}

/// Whether it is an address of the web.
pub(super) fn is_web(text: &str) -> bool {
    Url::parse(text).is_ok_and(|url| matches!(url.scheme(), "http" | "https"))
}

/// An answer that says no. Never more of it than a page can show.
async fn refused(answer: Response) -> Fault {
    let status = answer.status().as_u16();
    // Whole seconds. A date is too rare to be read.
    let wait = answer
        .headers()
        .get("retry-after")
        .and_then(|value| value.to_str().ok()?.trim().parse::<f64>().ok())
        .filter(|seconds| *seconds > 0.0)
        .map(|seconds| seconds.ceil().min(3600.0) as u64);
    let mut all = Vec::new();
    let mut pieces = answer.bytes_stream();
    while let Some(Ok(piece)) = pieces.next().await {
        all.extend_from_slice(&piece);
        if all.len() > 64 * 1024 {
            break;
        }
    }
    let body: Value = serde_json::from_slice(&all).unwrap_or_default();
    // Gemini may put it into a list.
    let body = body.get(0).unwrap_or(&body);
    let error = body.get("error").unwrap_or(body);
    let message = error["message"].as_str().or(error.as_str());
    let text = || String::from_utf8_lossy(&all).chars().take(300).collect();
    Fault::Said {
        status: Some(status),
        code: word(&error["code"]),
        kind: word(&error["type"]),
        message: message.map_or_else(text, ToOwned::to_owned),
        wait,
    }
}

/// Sends it. The office tries again by itself, where you can see it, so nothing here does.
async fn send(call: RequestBuilder) -> Result<Response> {
    let answer = call.send().await.map_err(|_| Fault::Nobody)?;
    // It could carry the key to somewhere else, so nobody follows it.
    if answer.status().is_redirection() {
        return Err(Fault::Nobody);
    }
    if !answer.status().is_success() {
        return Err(refused(answer).await);
    }
    Ok(answer)
}

/// The events of an answer, one after the other.
struct Events {
    pieces: std::pin::Pin<
        Box<dyn futures_util::Stream<Item = reqwest::Result<axum::body::Bytes>> + Send>,
    >,
    lines: Lines,
    ready: std::collections::VecDeque<String>,
    size: usize,
}

impl Events {
    fn new(answer: Response) -> Self {
        Self {
            pieces: Box::pin(answer.bytes_stream()),
            lines: Lines::default(),
            ready: std::collections::VecDeque::new(),
            size: 0,
        }
    }

    async fn next(&mut self) -> Result<Option<Value>> {
        loop {
            if let Some(data) = self.ready.pop_front() {
                if data.trim() == "[DONE]" {
                    return Ok(None);
                }
                return serde_json::from_str(&data)
                    .map(Some)
                    .map_err(|_| Fault::Unread);
            }
            let Some(piece) = self.pieces.next().await else {
                return Ok(None);
            };
            let piece = piece.map_err(|_| Fault::Cut)?;
            self.size += piece.len();
            if self.size > MOST {
                return Err(Fault::Unread);
            }
            self.ready.extend(self.lines.add(&piece));
        }
    }
}

/// What was in the middle of an answer instead of a piece of it.
fn midway(error: &Value) -> Fault {
    Fault::Said {
        status: None,
        code: word(&error["code"]),
        kind: word(&error["type"]),
        message: error["message"]
            .as_str()
            .map_or_else(|| error.to_string(), ToOwned::to_owned),
        wait: None,
    }
}

impl Office {
    fn set(&self, name: &str) -> Option<String> {
        (self.env)(name).filter(|value| !value.is_empty())
    }

    /// What was typed on the page, else what the server is set up with. Never half of each.
    fn other_at(&self, typed: Option<&Target>) -> Option<Target> {
        typed.cloned().or_else(|| {
            Some(Target {
                url: self.set("FLOOR_SIX_OTHER_URL")?,
                model: self.set("FLOOR_SIX_OTHER_MODEL")?,
                key: self.set("FLOOR_SIX_OTHER_KEY").unwrap_or_default(),
            })
        })
    }

    fn model(&self, maker: Name, tier: usize, other: Option<&Target>) -> String {
        let (name, usual) = maker.sizes()[tier];
        match maker {
            // One model serves all three sizes. The mark in front keeps it from being given somebody’s price.
            Name::Other => self
                .other_at(other)
                .map_or_else(|| usual.into(), |at| format!("other:{}", at.model)),
            _ => (self.env)(name).unwrap_or_else(|| usual.into()),
        }
    }

    /// The model behind every maker and size.
    pub(super) fn models(&self, other: Option<&Target>) -> Value {
        let of = |maker: Name| {
            let sizes = (0..TIERS.len())
                .map(|tier| (TIERS[tier].into(), self.model(maker, tier, other).into()));
            (maker.id().to_owned(), Value::Object(sizes.collect()))
        };
        Value::Object(MAKERS.into_iter().map(of).collect::<Map<_, _>>())
    }

    /// A call to a maker with an address of its own, signed with the key from the form, else the one on the server.
    fn call(
        &self,
        maker: Name,
        key: Option<&str>,
        post: bool,
        path: &str,
    ) -> Result<RequestBuilder> {
        let (base, usual, names): (_, _, &[&str]) = match maker {
            Name::Claude => (
                "ANTHROPIC_BASE_URL",
                "https://api.anthropic.com",
                &["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"],
            ),
            Name::Gpt => (
                "OPENAI_BASE_URL",
                "https://api.openai.com/v1",
                &["OPENAI_API_KEY"],
            ),
            _ => (
                "GOOGLE_GEMINI_BASE_URL",
                "https://generativelanguage.googleapis.com",
                &["GEMINI_API_KEY", "GOOGLE_API_KEY"],
            ),
        };
        let key = key
            .map(ToOwned::to_owned)
            .or_else(|| names.iter().find_map(|name| self.set(name)))
            .ok_or_else(|| no_key(maker))?;
        let base = self.set(base).unwrap_or_else(|| usual.into());
        let at = format!("{}{path}", base.trim_end_matches('/'));
        let call = if post {
            self.shared.client.post(at)
        } else {
            self.shared.client.get(at)
        };
        Ok(match maker {
            Name::Claude => call.bearer_auth(key).header("anthropic-version", ANTHROPIC),
            Name::Gpt => call.bearer_auth(key),
            _ => call.header("x-goog-api-key", key),
        })
    }

    /// Where the three makers that talk like OpenAI are, and the key for each.
    fn endpoint(&self, maker: Name, key: Option<&str>, other: Option<&Target>) -> Result<Target> {
        let (base, usual, own) = match maker {
            // What was typed is never topped up from the server: half of one and half of the other could send a key astray.
            Name::Other => {
                let found = self.other_at(other).ok_or_else(|| {
                    Problem::new(
                        "There is no address and model for Other yet.",
                        "Hãng khác chưa có địa chỉ và tên model.",
                        DOWN,
                    )
                })?;
                if !is_web(&found.url) {
                    return Err(Problem::new(
                        "That address is not a web address. It starts with http:// or https://.",
                        "Địa chỉ đó không phải địa chỉ web. Nó bắt đầu bằng http:// hoặc https://.",
                        DOWN,
                    )
                    .into());
                }
                return Ok(found);
            }
            Name::DeepSeek => (
                "DEEPSEEK_BASE_URL",
                "https://api.deepseek.com",
                "DEEPSEEK_API_KEY",
            ),
            _ => (
                "ZAI_BASE_URL",
                "https://api.z.ai/api/paas/v4",
                "ZAI_API_KEY",
            ),
        };
        let key = key
            .map(ToOwned::to_owned)
            .or_else(|| self.set(own))
            .ok_or_else(|| no_key(maker))?;
        let url = self.set(base).unwrap_or_else(|| usual.into());
        Ok(Target {
            url,
            key,
            model: String::new(),
        })
    }

    async fn compatible(&self, at: &Target, path: &str, body: Option<&Value>) -> Result<Response> {
        let address = format!("{}{path}", at.url.trim_end_matches('/'));
        let mut call = match body {
            Some(body) => self.shared.client.post(address).json(body),
            None => self.shared.client.get(address),
        };
        if !at.key.is_empty() {
            call = call.bearer_auth(&at.key);
        }
        send(call.header("accept", "application/json")).await
    }

    /// The names an address says it has. Nothing when it answers something else.
    async fn listed(&self, at: &Target) -> Result<Option<Vec<String>>> {
        let ask = async {
            let answer = self.compatible(at, "/models", None).await?;
            answer.bytes().await.map_err(|_| Fault::Nobody)
        };
        let body = tokio::time::timeout(QUICK, ask)
            .await
            .map_err(|_| Fault::Nobody)??;
        let body: Value = serde_json::from_slice(&body).map_err(|_| Fault::Unread)?;
        let names = |all: &Vec<Value>| all.iter().map(|one| word(&one["id"])).collect();
        Ok(body["data"].as_array().map(names))
    }

    /// What an address of your own has to offer, so the model can be picked rather than remembered.
    pub(super) async fn list_other(&self, other: &Target) -> Result<Vec<String>> {
        let at = self.endpoint(Name::Other, None, Some(other))?;
        let mut names = self.listed(&at).await?.unwrap_or_default();
        names.truncate(200);
        Ok(names)
    }

    /// Is the key good, and is the model there? Listing models costs nothing.
    async fn reach_compatible(
        &self,
        maker: Name,
        key: Option<&str>,
        other: Option<&Target>,
    ) -> Result<()> {
        let at = self.endpoint(maker, key, other)?;
        let listed = match self.listed(&at).await {
            Ok(Some(listed)) => listed,
            Ok(None) => {
                return Err(Problem::new(
                    format!("{}: that address does not list its models.", maker.en()),
                    format!("{}: địa chỉ đó không liệt kê model.", maker.vi()),
                    NOTHING,
                )
                .into());
            }
            Err(Fault::Said {
                status: Some(404), ..
            }) if maker == Name::Other => {
                return Err(Problem::new(
                    "Nothing answers at that address. It usually ends in /v1.",
                    "Địa chỉ đó không trả lời đúng. Thường nó kết thúc bằng /v1.",
                    DOWN,
                )
                .into());
            }
            // Z.ai does not say it can list models. If it cannot, one word from the cheapest model is the cheapest proof.
            Err(Fault::Said {
                status: Some(404), ..
            }) if maker == Name::Glm => return self.prove(&at).await,
            Err(fault) => return Err(fault),
        };
        if maker != Name::Other {
            return Ok(());
        }
        let wanted = at.model;
        if wanted.is_empty() {
            return Err(
                Problem::new("Pick or type a model.", "Chọn hoặc gõ tên một model.", DOWN).into(),
            );
        }
        // Ollama adds ":latest" to a name typed without a tag.
        let latest = format!("{wanted}:latest");
        if listed.contains(&wanted) || listed.contains(&latest) {
            return Ok(());
        }
        let has = listed.iter().take(5).cloned().collect::<Vec<_>>();
        let has = if has.is_empty() {
            "-".into()
        } else {
            has.join(", ")
        };
        Err(Problem::new(
            format!("That address has no model called {wanted}. It has: {has}"),
            format!("Địa chỉ đó không có model tên {wanted}. Nó có: {has}"),
            DOWN,
        )
        .into())
    }

    /// The page asks on every load, and this way of asking is paid for. So a key that was good is not asked again for a while.
    async fn prove(&self, at: &Target) -> Result<()> {
        let mark = self.shared.marks.hash_one((&at.url, &at.key));
        let known = |proven: &std::collections::HashMap<u64, Instant>| {
            proven.get(&mark).is_some_and(|at| at.elapsed() < PROVEN)
        };
        if known(&super::held(&self.shared.proven)) {
            return Ok(());
        }
        let body = json!({"model": self.model(Name::Glm, 0, None), "messages": [{"role": "user", "content": "Hi"}], "max_tokens": 1});
        let asked = self.compatible(at, "/chat/completions", Some(&body));
        tokio::time::timeout(QUICK, asked)
            .await
            .map_err(|_| Fault::Nobody)??;
        super::held(&self.shared.proven).insert(mark, Instant::now());
        Ok(())
    }

    /// Asks for one model by name or for the list, which costs nothing and shows that the key works.
    pub(super) async fn reach(
        &self,
        maker: Name,
        key: Option<&str>,
        other: Option<&Target>,
    ) -> Result<()> {
        let folder = match maker {
            Name::Claude => "/v1/models",
            Name::Gpt => "/models",
            Name::Gemini => "/v1/models",
            _ => return self.reach_compatible(maker, key, other).await,
        };
        let path = format!("{folder}/{}", self.model(maker, LARGE, None));
        let call = self.call(maker, key, false, &path)?.timeout(QUICK);
        send(call).await.map(|_| ())
    }

    /// The JSON of the answer, or nothing when it did not fit the schema and asking again may help.
    pub(super) async fn ask(
        &self,
        question: &Question<'_>,
        hear: Hear<'_>,
    ) -> Result<Option<Value>> {
        let said = match question.maker {
            Name::Claude => self.ask_claude(question, hear).await?,
            Name::Gpt => Some(self.ask_gpt(question, hear).await?),
            Name::Gemini => Some(self.ask_gemini(question, hear).await?),
            _ => return self.ask_compatible(question, hear).await,
        };
        let Some(said) = said else { return Ok(None) };
        if said.is_empty() {
            let empty = Problem::new("The answer was empty.", "Câu trả lời trống.", AGAIN);
            return Err(empty.into());
        }
        serde_json::from_str(&said)
            .map(Some)
            .map_err(|_| Fault::Unread)
    }

    async fn ask_claude(&self, question: &Question<'_>, hear: Hear<'_>) -> Result<Option<String>> {
        let Question {
            tier, key, effort, ..
        } = *question;
        let maker = Name::Claude;
        let model = self.model(maker, tier, None);
        let mut body = json!({"model": model, "max_tokens": 16_000});
        let mut call = self.call(maker, key, true, "/v1/messages")?;
        // Another Claude model steps in when one declines. Haiku has none, and a gateway may not know the option.
        if !model.contains("haiku") && self.set("ANTHROPIC_BASE_URL").is_none() {
            body["fallbacks"] = "default".into();
            call = call.header("anthropic-beta", "server-side-fallback-2026-07-01");
        }
        body["output_config"] =
            json!({"effort": effort, "format": {"type": "json_schema", "schema": question.schema}});
        body["system"] = question.system.as_str().into();
        body["messages"] = json!([{"role": "user", "content": question.input}]);
        body["stream"] = true.into();
        let mut events = Events::new(send(call.json(&body)).await?);
        let (mut message, mut text) = (Value::Null, String::new());
        loop {
            let Some(event) = events.next().await? else {
                return Err(Fault::Cut);
            };
            match event["type"].as_str() {
                Some("error") => return Err(midway(&event["error"])),
                Some("message_start") => {
                    message = event["message"].clone();
                    message["content"] = json!([]);
                    // Reading is charged from here on, whatever happens next. The full count replaces this at the end.
                    let name = message["model"].as_str().unwrap_or(&model);
                    let mut one = claude_use(name, &message["usage"]);
                    one["partial"] = true.into();
                    hear(Heard::Used(vec![one]));
                }
                Some("content_block_start") => {
                    let block = &event["content_block"];
                    if block["type"] == "text" {
                        // Only the last text counts.
                        text.clear();
                        hear(Heard::Start);
                    }
                    if block["type"] == "fallback"
                        && let Some(name) = block["to"]["model"].as_str()
                    {
                        message["model"] = name.into();
                    }
                    if let Some(content) = message["content"].as_array_mut() {
                        content.push(block.clone());
                    }
                }
                Some("content_block_delta") if event["delta"]["type"] == "text_delta" => {
                    let more = event["delta"]["text"].as_str().unwrap_or_default();
                    text.push_str(more);
                    hear(Heard::Text(more.into()));
                }
                Some("message_delta") => {
                    for name in ["stop_reason", "stop_details"] {
                        message[name] = event["delta"][name].clone();
                    }
                    // Totals of the whole message, left out when they do not apply.
                    for (name, count) in event["usage"].as_object().into_iter().flatten() {
                        if !count.is_null() {
                            message["usage"][name] = count.clone();
                        }
                    }
                }
                Some("message_stop") => break,
                _ => {}
            }
        }
        // Before anything can go wrong with the answer: a useless one costs the same.
        hear(Heard::Used(claude_uses(&message, &model)));
        match message["stop_reason"].as_str().unwrap_or("null") {
            "end_turn" => Ok(Some(text)),
            "schema_enforcement_failed" => Ok(None),
            "refusal" => Err(declined(maker).into()),
            stop => Err(early(maker, stop, NOTHING).into()),
        }
    }

    async fn ask_gpt(&self, question: &Question<'_>, hear: Hear<'_>) -> Result<String> {
        let maker = Name::Gpt;
        let model = self.model(maker, question.tier, None);
        let mut body = json!({
            "model": model, "instructions": question.system, "input": question.input, "stream": true, "store": false, "max_output_tokens": 16_000,
            "reasoning": {"effort": question.effort},
            "text": {"format": {"type": "json_schema", "name": "answer", "strict": true, "schema": question.schema}},
        });
        // Storing a prompt costs extra, and no two of these are the same.
        if model.starts_with("gpt-6") || model.starts_with("gpt-5.6") {
            body["prompt_cache_options"] = json!({"mode": "explicit"});
        }
        let call = self.call(maker, question.key, true, "/responses")?;
        let mut events = Events::new(send(call.json(&body)).await?);
        // OpenAI only says what was used at the end.
        hear(Heard::Used(nothing_yet(&model)));
        hear(Heard::Start);
        let mut said = String::new();
        while let Some(event) = events.next().await? {
            let kind = event["type"].as_str().unwrap_or_default();
            match kind {
                "response.output_text.delta" => {
                    let more = event["delta"].as_str().unwrap_or_default();
                    said.push_str(more);
                    hear(Heard::Text(more.into()));
                }
                "error" => {
                    let inner = event.get("error").filter(|error| error.is_object());
                    return Err(reported(maker, inner.unwrap_or(&event)).into());
                }
                "response.completed" | "response.incomplete" | "response.failed" => {
                    let response = &event["response"];
                    if response["usage"].is_object() {
                        let name = response["model"].as_str().unwrap_or(&model);
                        hear(Heard::Used(vec![gpt_use(name, &response["usage"])]));
                    }
                    if kind == "response.failed" {
                        return Err(reported(maker, &response["error"]).into());
                    }
                    if kind == "response.incomplete" {
                        let why = response["incomplete_details"]["reason"].as_str();
                        return Err(match why {
                            Some("content_filter") => declined(maker),
                            why => early(maker, why.unwrap_or("unknown"), NOTHING),
                        }
                        .into());
                    }
                    let output = response["output"].as_array().into_iter().flatten();
                    let mut parts =
                        output.flat_map(|item| item["content"].as_array().into_iter().flatten());
                    if parts.any(|part| part["type"] == "refusal") {
                        return Err(declined(maker).into());
                    }
                    return Ok(said);
                }
                _ => {}
            }
        }
        Err(Fault::Cut)
    }

    async fn ask_gemini(&self, question: &Question<'_>, hear: Hear<'_>) -> Result<String> {
        let maker = Name::Gemini;
        let model = self.model(maker, question.tier, None);
        let body = json!({
            "model": model, "input": question.input, "system_instruction": question.system, "stream": true, "store": false,
            "generation_config": {"thinking_level": question.effort, "max_output_tokens": 16_000},
            "response_format": {"type": "text", "mime_type": "application/json", "schema": question.schema},
        });
        let call = self.call(maker, question.key, true, "/v1/interactions")?;
        let call = call.header("accept", "text/event-stream");
        let mut events = Events::new(send(call.json(&body)).await?);
        hear(Heard::Used(nothing_yet(&model)));
        hear(Heard::Start);
        let mut said = String::new();
        while let Some(event) = events.next().await? {
            match event["event_type"].as_str() {
                Some("step.delta") if event["delta"]["type"] == "text" => {
                    let more = event["delta"]["text"].as_str().unwrap_or_default();
                    said.push_str(more);
                    hear(Heard::Text(more.into()));
                }
                Some("error") => return Err(reported(maker, &event["error"]).into()),
                Some("interaction.completed") => {
                    let done = &event["interaction"];
                    if done["usage"].is_object() {
                        hear(Heard::Used(vec![gemini_use(&model, &done["usage"])]));
                    }
                    return match done["status"].as_str().unwrap_or("unknown") {
                        "completed" => Ok(said),
                        status @ ("failed" | "cancelled") => {
                            Err(early(maker, status, AGAIN).into())
                        }
                        status => Err(early(maker, status, NOTHING).into()),
                    };
                }
                _ => {}
            }
        }
        Err(Fault::Cut)
    }

    /// DeepSeek, GLM and everything else that talks like OpenAI. They only promise JSON, not our shape, so the schema goes
    /// into the instructions and the answer is checked here.
    async fn ask_compatible(
        &self,
        question: &Question<'_>,
        hear: Hear<'_>,
    ) -> Result<Option<Value>> {
        let Question {
            maker,
            tier,
            key,
            other,
            schema,
            ..
        } = *question;
        let at = self.endpoint(maker, key, other)?;
        let model = self.model(maker, tier, other);
        let sent = model.strip_prefix("other:").unwrap_or(&model);
        let system = format!(
            "{}\n\nAnswer with one JSON object and nothing else, without code fences. It must follow this JSON Schema:\n{schema}",
            question.system
        );
        let plain = json!({
            "model": sent, "stream": true,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": question.input}],
        });
        let mut body = plain.clone();
        body["response_format"] = json!({"type": "json_object"});
        // GLM puts the usage on its last piece without being asked.
        if maker != Name::Glm {
            body["stream_options"] = json!({"include_usage": true});
        }
        // A server of your own has its own limits. Thinking is switched off there, or a small context is all thought and no answer.
        if maker == Name::Other {
            body["reasoning_effort"] = "none".into();
        } else {
            body["max_tokens"] = 16_000.into();
            if maker == Name::DeepSeek && tier == 0 {
                body["thinking"] = json!({"type": "disabled"});
            } else {
                let effort = if question.effort == "low" {
                    "low"
                } else {
                    "high"
                };
                body["reasoning_effort"] = effort.into();
            }
        }
        const TALK: &str = "/chat/completions";
        let answer = match self.compatible(&at, TALK, Some(&body)).await {
            // Not every server of your own knows these three.
            Err(Fault::Said {
                status: Some(400 | 422),
                ..
            }) if maker == Name::Other => self.compatible(&at, TALK, Some(&plain)).await?,
            answer => answer?,
        };
        hear(Heard::Used(nothing_yet(&model)));
        hear(Heard::Start);
        let mut events = Events::new(answer);
        let (mut said, mut shown, mut stop) = (String::new(), String::new(), None);
        while let Some(chunk) = events.next().await? {
            if !chunk["error"].is_null() {
                return Err(midway(&chunk["error"]));
            }
            if chunk["usage"].is_object() {
                hear(Heard::Used(vec![compatible_use(&model, &chunk["usage"])]));
            }
            let choice = &chunk["choices"][0];
            // Thinking arrives next to the answer, as reasoning_content. It is never shown.
            if let Some(more) = choice["delta"]["content"]
                .as_str()
                .filter(|more| !more.is_empty())
            {
                said.push_str(more);
                let draft = visible(&said);
                // A closing tag on its own shows only now that what came before it was thinking.
                if !draft.starts_with(&shown) {
                    hear(Heard::Start);
                    shown.clear();
                }
                if draft.len() > shown.len() {
                    hear(Heard::Text(draft[shown.len()..].into()));
                    shown = draft.into();
                }
            }
            if let Some(why) = choice["finish_reason"].as_str() {
                stop = Some(why.to_owned());
            }
        }
        match stop.as_deref() {
            None => Err(Fault::Cut),
            // Blank, not JSON or the wrong shape: all of these are asked again.
            Some("stop") => Ok(json_of(&said, schema)),
            Some("content_filter" | "sensitive") => Err(declined(maker).into()),
            Some(why @ ("insufficient_system_resource" | "network_error" | "aborted")) => {
                Err(early(maker, why, BOTH).into())
            }
            Some("length") if maker == Name::Other => Err(Problem::new("The model ran out of room before it finished. Raise its context length or pick another model.", "Model hết chỗ trước khi trả lời xong. Hãy tăng context length của nó hoặc chọn model khác.", NOTHING).into()),
            Some(why) => Err(early(maker, why, NOTHING).into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_model_that_stepped_in_is_on_the_bill_next_to_the_one_that_declined() {
        let message = json!({
            "model": "b", "stop_reason": "end_turn", "stop_details": null, "content": [{"type": "fallback", "trigger": {"category": "cyber"}}],
            "usage": {"input_tokens": 9, "output_tokens": 9, "inference_geo": "us", "iterations": [
                {"type": "message", "model": "a", "input_tokens": 10, "output_tokens": 0},
                {"type": "fallback_message", "model": "b", "input_tokens": 11, "output_tokens": 5, "cache_creation_input_tokens": 7, "cache_creation": {"ephemeral_1h_input_tokens": 3}},
            ]},
        });
        let uses = claude_uses(&message, "a");
        assert_eq!(
            uses[0],
            json!({"model": "a", "input": 10, "output": 0, "read": 0, "write": 0, "writeLong": 0, "us": true, "free": true})
        );
        assert_eq!(
            uses[1],
            json!({"model": "b", "input": 11, "output": 5, "read": 0, "write": 4, "writeLong": 3, "us": true})
        );
        let mut charged = message;
        charged["content"][0]["trigger"]["category"] = "bio".into();
        assert!(claude_uses(&charged, "a")[0].get("free").is_none());
    }
}
