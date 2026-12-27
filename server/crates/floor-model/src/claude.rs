//! Claude, through the Messages API, as platform.claude.com/docs described it on 28 December 2026: version 2026-10-21,
//! streaming, tool use, and a prompt cache that moves along with the conversation.

use crate::{
    Count, End, Hear, Maker, Message, Part, Piece, Question, Reply, Who,
    net::{client, events, lost, offline, short, strange},
};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode},
};
use futures_util::future::BoxFuture;
use reqwest::{Client, StatusCode, header};
use serde_json::{Value, json};
use std::collections::BTreeMap;

const ADDRESS: &str = "https://api.anthropic.com";
const VERSION: &str = "2026-10-21";
pub struct Claude {
    client: Client,
    address: String,
    key: String,
}

/// What `type` of an error means here. The same words come with a status or in the middle of an answer.
fn refused(status: Option<StatusCode>, body: &Value) -> ApiError {
    let kind = body["error"]["type"].as_str().unwrap_or_default();
    let words = body["error"]["message"].as_str().unwrap_or_default();
    let capped =
        body["error"]["details"]["error_code"].as_str() == Some("enforced_spend_limit_reached");
    let status = status.map_or(0, |status| status.as_u16());
    let (code, message) = match (kind, status) {
        _ if capped => (
            ErrorCode::Budget,
            "The limit that was set at the maker is reached.",
        ),
        ("authentication_error", _) | (_, 401) => {
            (ErrorCode::BadKey, "The maker did not accept the key.")
        }
        ("billing_error", _) | (_, 402) => {
            (ErrorCode::Budget, "The account at the maker has no credit.")
        }
        ("permission_error", _) | (_, 403) => {
            (ErrorCode::BadKey, "The key may not use this model.")
        }
        ("rate_limit_error" | "overloaded_error" | "api_error" | "timeout_error", _)
        | (_, 408 | 409 | 429 | 500..) => {
            (ErrorCode::Offline, "The maker is too busy at the moment.")
        }
        _ => (
            ErrorCode::BadRequest,
            "The maker did not understand the question.",
        ),
    };
    ApiError::new(code, message).with(if words.is_empty() {
        format!("Status {status}")
    } else {
        words.to_owned()
    })
}

fn message(one: &Message) -> Value {
    // Results come first, or the maker refuses the message.
    let (results, rest): (Vec<_>, Vec<_>) = one
        .parts
        .iter()
        .partition(|part| matches!(part, Part::Result { .. }));
    let parts: Vec<Value> = results
        .into_iter()
        .chain(rest)
        .filter_map(|part| match part {
            // An empty text is refused.
            Part::Text(text) if text.trim().is_empty() => None,
            Part::Text(text) => Some(json!({"type": "text", "text": text})),
            Part::Call { id, tool, input } => {
                Some(json!({"type": "tool_use", "id": id, "name": tool, "input": input}))
            }
            Part::Result { call, text, failed } => Some(
                json!({"type": "tool_result", "tool_use_id": call, "content": text, "is_error": failed}),
            ),
            Part::Own(block) => Some(block.clone()),
        })
        .collect();
    let role = match one.who {
        Who::Us => "user",
        Who::Model => "assistant",
    };
    json!({"role": role, "content": parts})
}

fn body(question: &Question) -> Value {
    let tools: Vec<Value> = question
        .tools
        .iter()
        .map(|tool| json!({"name": tool.name, "description": tool.about, "input_schema": tool.input}))
        .collect();
    let keep = json!({"type": "ephemeral"});
    let mut body = json!({
        "model": question.model,
        "max_tokens": question.most,
        "stream": true,
        // The end of the conversation, wherever it is by now.
        "cache_control": keep,
        // Tools come before this, so they are kept along with it. Every agent of the same role shares them.
        "system": [{"type": "text", "text": question.system, "cache_control": keep}],
        "messages": question.messages.iter().map(message).collect::<Vec<_>>(),
    });
    if !tools.is_empty() {
        body["tools"] = tools.into();
    }
    body
}

/// An answer while it is being written.
#[derive(Default)]
struct Writing {
    /// By `index`, each with the text of its input when it is a call.
    blocks: BTreeMap<u64, (Value, String)>,
    count: Count,
    end: Option<String>,
    over: bool,
}

