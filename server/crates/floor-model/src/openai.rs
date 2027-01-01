//! Every maker that speaks the Chat Completions of OpenAI: OpenAI itself, Gemini, DeepSeek, GLM, Ollama, and an address
//! that the person fills in. They all differ a little, so this takes what comes and leans on nothing that only one of them does.

use crate::{
    Count, End, Hear, Maker, Message, Part, Piece, Question, Reply, Who,
    net::{Wait, client, events, lost, offline, short, strange, whole},
};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, OwnModel, Price},
};
use futures_util::future::BoxFuture;
use reqwest::{Client, RequestBuilder, Response, StatusCode, Url, header};
use serde_json::{Map, Value, json};
use std::collections::BTreeMap;

/// A maker writes its thoughts into one of these. DeepSeek wants them back as long as a tool is in use.
const THOUGHTS: [&str; 2] = ["reasoning_content", "reasoning"];
/// Something of the maker next to a call. Gemini signs its calls here, and takes no result of one that lost its signature.
const EXTRA: &str = "extra_content";
/// Where Gemini speaks like OpenAI.
const GEMINI: &str = "https://generativelanguage.googleapis.com/v1beta/openai";

pub struct OpenAi {
    client: Client,
    name: String,
    address: String,
    key: String,
    /// What the field for the longest answer is called there.
    most: &'static str,
    /// What the person says its models cost.
    prices: Vec<OwnModel>,
}

/// Tokens for so many bytes, when a maker does not say. Rather too many than too few.
const BYTES: usize = 3;
/// Of a list of models. More than this and nobody finds theirs.
const MOST_MODELS: usize = 500;

fn refused(status: Option<StatusCode>, body: &Value) -> ApiError {
    // Gemini puts it into a list.
    let body = body.get(0).unwrap_or(body);
    let error = &body["error"];
    // Some only send a sentence.
    let words = error["message"].as_str().or(error.as_str());
    let kinds = [&error["code"], &error["type"]];
    let is = |kind: &str| kinds.iter().any(|one| one.as_str() == Some(kind));
    let status = status.map_or(0, |status| status.as_u16());
    let (code, message) = if status == 402 || is("insufficient_quota") {
        (ErrorCode::Budget, "The account at the maker has no credit.")
    } else if status == 401
        || is("invalid_api_key")
        // Gemini says it with the number of a question that it did not understand.
        || (status == 400 && words.is_some_and(|words| words.to_lowercase().contains("api key")))
    {
        (ErrorCode::BadKey, "The maker did not accept the key.")
    } else if status == 403
        // Gemini's way to say that a free key does not get this model. Waiting does not help.
        || (status == 429 && words.is_some_and(|words| words.contains("limit: 0,") || words.contains("limit: 0 ")))
    {
        (ErrorCode::BadKey, "The key may not use this model.")
    } else if status == 404 {
        (
            ErrorCode::BadRequest,
            "The maker does not have this model, or the address is wrong.",
        )
    } else if matches!(status, 0 | 408 | 409 | 429 | 500..) {
        (ErrorCode::Offline, "The maker is too busy at the moment.")
    } else {
        (
            ErrorCode::BadRequest,
            "The maker did not understand the question.",
        )
    };
    ApiError::new(code, message)
        .with(words.map_or_else(|| format!("Status {status}"), ToOwned::to_owned))
}

/// One of ours can be several of theirs: every result is a message of its own.
fn messages(one: &Message) -> Vec<Value> {
    let texts = one.parts.iter().filter_map(|part| match part {
        Part::Text(text) if !text.trim().is_empty() => Some(text.as_str()),
        _ => None,
    });
    let text = texts.collect::<Vec<_>>().join("\n\n");
    if one.who == Who::Us {
        // Results come first, right after the calls they belong to.
        let mut all: Vec<Value> = one
            .parts
            .iter()
            .filter_map(|part| match part {
                Part::Result { call, text, failed } => {
                    // There is no field that says so.
                    let text = if *failed {
                        format!("This failed.\n{text}")
                    } else {
                        text.clone()
                    };
                    Some(json!({"role": "tool", "tool_call_id": call, "content": text}))
                }
                _ => None,
            })
            .collect();
        if !text.is_empty() {
            all.push(json!({"role": "user", "content": text}));
        }
        return all;
    }
    // Only our own, never the block of another maker.
    let own = || {
        one.parts.iter().filter_map(|part| match part {
            Part::Own(Value::Object(own)) => Some(own),
            _ => None,
        })
    };
    let calls: Vec<Value> = one
        .parts
        .iter()
        .filter_map(|part| match part {
            Part::Call { id, tool, input } => {
                let mut call = json!({
                    "id": id,
                    "type": "function",
                    "function": {"name": tool, "arguments": input.to_string()},
                });
                if let Some(extra) = own().find_map(|own| own.get(EXTRA)?.get(id)) {
                    call[EXTRA] = extra.clone();
                }
                Some(call)
            }
            _ => None,
        })
        .collect();
    let mut message = Map::new();
    message.insert("role".into(), "assistant".into());
    message.insert("content".into(), text.into());
    if !calls.is_empty() {
        message.insert("tool_calls".into(), calls.into());
    }
    for own in own() {
        for field in THOUGHTS {
            if let Some(thought) = own.get(field) {
                message.insert(field.into(), thought.clone());
            }
        }
    }
    vec![message.into()]
}

