//! The steps of a job in the office. Every one is a fresh question to a model that knows only what is in this request.

use super::{
    Office,
    makers::{Heard, Name, Question, TIERS, Target, is_web},
    trouble::{AGAIN, Fault, NOTHING, OURS, Problem, Result},
    words,
};
use futures_util::StreamExt;
use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, utf8_percent_encode};
use serde_json::{Map, Value, json};
use std::{collections::HashSet, time::Duration};

/// Of an answer to one of your own APIs.
const SOURCE: usize = 40_000;
const PATIENCE: Duration = Duration::from_secs(5 * 60);
/// What `encodeURIComponent` leaves alone.
const IN_ADDRESS: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'-')
    .remove(b'_')
    .remove(b'.')
    .remove(b'!')
    .remove(b'~')
    .remove(b'*')
    .remove(b'\'')
    .remove(b'(')
    .remove(b')');

/// One of your own APIs, for the team to read.
#[derive(Clone)]
pub(super) struct Source {
    pub name: String,
    pub url: String,
    pub about: String,
    pub header: Option<String>,
    pub secret: Option<String>,
    /// The words of a file somebody added. Then there is no address.
    pub text: Option<String>,
}

/// As a browser counts letters.
pub(super) fn length(text: &str) -> usize {
    text.encode_utf16().count()
}

impl Source {
    pub fn read(it: &Value) -> Option<Self> {
        let must = |name: &str| {
            let text = it[name].as_str()?;
            (length(text) < 500).then(|| text.to_owned())
        };
        let may = |name: &str, most: usize| match it.get(name) {
            None => Some(None),
            Some(Value::String(text)) if length(text) <= most => Some(Some(text.clone())),
            Some(_) => None,
        };
        Some(Self {
            name: must("name").filter(|name| !name.is_empty())?,
            url: must("url")?,
            about: must("about")?,
            header: may("header", 3999)?,
            secret: may("secret", 3999)?,
            text: may("text", SOURCE)?,
        })
    }
}

/// Who asks, and with whose model.
pub(super) struct Call<'a> {
    pub office: &'a Office,
    pub maker: Name,
    pub tier: usize,
    pub key: Option<&'a str>,
    pub other: Option<&'a Target>,
}

/// A line for the page.
pub(super) type Tell<'a> = &'a (dyn Fn(Value) + Send + Sync);

fn text() -> Value {
    json!({"type": "string"})
}

fn told(what: &str) -> Value {
    json!({"type": "string", "description": what})
}

fn list(items: Value) -> Value {
    json!({"type": "array", "items": items})
}

fn told_list(items: Value, what: &str) -> Value {
    json!({"type": "array", "items": items, "description": what})
}

fn pick(values: &[&str]) -> Value {
    json!({"type": "string", "enum": values})
}

fn or_null(what: Option<&str>) -> Value {
    let mut one = json!({"anyOf": [text(), {"type": "null"}]});
    if let Some(what) = what {
        one["description"] = what.into();
    }
    one
}

/// Every field is asked for, in this order, and nothing else.
fn object(fields: Vec<(&str, Value)>) -> Value {
    let required: Vec<&str> = fields.iter().map(|(name, _)| *name).collect();
    let required = json!(required);
    let fields: Map<String, Value> = fields
        .into_iter()
        .map(|(name, one)| (name.to_owned(), one))
        .collect();
    json!({"type": "object", "properties": fields, "required": required, "additionalProperties": false})
}

const TYPES: [&str; 5] = ["text", "table", "poster", "chart", "page"];