fn add(block: &mut Value, field: &str, more: &Value) {
    let more = more.as_str().unwrap_or_default();
    let text = block[field].as_str().unwrap_or_default().to_owned() + more;
    block[field] = text.into();
}

impl Writing {
    fn count(&mut self, usage: &Value) {
        // Every number is the sum up to now. One that is missing did not change.
        for (name, at) in [
            ("input_tokens", &mut self.count.input),
            ("cache_read_input_tokens", &mut self.count.cached),
            ("cache_creation_input_tokens", &mut self.count.stored),
            ("output_tokens", &mut self.count.output),
        ] {
            if let Some(n) = usage[name].as_u64() {
                *at = n;
            }
        }
    }

    fn hear(&mut self, event: &Value, hear: Hear) -> Result<()> {
        let index = event["index"].as_u64().unwrap_or(0);
        match event["type"].as_str().unwrap_or_default() {
            "message_start" => {
                self.count(&event["message"]["usage"]);
                hear(Piece::Count(self.count));
            }
            "content_block_start" => {
                let block = event["content_block"].clone();
                if block["type"] == "tool_use" {
                    hear(Piece::Call(
                        block["name"].as_str().unwrap_or_default().into(),
                    ));
                }
                self.blocks.insert(index, (block, String::new()));
            }
            "content_block_delta" => {
                let Some((block, input)) = self.blocks.get_mut(&index) else {
                    return Err(strange("A piece came without its beginning."));
                };
                let delta = &event["delta"];
                match delta["type"].as_str().unwrap_or_default() {
                    "text_delta" => {
                        add(block, "text", &delta["text"]);
                        hear(Piece::Text(
                            delta["text"].as_str().unwrap_or_default().into(),
                        ));
                    }
                    "input_json_delta" => {
                        input.push_str(delta["partial_json"].as_str().unwrap_or_default());
                    }
                    "thinking_delta" => add(block, "thinking", &delta["thinking"]),
                    "signature_delta" => add(block, "signature", &delta["signature"]),
                    _ => {}
                }
            }
            "message_delta" => {
                self.count(&event["usage"]);
                hear(Piece::Count(self.count));
                if let Some(end) = event["delta"]["stop_reason"].as_str() {
                    self.end = Some(end.into());
                }
            }
            "message_stop" => self.over = true,
            "error" => return Err(refused(None, event)),
            // There may be new ones at any time.
            _ => {}
        }
        Ok(())
    }

    fn reply(self) -> Result<Reply> {
        if !self.over {
            return Err(offline("The answer stopped halfway."));
        }
        let end = match self.end.as_deref() {
            Some("end_turn" | "stop_sequence") => End::Done,
            Some("tool_use") => End::Calls,
            Some("max_tokens" | "model_context_window_exceeded") => End::Cut,
            Some("refusal") => End::Refused,
            other => return Err(strange(format!("It ended with {other:?}."))),
        };
        let mut parts = Vec::new();
        for (block, input) in self.blocks.into_values() {
            match block["type"].as_str().unwrap_or_default() {
                "text" => parts.push(Part::Text(
                    block["text"].as_str().unwrap_or_default().into(),
                )),
                // A call may only be used when the answer ended with it. A cut one is half a call.
                "tool_use" if end == End::Calls => {
                    let input = if input.trim().is_empty() {
                        block["input"].clone()
                    } else {
                        serde_json::from_str(&input).map_err(strange)?
                    };
                    let name = |field: &str| block[field].as_str().unwrap_or_default().to_owned();
                    parts.push(Part::Call {
                        id: name("id"),
                        tool: name("name"),
                        input,
                    });
                }
                "tool_use" => {}
                _ => parts.push(Part::Own(block)),
            }
        }
        Ok(Reply {
            parts,
            count: self.count,
            end,
        })
    }
}

impl Claude {
    pub fn new(key: &str) -> Result<Self> {
        Self::at(ADDRESS, key)
    }

    /// At another address, for tests.
    pub fn at(address: &str, key: &str) -> Result<Self> {
        Ok(Self {
            client: client()?,
            address: address.trim_end_matches('/').into(),
            key: key.trim().into(),
        })
    }