/// Without `most` it is up to the maker how long an answer may get.
fn body(question: &Question, most: Option<&str>) -> Value {
    let mut all = vec![json!({"role": "system", "content": question.system})];
    all.extend(question.messages.iter().flat_map(messages));
    let mut body = json!({
        "model": question.model,
        "messages": all,
        "stream": true,
        // Without this nobody says what it cost.
        "stream_options": {"include_usage": true},
    });
    if let Some(most) = most {
        body[most] = question.most.into();
    }
    if !question.tools.is_empty() {
        let tools = question.tools.iter().map(|tool| {
            json!({
                "type": "function",
                "function": {"name": tool.name, "description": tool.about, "parameters": tool.input},
            })
        });
        body["tools"] = tools.collect::<Vec<_>>().into();
    }
    body
}

#[derive(Default)]
struct Wanted {
    /// The number it has there.
    index: u64,
    id: String,
    tool: String,
    input: String,
    extra: Option<Value>,
}

/// An answer while it is being written.
#[derive(Default)]
struct Writing {
    text: String,
    thoughts: BTreeMap<&'static str, String>,
    calls: Vec<Wanted>,
    count: Count,
    end: Option<String>,
    refuses: bool,
}

impl Writing {
    fn count(&mut self, usage: &Value) {
        let of = |value: &Value| value.as_u64().unwrap_or(0);
        // The second name is the one of DeepSeek.
        let cached = of(&usage["prompt_tokens_details"]["cached_tokens"])
            .max(of(&usage["prompt_cache_hit_tokens"]));
        self.count = Count {
            // What came from the cache is part of the prompt here.
            input: of(&usage["prompt_tokens"]).saturating_sub(cached),
            cached,
            // Thoughts are paid for as well, and where they are not in the answer they are at least in the sum.
            output: of(&usage["completion_tokens"])
                .max(of(&usage["total_tokens"]).saturating_sub(of(&usage["prompt_tokens"]))),
            ..Count::default()
        };
    }

    /// Nobody said what was used. Nothing at all would let a limit pass that was reached long ago.
    fn guess(&mut self, question: &Question) {
        let tokens = |bytes: usize| bytes.div_ceil(BYTES) as u64;
        let thoughts: usize = self.thoughts.values().map(String::len).sum();
        let calls: usize = self.calls.iter().map(|call| call.input.len()).sum();
        self.count = Count {
            input: tokens(body(question, None).to_string().len()),
            output: tokens(self.text.len() + thoughts + calls),
            ..Count::default()
        };
    }