/// What a thing of this type consists of.
fn output(kind: &str) -> Option<Value> {
    let number = || json!({"type": "number"});
    Some(match kind {
        "text" => object(vec![
            ("title", text()),
            (
                "body",
                told("Plain text, no markdown. Blank line between paragraphs. At most 120 words."),
            ),
        ]),
        "table" => object(vec![
            ("title", text()),
            ("columns", told_list(text(), "2 or 3 short column names")),
            (
                "rows",
                told_list(list(text()), "3 to 7 rows, one short cell for each column"),
            ),
            (
                "note",
                told("One sentence: what the table shows, or what still has to be checked"),
            ),
        ]),
        "poster" => object(vec![
            ("headline", told("At most 6 words")),
            (
                "lines",
                told_list(text(), "1 to 3 short lines: when, where, what"),
            ),
            (
                "picture",
                pick(&["bun", "house", "heart", "star", "cup", "note", "none"]),
            ),
            ("background", told("Colour as #rrggbb")),
        ]),
        "chart" => object(vec![
            ("title", told("What the chart shows, as a sentence")),
            (
                "labels",
                told_list(text(), "3 to 8 short labels along the bottom"),
            ),
            (
                "series",
                told_list(
                    object(vec![("name", text()), ("values", list(number()))]),
                    "1 or 2 lines, one value for each label",
                ),
            ),
            (
                "note",
                told("The unit, and that the figures are estimates if they are"),
            ),
        ]),
        "page" => object(vec![
            ("title", text()),
            ("intro", text()),
            (
                "items",
                told_list(
                    object(vec![("name", text()), ("price", number())]),
                    "2 to 5 things a visitor can pick, price in dollars, 0 if free",
                ),
            ),
            ("button", told("What pressing it does, 1 to 3 words")),
            ("color", told("Button colour as #rrggbb")),
        ]),
        _ => return None,
    })
}

fn verdict() -> Value {
    object(vec![
        (
            "seen",
            told("What you compared and how much of it, under 12 words"),
        ),
        ("problem", or_null(None)),
    ])
}

/// Only what is there, so that nobody reads about something that is missing.
fn given(fields: &[(&str, Option<&Value>)]) -> Value {
    let there = fields
        .iter()
        .filter_map(|(name, value)| Some(((*name).to_owned(), (*value)?.clone())));
    Value::Object(there.collect())
}

/// Whether it says something: not missing, not empty, not `false`.
fn is_set(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(on) => *on,
        Value::String(text) => !text.is_empty(),
        _ => true,
    }
}

fn words_of(value: &Value) -> &str {
    value.as_str().unwrap_or_default()
}

const ROLES: [(&str, &str); 6] = [
    ("lead", "Anh Hai"),
    ("gather", "Tí"),
    ("analyse", "Tèo"),
    ("make1", "Tủn 1"),
    ("make2", "Tủn 2"),
    ("review", "Bờm"),
];

/// A name without what does not belong in one.
fn tidy(name: &str) -> String {
    let good = |one: &char| one.is_alphanumeric() || " ._-".contains(*one);
    let kept: String = name
        .chars()
        .map(|one| if one.is_whitespace() { ' ' } else { one })
        .filter(good)
        .collect();
    let kept = kept.split_whitespace().collect::<Vec<_>>().join(" ");
    kept.chars().take(12).collect::<String>().trim().to_owned()
}

/// The names from the page, checked before anyone uses them. The first ones when they do not make a team.
fn names(given: &Value) -> [String; 6] {
    let first = ROLES.map(|(_, name)| name.to_owned());
    let found = ROLES.map(|(id, first)| {
        let name = given[id].as_str().map(tidy).unwrap_or_default();
        if name.is_empty() { first.into() } else { name }
    });
    let different: HashSet<String> = found.iter().map(|name| name.to_lowercase()).collect();
    if different.len() == ROLES.len() {
        found
    } else {
        first
    }
}

/// Somebody the visitor added to the team, as `readOwn` in `src/team/staff.ts` reads them.
#[derive(Debug, PartialEq)]
pub(super) struct Own {
    pub id: &'static str,
    pub name: String,
    pub kind: &'static str,
    pub body: String,
    pub never: String,
}

impl Own {
    fn read(it: &Value) -> Option<Self> {
        let one_of = |all: &[&'static str], name: &str| {
            let found = it[name].as_str()?;
            all.iter().copied().find(|one| *one == found)
        };
        let some = |text: String| (!text.is_empty()).then_some(text);
        let never = line(words_of(&it["never"]), 80);
        let rows = [0, 3, 6, 9, 12, 15];
        rows.contains(&it["row"].as_i64()?).then_some(())?;
        Some(Self {
            id: one_of(&["own1", "own2"], "id")?,
            name: some(tidy(words_of(&it["name"])))?,
            kind: one_of(&["gather", "analyse", "make"], "kind")?,
            body: some(line(words_of(&it["body"]), 160))?,
            never: some(never.trim_end_matches(['.', ' ']).to_owned())?,
        })
    }