    async fn call(&self, question: &Question, hear: Hear<'_>) -> Result<Reply> {
        let mut key = header::HeaderValue::from_str(&format!("Bearer {}", self.key))
            .map_err(|_| ApiError::new(ErrorCode::BadKey, "That cannot be a key."))?;
        key.set_sensitive(true);
        let body = serde_json::to_vec(&body(question)).map_err(strange)?;
        let answer = self
            .client
            .post(format!("{}/v1/messages", self.address))
            .header(header::AUTHORIZATION, key)
            .header("anthropic-version", VERSION)
            .header(header::CONTENT_TYPE, "application/json")
            .body(body)
            .send()
            .await
            .map_err(|error| lost(&error))?;
        let status = answer.status();
        if !status.is_success() {
            let body = short(answer).await;
            return Err(refused(Some(status), &body));
        }
        let mut writing = Writing::default();
        events(answer, |data| {
            let event: Value = serde_json::from_str(data).map_err(strange)?;
            writing.hear(&event, &mut *hear)?;
            Ok(writing.over)
        })
        .await?;
        writing.reply()
    }
}

/// Dollars for a million tokens: input, output, and read from the cache. The same list as in `src/team/cost.ts`.
fn rate(model: &str, read: u64) -> Option<[f64; 3]> {
    Some(match model {
        "claude-fable-5-2" => [8.0, 40.0, 0.2],
        "claude-opus-5-6" | "claude-opus-5-5" => [4.0, 20.0, 0.2],
        "claude-sonnet-5-6" | "claude-sonnet-5-5" => [2.0, 10.0, 0.1],
        "claude-haiku-5-5" if read > 100_000 => [0.5, 2.5, 0.05],
        "claude-haiku-5-5" => [0.1, 0.5, 0.01],
        _ => return None,
    })
}

impl Maker for Claude {
    fn name(&self) -> &str {
        "claude"
    }

    fn ask<'a>(&'a self, question: &'a Question, hear: Hear<'a>) -> BoxFuture<'a, Result<Reply>> {
        Box::pin(self.call(question, hear))
    }

    fn price(&self, model: &str, count: &Count) -> Option<f64> {
        let [input, output, cached] = rate(model, count.input + count.cached + count.stored)?;
        // Putting something into the cache for five minutes costs a quarter more than reading it.
        let sum = count.input as f64 * input
            + count.stored as f64 * input * 1.25
            + count.cached as f64 * cached
            + count.output as f64 * output;
        Some(sum / 1e6)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Asked, Tool, ask, net::stand_in::stand_in};
    use std::time::{Duration, Instant};
    use tokio::sync::watch;

    /// The example of a stream with a tool from the documentation, with a thought in front of it.
    const STREAM: &str = r#"event: message_start
data: {"type":"message_start","message":{"id":"msg_1","type":"message","role":"assistant","model":"claude-sonnet-5-6","stop_sequence":null,"usage":{"input_tokens":12,"cache_creation_input_tokens":300,"cache_read_input_tokens":4000,"output_tokens":2},"content":[],"stop_reason":null}}

event: content_block_start
data: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":"","signature":""}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":""}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"c2lnbg=="}}

event: content_block_stop
data: {"type":"content_block_stop","index":0}

event: content_block_start
data: {"type":"content_block_start","index":1,"content_block":{"type":"text","text":""}}

event: ping
data: {"type": "ping"}

event: content_block_delta
data: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"Đọc "}}

event: content_block_delta
data: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"file."}}

event: content_block_stop
data: {"type":"content_block_stop","index":1}

event: content_block_start
data: {"type":"content_block_start","index":2,"content_block":{"type":"tool_use","id":"toolu_1","name":"read","input":{}}}

event: content_block_delta
data: {"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":""}}

event: content_block_delta
data: {"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":"{\"path\": \"src/"}}

event: content_block_delta
data: {"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":"tax.js\"}"}}

event: content_block_stop
data: {"type":"content_block_stop","index":2}

event: something_new
data: {"type":"something_new"}

event: message_delta
data: {"type":"message_delta","delta":{"stop_reason":"tool_use","stop_sequence":null},"usage":{"output_tokens":89}}

event: message_stop
data: {"type":"message_stop"}