    fn hear(&mut self, piece: &Value, hear: Hear) -> Result<()> {
        if !piece["error"].is_null() {
            return Err(refused(None, piece));
        }
        if piece["usage"].is_object() {
            self.count(&piece["usage"]);
            hear(Piece::Count(self.count));
        }
        // The last piece may have only the usage.
        let choice = &piece["choices"][0];
        let delta = &choice["delta"];
        for field in ["content", "refusal"] {
            if let Some(text) = delta[field].as_str().filter(|text| !text.is_empty()) {
                self.refuses |= field == "refusal";
                self.text.push_str(text);
                hear(Piece::Text(text.into()));
            }
        }
        for field in THOUGHTS {
            if let Some(text) = delta[field].as_str().filter(|text| !text.is_empty()) {
                self.thoughts.entry(field).or_default().push_str(text);
            }
        }
        for (at, call) in delta["tool_calls"]
            .as_array()
            .into_iter()
            .flatten()
            .enumerate()
        {
            let index = call["index"].as_u64().unwrap_or(at as u64);
            let id = call["id"].as_str().unwrap_or_default();
            // Some give every call the same number. Another id is another call all the same.
            let known = self.calls.iter().rposition(|one| {
                one.index == index && (id.is_empty() || one.id.is_empty() || one.id == id)
            });
            let known = known.unwrap_or_else(|| {
                self.calls.push(Wanted {
                    index,
                    ..Wanted::default()
                });
                self.calls.len() - 1
            });
            let wanted = &mut self.calls[known];
            if !id.is_empty() {
                wanted.id = id.into();
            }
            if call[EXTRA].is_object() {
                wanted.extra = Some(call[EXTRA].clone());
            }
            let function = &call["function"];
            if let Some(name) = function["name"].as_str().filter(|name| !name.is_empty())
                && wanted.tool.is_empty()
            {
                wanted.tool = name.into();
                hear(Piece::Call(name.into()));
            }
            if let Some(more) = function["arguments"].as_str() {
                wanted.input.push_str(more);
            }
        }
        if let Some(end) = choice["finish_reason"].as_str() {
            self.end = Some(end.into());
        }
        Ok(())
    }

    fn reply(self) -> Result<Reply> {
        let end = match self.end.as_deref() {
            None => return Err(offline("The answer stopped halfway.")),
            _ if self.refuses => End::Refused,
            // Not all of them say `tool_calls` when there are some.
            Some("stop" | "tool_calls" | "function_call") if !self.calls.is_empty() => End::Calls,
            Some("stop") => End::Done,
            Some("length") => End::Cut,
            Some("content_filter") => End::Refused,
            Some("insufficient_system_resource") => return Err(offline("It had no room left.")),
            other => return Err(strange(format!("It ended with {other:?}."))),
        };
        let mut calls = self.calls;
        for (at, call) in calls.iter_mut().enumerate() {
            // It only has to be another one than that of the next call.
            if call.id.is_empty() {
                call.id = format!("call_{at}");
            }
        }
        let extra: Map<String, Value> = calls
            .iter_mut()
            .filter_map(|call| Some((call.id.clone(), call.extra.take()?)))
            .collect();
        let mut own = json!(self.thoughts);
        if !extra.is_empty() && end == End::Calls {
            own[EXTRA] = extra.into();
        }
        let mut parts = Vec::new();
        if own.as_object().is_some_and(|own| !own.is_empty()) {
            parts.push(Part::Own(own));
        }
        if !self.text.is_empty() {
            parts.push(Part::Text(self.text));
        }
        // A call may only be used when the answer ended with it. A cut one is half a call.
        if end == End::Calls {
            for call in calls {
                let input = if call.input.trim().is_empty() {
                    json!({})
                } else {
                    serde_json::from_str(&call.input).map_err(strange)?
                };
                parts.push(Part::Call {
                    id: call.id,
                    tool: call.tool,
                    input,
                });
            }
        }
        Ok(Reply {
            parts,
            count: self.count,
            end,
        })
    }
}

/// Some name their price for a single token, as text.
fn listed(price: &Value) -> Option<Price> {
    let of = |name: &str| {
        let one = &price[name];
        let one = one
            .as_f64()
            .or_else(|| one.as_str().and_then(|one| one.parse().ok()))?;
        // To the millionth of a dollar, or the sum shows how computers count.
        let million = (one * 1e12).round() / 1e6;
        (million.is_finite() && million >= 0.0).then_some(million)
    };
    let (input, output) = (of("prompt")?, of("completion")?);
    Some(Price {
        input,
        output,
        cached: of("input_cache_read").unwrap_or(input),
    })
}

/// What our own list says about a model of Gemini. Nothing when a long question costs more: one price cannot say that.
fn gemini_price(model: &str) -> Option<Price> {
    let of = |count: Count| count.price(model);
    let input = of(Count {
        input: 1_000_000,
        ..Count::default()
    })?;
    let few = of(Count {
        input: 1_000,
        ..Count::default()
    })?;
    if (few * 1000.0 - input).abs() > 1e-6 {
        return None;
    }
    Some(Price {
        input,
        output: of(Count {
            output: 1_000_000,
            ..Count::default()
        })?,
        cached: of(Count {
            cached: 1_000_000,
            ..Count::default()
        })?,
    })
}