    fn all(given: &Value) -> Vec<Self> {
        let mut found: Vec<Self> = Vec::new();
        for one in given
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Self::read)
        {
            if found.iter().all(|other| other.id != one.id) {
                found.push(one);
            }
        }
        found
    }
}

/// One line without control characters, at most so long as a browser counts letters.
fn line(text: &str, most: usize) -> String {
    let odd = |one: char| {
        one.is_control()
            || matches!(one, '\u{ad}' | '\u{600}'..='\u{605}' | '\u{61c}' | '\u{6dd}' | '\u{70f}' | '\u{180e}' | '\u{200b}'..='\u{200f}' | '\u{2028}'..='\u{202e}' | '\u{2060}'..='\u{2064}' | '\u{2066}'..='\u{206f}' | '\u{feff}' | '\u{fff9}'..='\u{fffb}' | '\u{e0001}' | '\u{e0020}'..='\u{e007f}')
    };
    let plain: String = text
        .chars()
        .map(|one| if odd(one) { ' ' } else { one })
        .collect();
    let plain = plain.split_whitespace().collect::<Vec<_>>().join(" ");
    let mut room = most;
    let fits = |one: &char| {
        let left = room.checked_sub(one.len_utf16());
        room = left.unwrap_or(0);
        left.is_some()
    };
    let kept: String = plain.chars().take_while(fits).collect();
    kept.trim().to_owned()
}

/// Fetches one of your APIs. The agent only ever sees the answer, never the address or the key.
pub(super) async fn read_source(
    office: &Office,
    source: &Source,
    q: &str,
) -> std::result::Result<String, Problem> {
    // A file somebody added. Its words came along.
    if let Some(text) = &source.text {
        return Ok(text.clone());
    }
    let sought = utf8_percent_encode(q, IN_ADDRESS).to_string();
    let address = source.url.replace("{q}", &sought);
    if !is_web(&address) {
        return Err(Problem::new(
            "That is not a web address.",
            "Đó không phải địa chỉ web.",
            OURS,
        ));
    }
    let nobody = || {
        Problem::new(
            "No answer from that address.",
            "Địa chỉ đó không trả lời.",
            OURS,
        )
    };
    let call = office.shared.client.get(address);
    let mut call = call
        .header("accept", "application/json, text/*")
        .timeout(Duration::from_secs(15));
    if let (Some(header), Some(secret)) = (&source.header, &source.secret)
        && !header.is_empty()
        && !secret.is_empty()
    {
        call = call.header(header, secret);
    }
    let answer = call.send().await.map_err(|_| nobody())?;
    let status = answer.status();
    // Following it could carry the key to somewhere else.
    if status.is_redirection() {
        return Err(nobody());
    }
    if !status.is_success() {
        let status = status.as_u16();
        return Err(Problem::new(
            format!("It answered {status}."),
            format!("Địa chỉ đó trả lời {status}."),
            OURS,
        ));
    }
    let mut all = Vec::new();
    let mut pieces = answer.bytes_stream();
    while let Some(piece) = pieces.next().await {
        all.extend_from_slice(&piece.map_err(|_| nobody())?);
        if all.len() > SOURCE {
            break;
        }
    }
    let body = String::from_utf8_lossy(&all).into_owned();
    if length(&body) <= SOURCE {
        return Ok(body);
    }
    let mut room = SOURCE;
    let fits = |one: &char| {
        let left = room.checked_sub(one.len_utf16());
        room = left.unwrap_or(0);
        left.is_some()
    };
    let start: String = body.chars().take_while(fits).collect();
    Ok(format!("{start}\n[cut off here, there is more]"))
}