"#;

    fn question() -> Question {
        Question {
            thread: "j1/coder:tax".into(),
            model: "claude-sonnet-5-6".into(),
            system: "You write code.".into(),
            tools: vec![Tool {
                name: "read",
                about: "Reads a file.",
                input: json!({"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]}),
            }],
            messages: vec![Message::us("Fix the tax.")],
            most: 1000,
        }
    }

    #[tokio::test]
    async fn a_stream_with_a_tool_is_read_and_goes_back_as_it_came() {
        let answers = vec![(200, STREAM.into()), (200, STREAM.replace('\n', "\r\n"))];
        let maker = stand_in(answers, false).await;
        let claude = Claude::at(&maker.address, "not-a-real-key\n").unwrap();
        let (_keep, mut stop) = watch::channel(false);
        let mut question = question();
        let mut heard = String::new();
        let mut hear = |piece| {
            if let Piece::Text(text) = piece {
                heard.push_str(&text);
            }
        };
        let (asked, count) = ask(&claude, &question, &mut stop, &mut hear).await;
        let Asked::Reply(reply) = asked else {
            panic!("{asked:?}")
        };
        assert_eq!((heard.as_str(), reply.end), ("Đọc file.", End::Calls));
        let thought = json!({"type": "thinking", "thinking": "", "signature": "c2lnbg=="});
        assert_eq!(
            reply.parts,
            [
                Part::Own(thought.clone()),
                Part::Text("Đọc file.".into()),
                Part::Call {
                    id: "toolu_1".into(),
                    tool: "read".into(),
                    input: json!({"path": "src/tax.js"})
                }
            ]
        );
        let wanted = Count {
            input: 12,
            cached: 4000,
            stored: 300,
            output: 89,
        };
        assert_eq!(count, wanted);
        let price = claude.price(&question.model, &count).unwrap();
        assert!((price - (24.0 + 750.0 + 400.0 + 890.0) / 1e6).abs() < 1e-12);
        assert_eq!(claude.price("claude-of-tomorrow", &count), None);

        question.messages.push(Message {
            who: Who::Model,
            parts: reply.parts,
        });
        question.messages.push(Message {
            who: Who::Us,
            parts: vec![
                Part::Text("A note.".into()),
                Part::Result {
                    call: "toolu_1".into(),
                    text: "1\texport".into(),
                    failed: false,
                },
            ],
        });
        let (asked, _) = ask(&claude, &question, &mut stop, &mut |_| ()).await;
        assert!(matches!(asked, Asked::Reply(_)), "{asked:?}");
        let heard = maker.heard.lock().await;
        let (head, body) = heard[1].split_once("\r\n\r\n").unwrap();
        let head = head.to_lowercase();
        assert!(head.starts_with("post /v1/messages http/1.1"), "{head}");
        assert!(head.contains("authorization: bearer not-a-real-key\r\n"));
        assert!(head.contains("anthropic-version: 2026-10-21"));
        let body: Value = serde_json::from_str(body).unwrap();
        assert_eq!(body["stream"], true);
        assert_eq!(body["cache_control"]["type"], "ephemeral");
        assert_eq!(body["system"][0]["cache_control"]["type"], "ephemeral");
        assert_eq!(body["tools"][0]["input_schema"]["required"][0], "path");
        assert_eq!(body["messages"][1]["content"][0], thought);
        assert_eq!(body["messages"][1]["content"][2]["type"], "tool_use");
        assert_eq!(body["messages"][2]["content"][0]["type"], "tool_result");
        assert_eq!(body["messages"][2]["content"][1]["text"], "A note.");
        assert!(!body.to_string().contains("j1/coder"));
    }

    #[tokio::test]
    async fn every_way_to_fail_has_its_code_and_none_names_the_key() {
        let error = |kind: &str| {
            format!(r#"{{"type":"error","error":{{"type":"{kind}","message":"No."}}}}"#)
        };
        let capped = r#"{"type":"error","error":{"type":"rate_limit_error","message":"No.","details":{"error_code":"enforced_spend_limit_reached"}}}"#;
        let first = STREAM.split("event: ping").next().unwrap();
        let ways = [
            (401, error("authentication_error"), ErrorCode::BadKey),
            (403, error("permission_error"), ErrorCode::BadKey),
            (429, error("rate_limit_error"), ErrorCode::Offline),
            (429, capped.into(), ErrorCode::Budget),
            (529, error("overloaded_error"), ErrorCode::Offline),
            (502, "<html>".into(), ErrorCode::Offline),
            (400, error("invalid_request_error"), ErrorCode::BadRequest),
            (302, String::new(), ErrorCode::BadRequest),
            // After it had begun.
            (
                200,
                format!(
                    "{first}event: error\ndata: {}\n\n",
                    error("overloaded_error")
                ),
                ErrorCode::Offline,
            ),
            (200, first.into(), ErrorCode::Offline),
            (200, "data: {\n\n".into(), ErrorCode::Internal),
        ];
        let answers = ways.iter().map(|(status, body, _)| (*status, body.clone()));
        let maker = stand_in(answers.collect(), false).await;
        let claude = Claude::at(&maker.address, "not-a-real-key").unwrap();
        let (_keep, mut stop) = watch::channel(false);
        for (status, body, code) in &ways {
            let (asked, _) = ask(&claude, &question(), &mut stop, &mut |_| ()).await;
            let Asked::Failed(failed) = asked else {
                panic!("{status} {body}")
            };
            assert_eq!(failed.code, *code, "{status} {body}");
            assert!(!format!("{failed:?}").contains("not-a-real-key"));
        }
        // Nobody listens there any more.
        let gone = Claude::at("http://127.0.0.1:9", "not-a-real-key").unwrap();
        let (asked, _) = ask(&gone, &question(), &mut stop, &mut |_| ()).await;
        assert!(matches!(asked, Asked::Failed(error) if error.code == ErrorCode::Offline));
    }

    #[tokio::test]
    async fn half_a_call_is_never_used() {
        let cut = STREAM.replace(
            r#""stop_reason":"tool_use""#,
            r#""stop_reason":"max_tokens""#,
        );
        let maker = stand_in(vec![(200, cut)], false).await;
        let claude = Claude::at(&maker.address, "k").unwrap();
        let (_keep, mut stop) = watch::channel(false);
        let (asked, _) = ask(&claude, &question(), &mut stop, &mut |_| ()).await;
        let Asked::Reply(reply) = asked else {
            panic!("{asked:?}")
        };
        assert_eq!(reply.end, End::Cut);
        assert!(
            !reply
                .parts
                .iter()
                .any(|part| matches!(part, Part::Call { .. }))
        );
    }

    #[tokio::test]
    async fn a_stop_hangs_up_in_the_middle_and_keeps_the_bill() {
        let half = STREAM.split("event: something_new").next().unwrap();
        let maker = stand_in(vec![(200, half.into())], true).await;
        let claude = Claude::at(&maker.address, "k").unwrap();
        let (say, mut stop) = watch::channel(false);
        let start = Instant::now();
        let mut hear = |piece| {
            if matches!(piece, Piece::Call(_)) {
                say.send_replace(true);
            }
        };
        let (asked, count) = ask(&claude, &question(), &mut stop, &mut hear).await;
        assert!(matches!(asked, Asked::Stopped));
        assert_eq!((count.input, count.cached), (12, 4000));
        assert!(start.elapsed() < Duration::from_secs(5));
    }

    /// The page reckons with the list in `src/team/cost.ts`. Both have to say the same, or nobody knows what it cost.
    #[test]
    fn the_prices_are_those_of_the_page() {
        let page = include_str!("../../../../src/team/cost.ts");
        let numbers = |text: &str| -> Vec<f64> {
            text.split(|one: char| !(one.is_ascii_digit() || one == '.' || one == '_'))
                .filter_map(|one| one.replace('_', "").parse().ok())
                .collect()
        };
        for model in [
            "claude-fable-5-2",
            "claude-opus-5-6",
            "claude-opus-5-5",
            "claude-sonnet-5-6",
            "claude-sonnet-5-5",
            "claude-haiku-5-5",
        ] {
            let (_, rest) = page.split_once(&format!("\"{model}\": ")).unwrap();
            let (_, rest) = rest.split_once("rate(").unwrap();
            let (usual, rest) = rest.split_once(')').unwrap();
            assert_eq!(rate(model, 0).unwrap().to_vec(), numbers(usual), "{model}");
            // `, ...long(100_000, …) }` when a long question costs more.
            if let Some(rest) = rest.strip_prefix(", ...long(") {
                let long = numbers(rest.split_once(')').unwrap().0);
                let over = long[0] as u64;
                assert_eq!(
                    rate(model, over).unwrap().to_vec(),
                    numbers(usual),
                    "{model}"
                );
                assert_eq!(
                    rate(model, over + 1).unwrap().to_vec(),
                    long[1..],
                    "{model}"
                );
            }
        }
        assert_eq!(rate("claude-of-tomorrow", 0), None);
    }
}