/// What is known about the price of a model at this address, for when its name was typed by hand.
pub fn known_price(address: &str, model: &str) -> Option<Price> {
    (address == GEMINI).then(|| gemini_price(model)).flatten()
}

/// With `https`, or on this computer. Anywhere else the key and the code would travel for everybody to read.
fn address(text: &str) -> Result<String> {
    let wrong =
        |why: &str| ApiError::new(ErrorCode::BadRequest, "This address cannot be used.").with(why);
    let url = Url::parse(text.trim()).map_err(|_| wrong("It is not an address."))?;
    let here = matches!(url.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    if url.scheme() != "https" && !(url.scheme() == "http" && here) {
        return Err(wrong("It has to begin with https://."));
    }
    if !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err(wrong("There may be no name, key or question in it."));
    }
    let whole = url.as_str().trim_end_matches('/');
    // Many makers show the whole address in their examples.
    let short = whole.strip_suffix("/chat/completions").unwrap_or(whole);
    Ok(short.trim_end_matches('/').to_owned())
}

impl OpenAi {
    pub fn gpt(key: &str) -> Result<Self> {
        let mut maker = Self::at("openai", "https://api.openai.com/v1", key)?;
        // The models that think do not take the old name.
        maker.most = "max_completion_tokens";
        Ok(maker)
    }

    pub fn deepseek(key: &str) -> Result<Self> {
        Self::at("deepseek", "https://api.deepseek.com", key)
    }

    pub fn glm(key: &str) -> Result<Self> {
        Self::at("glm", "https://open.bigmodel.cn/api/paas/v4", key)
    }

    /// On this computer, so without a key.
    pub fn ollama() -> Result<Self> {
        Self::at("ollama", "http://127.0.0.1:11434/v1", "")
    }

    /// Any address, up to and without `/chat/completions`. An empty key is not sent.
    pub fn at(name: &str, at: &str, key: &str) -> Result<Self> {
        Ok(Self {
            client: client()?,
            name: name.into(),
            address: address(at)?,
            key: key.trim().into(),
            most: "max_tokens",
            prices: Vec::new(),
        })
    }

    pub fn with_prices(mut self, prices: Vec<OwnModel>) -> Self {
        self.prices = prices;
        self
    }

    /// As it is used, without what stood too much at its end.
    pub fn address(&self) -> &str {
        &self.address
    }

    fn signed(&self, call: RequestBuilder) -> Result<RequestBuilder> {
        if self.key.is_empty() {
            return Ok(call);
        }
        let mut key = header::HeaderValue::from_str(&format!("Bearer {}", self.key))
            .map_err(|_| ApiError::new(ErrorCode::BadKey, "That cannot be a key."))?;
        key.set_sensitive(true);
        Ok(call.header(header::AUTHORIZATION, key))
    }

    /// The models it says it has, with a price where it names one. Asking for them costs nothing.
    pub async fn models(&self) -> Result<Vec<OwnModel>> {
        let call = self.client.get(format!("{}/models", self.address));
        let answer = self
            .signed(call)?
            .send()
            .await
            .map_err(|error| lost(&error))?;
        let status = answer.status();
        if status == StatusCode::NOT_FOUND {
            return Err(ApiError::new(
                ErrorCode::NotFound,
                "This address has no list of models. Write their names yourself.",
            ));
        }
        // Some have hundreds, each with a page of words.
        let body = whole(answer, 8 * 1024 * 1024).await;
        if !status.is_success() {
            return Err(refused(Some(status), &body));
        }
        let all = body["data"].as_array().or(body["models"].as_array());
        let all = all.or(body.as_array()).ok_or_else(|| {
            ApiError::new(
                ErrorCode::NotFound,
                "This address has no list of models. Write their names yourself.",
            )
        })?;
        let gemini = self.address == GEMINI;
        let names = all.iter().filter_map(|one| {
            let name = one["id"].as_str().or(one["name"].as_str())?;
            let price = listed(&one["pricing"]);
            Some(if gemini {
                // The list may show the folder that a model is in. Its name is what comes after.
                let name = name.strip_prefix("models/").unwrap_or(name);
                OwnModel {
                    name: name.into(),
                    price: price.or_else(|| gemini_price(name)),
                }
            } else {
                OwnModel {
                    name: name.into(),
                    price,
                }
            })
        });
        Ok(names.take(MOST_MODELS).collect())
    }