impl Call<'_> {
    /// One structured answer. With `show`, the page gets the JSON as it is written.
    async fn answer(
        &self,
        system: String,
        input: Value,
        schema: &Value,
        effort: &str,
        tell: Tell<'_>,
        show: bool,
    ) -> Result<Value> {
        let question = Question {
            maker: self.maker,
            tier: self.tier,
            key: self.key,
            other: self.other,
            system,
            input: input.to_string(),
            schema,
            effort,
        };
        for attempt in 0..2 {
            let mut hear = |heard: Heard| match heard {
                Heard::Used(uses) => {
                    tell(json!({"use": {"call": attempt.to_string(), "uses": uses}}));
                }
                Heard::Text(part) if show => tell(json!({"text": part})),
                Heard::Start if show => tell(json!({"reset": true})),
                _ => {}
            };
            let said = tokio::time::timeout(PATIENCE, self.office.ask(&question, &mut hear)).await;
            let said = said.map_err(|_| {
                Problem::new(
                    "There was no full answer within five minutes.",
                    "Năm phút rồi mà chưa trả lời xong.",
                    AGAIN,
                )
            })??;
            if let Some(said) = said {
                return Ok(said);
            }
        }
        Err(Problem::new(
            "The answer did not have the right shape, twice.",
            "Câu trả lời sai định dạng, hai lần liền.",
            NOTHING,
        )
        .into())
    }

    async fn plan(&self, body: &Value, sources: &[Source], tell: Tell<'_>) -> Result<Value> {
        let may_ask = is_set(&body["mayAsk"]);
        let extra = Own::all(&body["extra"]);
        let mut people = vec!["gather", "analyse", "make"];
        people.extend(extra.iter().map(|one| one.id));
        let part = object(vec![
            ("who", pick(&people)),
            ("type", pick(&TYPES)),
            ("tier", pick(&TIERS)),
            ("title", told("2 to 5 words")),
            (
                "goal",
                told("What must be true for it to count as done, under 9 words"),
            ),
            (
                "doing",
                told("What they are busy with, like: Counting chairs"),
            ),
            (
                "file",
                told("Short file name with an extension, like guests.csv. All different."),
            ),
            (
                "brief",
                told(
                    "What exactly to make, with every detail from the request that matters. Whoever does it sees nothing else of this talk.",
                ),
            ),
            (
                "needs",
                told_list(text(), "File names it has to wait for, or empty"),
            ),
            (
                "reads",
                told_list(
                    object(vec![("name", text()), ("q", text())]),
                    "APIs and files to read first, or empty",
                ),
            ),
        ]);
        let when = if may_ask {
            "Only when something is missing that would change the whole result: everything you need to know, asked in one message. Then leave tasks empty. Otherwise null."
        } else {
            "Always null. Decide yourself and write it in assumed."
        };
        let schema = object(vec![
            ("question", or_null(Some(when))),
            (
                "plan",
                told("One or two short sentences to the customer about the split"),
            ),
            ("assumed", list(text())),
            ("careful", json!({"type": "boolean"})),
            ("tasks", list(part)),
        ]);
        let [_, gather, analyse, make1, make2, _] = names(&body["names"]);
        let system = format!(
            "{}\n{}",
            words::HOUSE,
            words::planner([&gather, &analyse, &make1, &make2], &extra)
        );
        let apis: Vec<Value> = sources
            .iter()
            .map(|one| json!({"name": one.name, "about": one.about, "takes_q": one.url.contains("{q}")}))
            .collect();
        let input = json!({"request": body["ask"], "apis": apis});
        let made = self
            .answer(system, input, &schema, "medium", tell, false)
            .await?;
        if may_ask && is_set(&made["question"]) {
            return Ok(json!({"question": made["question"]}));
        }
        let mut tasks: Vec<Value> = Vec::new();
        let mut makers = 0;
        let wanted = made["tasks"].as_array().ok_or(Fault::Unread)?;
        for task in wanted.iter().take(5) {
            let mut one = task.as_object().ok_or(Fault::Unread)?.clone();
            let is_taken =
                |tasks: &[Value], file: &str| tasks.iter().any(|other| other["file"] == file);
            let mut file = words_of(&task["file"]).to_owned();
            if is_taken(&tasks, &file) {
                file = format!("{}-{file}", tasks.len() + 1);
            }
            let who = match words_of(&task["who"]) {
                "make" => {
                    makers += 1;
                    if makers % 2 == 1 { "make1" } else { "make2" }
                }
                who => who,
            };
            let all = task["reads"].as_array().into_iter().flatten();
            let reads: Vec<Value> = all
                .filter(|read| sources.iter().any(|source| read["name"] == source.name))
                .cloned()
                .collect();
            let names: Vec<Value> = reads.iter().map(|read| read["name"].clone()).collect();
            // Only earlier parts can be waited for, so nobody ends up waiting in a circle.
            let mut needs: Vec<Value> = Vec::new();
            for need in task["needs"].as_array().into_iter().flatten() {
                if !needs.contains(need) && tasks.iter().any(|other| other["id"] == *need) {
                    needs.push(need.clone());
                }
            }
            for (name, value) in [
                ("who", who.into()),
                ("reads", reads.into()),
                ("sources", names.into()),
                ("file", file.as_str().into()),
                ("id", file.as_str().into()),
                ("needs", Value::from(needs)),
            ] {
                one.insert(name.into(), value);
            }
            tasks.push(one.into());
        }
        if tasks.is_empty() {
            return Err(Problem::new(
                "There was nothing to split up. Try saying what you want to have at the end.",
                "Không có gì để chia. Bạn thử nói rõ cuối cùng muốn có gì.",
                OURS,
            )
            .into());
        }
        let lang = if body["lang"] == "vi" { "vi" } else { "en" };
        Ok(
            json!({"ask": body["ask"], "lang": lang, "plan": made["plan"], "assumed": made["assumed"], "careful": made["careful"], "tasks": tasks}),
        )
    }

    async fn hear(&self, body: &Value, tell: Tell<'_>) -> Result<Value> {
        let started = is_set(&body["started"]);
        let team = names(&body["names"]);
        let extra = Own::all(&body["extra"]);
        let known: Vec<Value> = body["tasks"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|task| {
                let at = ROLES.iter().position(|(id, _)| task["who"] == *id);
                let own = || extra.iter().find(|one| task["who"] == one.id);
                let who = at.map(|at| team[at].as_str());
                let who = who.or_else(|| own().map(|one| one.name.as_str()));
                let who = who.map(Value::from);
                given(&[
                    ("id", task.get("id")),
                    ("who", who.as_ref()),
                    ("title", task.get("title")),
                    ("file", task.get("file")),
                ])
            })
            .collect();
        let more = if started { "" } else { words::SPLIT };
        let system = format!("{}\n{}{more}", words::HOUSE, words::HEAR);
        let mut kinds = vec!["change", "answer", "job"];
        if !started {
            kinds.push("split");
        }
        let schema = object(vec![
            ("kind", pick(&kinds)),
            ("task", or_null(None)),
            ("note", text()),
        ]);
        let parts = Value::from(known.clone());
        let input = given(&[
            ("job", body.get("ask")),
            ("parts", Some(&parts)),
            ("papers", body.get("outputs")),
            ("message", body.get("text")),
        ]);
        let heard = self
            .answer(system, input, &schema, "low", tell, false)
            .await?;
        let kind = words_of(&heard["kind"]);
        if kind == "change" && known.iter().any(|one| one["id"] == heard["task"]) {
            return Ok(heard);
        }
        Ok(match kind {
            "job" | "split" => json!({"kind": kind}),
            _ => json!({"kind": "answer", "text": heard["note"]}),
        })
    }

    pub async fn step(&self, body: &Value, sources: &[Source], tell: Tell<'_>) -> Result<Value> {
        let field = |name: &str| body.get(name);
        let step = words_of(&body["step"]);
        match step {
            "plan" => return self.plan(body, sources, tell).await,
            "hear" => return self.hear(body, tell).await,
            "merge" => {
                let more = if is_set(&body["note"]) {
                    words::SOLVE
                } else {
                    ""
                };
                let system = format!("{}\n{}{more}", words::HOUSE, words::MERGE);
                let schema = object(vec![
                    ("title", told("2 to 7 words")),
                    (
                        "summary",
                        told(
                            "Plain text, no markdown, blank line between paragraphs, at most 120 words",
                        ),
                    ),
                    (
                        "review",
                        told_list(text(), "One short sentence each, or empty"),
                    ),
                ]);
                let input = given(&[
                    ("request", field("ask")),
                    ("assumed", field("assumed")),
                    ("parts", field("parts")),
                    ("known", field("known")),
                    ("note", field("note")),
                ]);
                let made = self
                    .answer(system, input, &schema, "medium", tell, true)
                    .await?;
                return typed(made, "final");
            }
            "final" => {
                let system = format!("{}\n{}", words::HOUSE, words::FINAL);
                let input = given(&[
                    ("request", field("ask")),
                    ("parts", field("parts")),
                    ("known", field("known")),
                    ("result", field("output")),
                ]);
                return self
                    .answer(system, input, &verdict(), "low", tell, false)
                    .await;
            }
            _ => {}
        }

        let task = &body["task"];
        let kind = words_of(&task["type"]);
        let extra = Own::all(&body["extra"]);
        let own = extra.iter().find(|one| task["who"] == one.id);
        let work = match words_of(&task["who"]) {
            "make1" | "make2" => "make",
            "make" => "",
            who => own.map_or(who, |one| one.kind),
        };
        let part = match work {
            "gather" => Some(words::GATHER),
            "analyse" => Some(words::ANALYSE),
            "make" => Some(words::MAKE),
            _ => None,
        };
        let (Some(schema), Some(part)) = (output(kind), part) else {
            return Err(Problem::new("Unknown part.", "Không rõ phần việc này.", OURS).into());
        };
        // The checker reads the source again too, not only what was written about it.
        let mut data = Map::new();
        for read in task["reads"].as_array().into_iter().flatten().take(4) {
            let (name, q) = (words_of(&read["name"]), words_of(&read["q"]));
            let Some(source) = sources.iter().find(|one| one.name == name) else {
                continue;
            };
            let sought = if q.is_empty() {
                String::new()
            } else {
                format!(" \"{q}\"")
            };
            tell(
                json!({"step": if source.text.is_some() { format!("read {name}") } else { format!("get api/{name}{sought}") }}),
            );
            let found = read_source(self.office, source, q).await;
            let found = found.unwrap_or_else(|Problem { en, .. }| {
                tell(json!({"step": format!("failed api/{name}: {en}")}));
                format!("MISSING: this API could not be read. {en}")
            });
            data.insert(name.into(), found.into());
        }
        let data = Value::from(data);
        let slip = given(&[
            ("title", task.get("title")),
            ("brief", task.get("brief")),
            ("goal", task.get("goal")),
            (
                "never",
                own.map(|one| Value::from(one.never.as_str())).as_ref(),
            ),
        ]);
        match step {
            "make" => {
                let how = if is_set(&body["previous"]) {
                    words::CHANGE
                } else {
                    words::FRESH
                };
                let input = given(&[
                    ("request", field("ask")),
                    ("part", Some(&slip)),
                    ("papers", field("inputs")),
                    ("data", Some(&data)),
                    ("current", field("previous")),
                    ("note", field("note")),
                ]);
                let more = own.map_or_else(String::new, |one| format!("\n{}", words::mine(one)));
                let system = format!("{}\n{part}{more}\n{how}", words::HOUSE);
                let made = self
                    .answer(system, input, &schema, "medium", tell, true)
                    .await?;
                typed(made, kind)
            }
            "check" => {
                let input = given(&[
                    ("request", field("ask")),
                    ("part", Some(&slip)),
                    ("papers", field("inputs")),
                    ("data", Some(&data)),
                    ("wishes", field("wishes")),
                    ("work", field("output")),
                ]);
                let rule = if own.is_some() { words::RULE } else { "" };
                let system = format!("{}\n{}{rule}", words::HOUSE, words::CHECK);
                self.answer(system, input, &verdict(), "low", tell, false)
                    .await
            }
            _ => Err(Problem::new("Unknown step.", "Không rõ bước này.", OURS).into()),
        }
    }
}

fn typed(mut made: Value, kind: &str) -> Result<Value> {
    let fields = made.as_object_mut().ok_or(Fault::Unread)?;
    fields.insert("type".into(), kind.into());
    Ok(made)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_tidied_and_have_to_make_a_team() {
        let first = names(&Value::Null);
        assert_eq!(first[0], "Anh Hai");
        let own =
            names(&json!({"lead": "  Bà \n Tư<b>! ", "gather": 5, "make1": "Một cái tên rất dài"}));
        assert_eq!(own[0], "Bà Tưb");
        assert_eq!((own[1].as_str(), own[3].as_str()), ("Tí", "Một cái tên"));
        assert_eq!(names(&json!({"lead": "tí"})), first);
    }

    #[test]
    fn a_source_has_a_name_and_nothing_too_long() {
        let good = json!({"name": "a", "url": "u", "about": "", "header": "h"});
        assert!(Source::read(&good).is_some());
        for (name, wrong) in [
            ("name", json!("")),
            ("url", json!(null)),
            ("about", json!("x".repeat(500))),
            ("secret", json!(1)),
        ] {
            let mut bad = good.clone();
            bad[name] = wrong;
            assert!(Source::read(&bad).is_none(), "{name}");
        }
    }
}