    async fn send(&self, question: &Question, most: Option<&str>) -> Result<Response> {
        let body = serde_json::to_vec(&body(question, most)).map_err(strange)?;
        let call = self
            .client
            .post(format!("{}/chat/completions", self.address))
            .header(header::CONTENT_TYPE, "application/json")
            .body(body);
        self.signed(call)?
            .send()
            .await
            .map_err(|error| lost(&error))
    }

    async fn call(&self, question: &Question, hear: Hear<'_>) -> Result<Reply> {
        let mut answer = self.send(question, Some(self.most)).await?;
        let mut status = answer.status();
        if !status.is_success() {
            let wait = Wait::of(&answer);
            let body = short(answer).await;
            // A small model cannot write as much as we allow, or calls the field something else. It was not paid for.
            let words = body.to_string().to_lowercase();
            let about_length = ["max_tokens", "max_completion_tokens", "context length"]
                .iter()
                .any(|one| words.contains(one));
            if status != StatusCode::BAD_REQUEST || !about_length {
                return Err(wait.on(refused(Some(status), &body)));
            }
            answer = self.send(question, None).await?;
            status = answer.status();
            if !status.is_success() {
                let wait = Wait::of(&answer);
                return Err(wait.on(refused(Some(status), &short(answer).await)));
            }
        }
        let mut writing = Writing::default();
        events(answer, |data| {
            // The usage comes after the end of the answer, so only this is the end. Some never send it and just hang up.
            if data.trim() == "[DONE]" {
                return Ok(true);
            }
            let piece: Value = serde_json::from_str(data).map_err(strange)?;
            writing.hear(&piece, &mut *hear)?;
            Ok(false)
        })
        .await?;
        if writing.count == Count::default() {
            writing.guess(question);
            hear(Piece::Count(writing.count));
        }
        writing.reply()
    }
}

impl Maker for OpenAi {
    fn name(&self) -> &str {
        &self.name
    }

    fn ask<'a>(&'a self, question: &'a Question, hear: Hear<'a>) -> BoxFuture<'a, Result<Reply>> {
        Box::pin(self.call(question, hear))
    }

    /// Only where the list was made for: the same name at another address may cost anything. That of GLM is for `z.ai`.
    fn price(&self, model: &str, count: &Count) -> Option<f64> {
        if let Some(own) = self.prices.iter().find(|one| one.name == model) {
            let price = own.price.as_ref()?;
            let sum = (count.input + count.stored) as f64 * price.input
                + count.cached as f64 * price.cached
                + count.output as f64 * price.output;
            return Some(sum / 1e6);
        }
        let own = match self.name.as_str() {
            "openai" => "gpt-",
            "deepseek" => "deepseek-",
            _ => return None,
        };
        model.starts_with(own).then(|| count.price(model))?
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Asked, Tool, ask, net::stand_in::stand_in};
    use tokio::sync::watch;

    const STREAM: &str = r#"data: {"id":"c1","object":"chat.completion.chunk","model":"m","choices":[{"index":0,"delta":{"role":"assistant","content":"","reasoning_content":"First "},"finish_reason":null}],"usage":null}

data: {"choices":[{"index":0,"delta":{"reasoning_content":"look."},"finish_reason":null}]}

: keep-alive

data: {"choices":[{"index":0,"delta":{"content":"Đọc "},"finish_reason":null}]}

data: {"choices":[{"index":0,"delta":{"content":"file."},"finish_reason":null}]}

data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call_a","type":"function","function":{"name":"read","arguments":""}}]},"finish_reason":null}]}

data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\"path\": \"src/"}}]},"finish_reason":null}]}

data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"tax.js\"}"}}]},"finish_reason":null}]}

data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":1,"id":"call_b","type":"function","function":{"name":"list","arguments":"{}"}}]},"finish_reason":null}]}

data: {"choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}

data: {"choices":[],"usage":{"prompt_tokens":4012,"completion_tokens":89,"total_tokens":4101,"prompt_tokens_details":{"cached_tokens":4000}}}

data: [DONE]

"#;

    fn question() -> Question {
        Question {
            thread: "j1/coder:tax".into(),
            model: "m".into(),
            system: "You write code.".into(),
            tools: vec![Tool {
                name: "read".into(),
                about: "Reads a file.".into(),
                input: json!({"type": "object", "properties": {"path": {"type": "string"}}}),
            }],
            messages: vec![Message::us("Fix the tax.")],
            most: 1000,
        }
    }

    async fn asked(maker: &OpenAi, question: &Question) -> (Asked, Count) {
        let (_keep, mut stop) = watch::channel(false);
        ask(maker, question, &mut stop, &mut |_| ()).await
    }

    #[tokio::test]
    async fn a_stream_with_tools_is_read_and_goes_back_as_it_came() {
        let there = stand_in(vec![(200, STREAM.into()), (200, STREAM.into())], false).await;
        let maker = OpenAi::at("own", &format!("{}/v1/", there.address), "not-a-real-key").unwrap();
        let mut question = question();
        let (answer, count) = asked(&maker, &question).await;
        let Asked::Reply(reply) = answer else {
            panic!("{answer:?}")
        };
        let call = |id: &str, tool: &str, input| Part::Call {
            id: id.into(),
            tool: tool.into(),
            input,
        };
        assert_eq!(
            reply.parts,
            [
                Part::Own(json!({"reasoning_content": "First look."})),
                Part::Text("Đọc file.".into()),
                call("call_a", "read", json!({"path": "src/tax.js"})),
                call("call_b", "list", json!({})),
            ]
        );
        assert_eq!(reply.end, End::Calls);
        assert_eq!((count.input, count.cached, count.output), (12, 4000, 89));
        assert_eq!(maker.price("m", &count), None);
        assert_eq!(maker.price("gpt-6.2-sol", &count), None);
        let gpt = OpenAi::gpt("x").unwrap();
        let price = gpt.price("gpt-6.2-sol", &count).unwrap();
        assert!((price - (24.0 + 400.0 + 890.0) / 1e6).abs() < 1e-12);
        assert_eq!(gpt.price("claude-opus-5-6", &count), None);

        let result = |call: &str, failed| Part::Result {
            call: call.into(),
            text: "1\texport".into(),
            failed,
        };
        question.messages.push(Message {
            who: Who::Model,
            parts: reply.parts,
        });
        question.messages.push(Message {
            who: Who::Us,
            parts: vec![
                Part::Text("A note.".into()),
                result("call_a", false),
                result("call_b", true),
            ],
        });
        asked(&maker, &question).await;
        let heard = there.heard.lock().await;
        let (head, body) = heard[1].split_once("\r\n\r\n").unwrap();
        let head = head.to_lowercase();
        assert!(
            head.starts_with("post /v1/chat/completions http/1.1"),
            "{head}"
        );
        assert!(head.contains("authorization: bearer not-a-real-key\r\n"));
        let body: Value = serde_json::from_str(body).unwrap();
        let roles: Vec<_> = body["messages"]
            .as_array()
            .unwrap()
            .iter()
            .map(|one| &one["role"])
            .collect();
        assert_eq!(
            roles,
            ["system", "user", "assistant", "tool", "tool", "user"]
        );
        let back = &body["messages"][2];
        assert_eq!(back["reasoning_content"], "First look.");
        assert_eq!(
            back["tool_calls"][0]["function"]["arguments"],
            r#"{"path":"src/tax.js"}"#
        );
        assert_eq!(body["messages"][4]["content"], "This failed.\n1\texport");
        assert_eq!(body["max_tokens"], 1000);
        assert_eq!(body["tools"][0]["function"]["name"], "read");
        assert!(!body.to_string().contains("j1/coder"));
    }

    /// Ollama says `stop` after a call, and there are servers without ids, without usage and without a last line.
    #[tokio::test]
    async fn a_sloppy_server_is_understood_and_gets_no_key() {
        let sloppy = r#"data: {"choices":[{"delta":{"tool_calls":[{"function":{"name":"read","arguments":"{\"path\":\"a\"}"}}]},"finish_reason":"stop"}]}

"#;
        let there = stand_in(vec![(200, sloppy.into())], false).await;
        let maker = OpenAi::at("ollama", &there.address, "").unwrap();
        let (answer, _) = asked(&maker, &question()).await;
        let Asked::Reply(reply) = answer else {
            panic!("{answer:?}")
        };
        assert_eq!(reply.end, End::Calls);
        assert!(matches!(&reply.parts[..], [Part::Call { id, .. }] if id == "call_0"));
        assert!(
            !there.heard.lock().await[0]
                .to_lowercase()
                .contains("authorization")
        );
    }

    /// Two calls with one number, a signature on the first, and thoughts that are only in the sum.
    #[tokio::test]
    async fn what_gemini_signs_goes_back_with_its_call() {
        let signed = r#"data: {"choices":[{"index":0,"delta":{"role":"assistant","tool_calls":[{"index":0,"id":"f1","type":"function","extra_content":{"google":{"thought_signature":"c2lnbmVk"}},"function":{"name":"read","arguments":"{\"path\":\"a.js\"}"}}]}}]}

data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"f2","type":"function","function":{"name":"read","arguments":"{\"path\":\"b.js\"}"}}]},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":20,"total_tokens":170}}

data: [DONE]

"#;
        let there = stand_in(vec![(200, signed.into()), (200, signed.into())], false).await;
        let maker = OpenAi::at("own", &there.address, "k").unwrap();
        let mut question = question();
        let (answer, count) = asked(&maker, &question).await;
        let Asked::Reply(reply) = answer else {
            panic!("{answer:?}")
        };
        assert_eq!((count.input, count.output), (100, 70));
        let paths: Vec<_> = reply
            .parts
            .iter()
            .filter_map(|part| match part {
                Part::Call { id, input, .. } => Some((id.as_str(), input["path"].as_str()?)),
                _ => None,
            })
            .collect();
        assert_eq!(paths, [("f1", "a.js"), ("f2", "b.js")]);
        question.messages.push(Message {
            who: Who::Model,
            parts: reply.parts.clone(),
        });
        asked(&maker, &question).await;
        let heard = there.heard.lock().await;
        let body: Value = serde_json::from_str(heard[1].split_once("\r\n\r\n").unwrap().1).unwrap();
        let back = &body["messages"][2];
        assert_eq!(
            back["tool_calls"][0][EXTRA]["google"]["thought_signature"],
            "c2lnbmVk"
        );
        assert!(back["tool_calls"][1].get(EXTRA).is_none());
        assert!(back.get(EXTRA).is_none());
    }

    #[test]
    fn gemini_has_its_prices_and_says_no_in_its_own_way() {
        let price = gemini_price("gemini-helium").unwrap();
        assert_eq!((price.input, price.output, price.cached), (1.5, 7.5, 0.075));
        // Dearer when the question is long, and one that is not on the list.
        assert_eq!(gemini_price("gemini-3.1-pro-preview"), None);
        assert_eq!(gemini_price("gemini-of-tomorrow"), None);
        assert_eq!(address(&format!("{GEMINI}/")).unwrap(), GEMINI);
        assert_eq!(known_price(GEMINI, "gemini-helium").unwrap(), price);
        assert_eq!(known_price("https://api.example/v1", "gemini-helium"), None);
        let no = json!([{"error": {"code": 400, "message": "API key not valid. Please pass a valid API key.", "status": "INVALID_ARGUMENT"}}]);
        let no = refused(Some(StatusCode::BAD_REQUEST), &no);
        assert_eq!(no.code, ErrorCode::BadKey);
    }

    #[tokio::test]
    async fn every_way_to_fail_has_its_code_and_none_names_the_key() {
        let error =
            |code: &str| format!(r#"{{"error":{{"message":"No.","type":"x","code":"{code}"}}}}"#);
        let half = STREAM
            .split("data: {\"choices\":[{\"index\":0,\"delta\":{},")
            .next()
            .unwrap();
        let ways = [
            (401, error("invalid_api_key"), ErrorCode::BadKey),
            (402, error("x"), ErrorCode::Budget),
            (403, error("x"), ErrorCode::BadKey),
            (404, error("model_not_found"), ErrorCode::BadRequest),
            (400, r#"{"error":"No."}"#.into(), ErrorCode::BadRequest),
            (429, error("rate_limit_exceeded"), ErrorCode::Offline),
            (429, error("insufficient_quota"), ErrorCode::Budget),
            (502, "<html>".into(), ErrorCode::Offline),
            (302, String::new(), ErrorCode::BadRequest),
            (200, half.into(), ErrorCode::Offline),
            (
                200,
                format!("data: {}\n\n", error("server_error")),
                ErrorCode::Offline,
            ),
            (200, "data: {\n\n".into(), ErrorCode::Internal),
        ];
        let answers = ways.iter().map(|(status, body, _)| (*status, body.clone()));
        let there = stand_in(answers.collect(), false).await;
        let maker = OpenAi::at("own", &there.address, "not-a-real-key").unwrap();
        for (status, body, code) in &ways {
            let (answer, _) = asked(&maker, &question()).await;
            let Asked::Failed(failed) = answer else {
                panic!("{status} {body}")
            };
            assert_eq!(failed.code, *code, "{status} {body}");
            assert!(!format!("{failed:?}").contains("not-a-real-key"));
        }
    }

    #[tokio::test]
    async fn an_address_says_what_it_has_and_the_person_what_it_costs() {
        let list = r#"{"data":[{"id":"glm-5.3"},{"id":"a/b","pricing":{"prompt":"0.0000011","completion":"0.000004"}},{"x":1}]}"#;
        let there = stand_in(vec![(200, list.into()), (404, String::new())], false).await;
        let at = format!("{}/v1/chat/completions", there.address);
        let maker = OpenAi::at("own", &at, "not-a-real-key").unwrap();
        let price = |input, output, cached| {
            Some(Price {
                input,
                output,
                cached,
            })
        };
        let model = |name: &str, price| OwnModel {
            name: name.into(),
            price,
        };
        assert_eq!(
            maker.models().await.unwrap(),
            [model("glm-5.3", None), model("a/b", price(1.1, 4.0, 1.1))]
        );
        let heard = there.heard.lock().await[0].to_lowercase();
        assert!(heard.starts_with("get /v1/models http/1.1"), "{heard}");
        assert!(heard.contains("authorization: bearer not-a-real-key\r\n"));
        assert_eq!(maker.models().await.unwrap_err().code, ErrorCode::NotFound);

        let maker = maker.with_prices(vec![
            model("glm-5.3", price(2.0, 8.0, 0.5)),
            model("free", price(0.0, 0.0, 0.0)),
            model("new", None),
        ]);
        let count = Count {
            input: 1_000_000,
            cached: 2_000_000,
            output: 500_000,
            ..Count::default()
        };
        assert_eq!(maker.price("glm-5.3", &count), Some(7.0));
        assert_eq!(maker.price("free", &count), Some(0.0));
        assert_eq!(maker.price("new", &count), None);
    }

    #[tokio::test]
    async fn a_model_that_cannot_write_that_much_is_asked_again_without_a_length() {
        let no = r#"{"error":{"message":"max_tokens is too large: 1000."}}"#;
        let short = "data: {\"choices\":[{\"delta\":{\"content\":\"Yes.\"},\"finish_reason\":\"stop\"}]}\n\n";
        let answers = vec![(400, no.into()), (200, short.into())];
        let there = stand_in(answers, false).await;
        let maker = OpenAi::at("own", &there.address, "").unwrap();
        let (answer, count) = asked(&maker, &question()).await;
        assert!(matches!(answer, Asked::Reply(reply) if reply.text() == "Yes."));
        // Nobody said what was used, so it is guessed.
        assert!(count.input > 50 && count.output == 2, "{count:?}");
        let heard = there.heard.lock().await;
        assert!(heard[0].contains("max_tokens") && !heard[1].contains("max_tokens"));
    }

    #[tokio::test]
    async fn half_a_call_is_never_used() {
        let cut = STREAM.replace(
            r#""finish_reason":"tool_calls""#,
            r#""finish_reason":"length""#,
        );
        let there = stand_in(vec![(200, cut)], false).await;
        let maker = OpenAi::at("own", &there.address, "k").unwrap();
        let (answer, _) = asked(&maker, &question()).await;
        let Asked::Reply(reply) = answer else {
            panic!("{answer:?}")
        };
        assert_eq!(reply.end, End::Cut);
        assert!(
            !reply
                .parts
                .iter()
                .any(|part| matches!(part, Part::Call { .. }))
        );
    }

    #[test]
    fn a_key_never_travels_in_the_open() {
        for good in [
            "https://example.com/v1/",
            "http://localhost:11434/v1",
            "http://[::1]:1/v1",
        ] {
            assert!(OpenAi::at("own", good, "k").is_ok(), "{good}");
        }
        for bad in [
            "http://example.com/v1",
            "http://localhost.example.com/v1",
            "https://me:key@example.com/v1",
            "https://example.com/v1?key=k",
            "file:///etc/passwd",
            "example.com",
        ] {
            assert!(OpenAi::at("own", bad, "k").is_err(), "{bad}");
        }
        for maker in [
            OpenAi::gpt("k"),
            OpenAi::deepseek("k"),
            OpenAi::glm("k"),
            OpenAi::ollama(),
        ] {
            assert!(maker.is_ok());
        }
    }
}
