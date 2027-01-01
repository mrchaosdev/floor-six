//! What can go wrong, in words for whoever is looking at the page, and what can be done about it.

use super::{Env, makers::Name};
use serde_json::{Map, Value, json};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(super) enum Lang {
    En,
    Vi,
}

/// The page decides with these what to try next. `src/team/trouble.ts` says what each means.
#[derive(Clone, Copy, Default, Debug)]
pub(super) struct Hint {
    pub again: bool,
    pub all: bool,
    pub down: bool,
    pub size: bool,
    pub wait: Option<u64>,
}

pub(super) const NOTHING: Hint = Hint {
    again: false,
    all: false,
    down: false,
    size: false,
    wait: None,
};
pub(super) const AGAIN: Hint = Hint {
    again: true,
    ..NOTHING
};
pub(super) const DOWN: Hint = Hint {
    down: true,
    ..NOTHING
};
pub(super) const BOTH: Hint = Hint {
    again: true,
    ..DOWN
};
/// Asking another maker would not change these.
pub(super) const OURS: Hint = Hint {
    all: true,
    ..NOTHING
};

/// Something we can put into words, in both languages.
#[derive(Clone, Debug)]
pub(super) struct Problem {
    pub en: String,
    pub vi: String,
    pub hint: Hint,
}

impl Problem {
    pub fn new(en: impl Into<String>, vi: impl Into<String>, hint: Hint) -> Self {
        Self {
            en: en.into(),
            vi: vi.into(),
            hint,
        }
    }
}

#[derive(Debug)]
pub(super) enum Fault {
    Known(Problem),
    /// What a maker said, with its number, or without one when it came in the middle of an answer.
    Said {
        status: Option<u16>,
        code: String,
        kind: String,
        message: String,
        wait: Option<u64>,
    },
    /// An answer that is not what it should be.
    Unread,
    /// Nobody there.
    Nobody,
    /// It broke off.
    Cut,
}

impl From<Problem> for Fault {
    fn from(problem: Problem) -> Self {
        Self::Known(problem)
    }
}

pub(super) type Result<T> = std::result::Result<T, Fault>;

pub(super) fn no_key(maker: Name) -> Problem {
    Problem::new(
        format!("There is no {} key yet.", maker.en()),
        format!("Chưa có key của {}.", maker.vi()),
        DOWN,
    )
}

pub(super) fn declined(maker: Name) -> Problem {
    Problem::new(
        format!("{} declined this request.", maker.en()),
        format!("{} từ chối yêu cầu này.", maker.vi()),
        OURS,
    )
}

fn broke(maker: Name) -> Problem {
    Problem::new(
        format!("The connection to {} broke off.", maker.en()),
        format!("Mất kết nối với {} giữa chừng.", maker.vi()),
        BOTH,
    )
}

fn no_credit(maker: Name) -> Problem {
    Problem::new(
        format!("The {} account has run out of credit.", maker.en()),
        format!("Tài khoản {} hết tiền.", maker.vi()),
        DOWN,
    )
}

pub(super) fn early(maker: Name, why: &str, hint: Hint) -> Problem {
    Problem::new(
        format!("{} stopped early ({why}).", maker.en()),
        format!("{} dừng giữa chừng ({why}).", maker.vi()),
        hint,
    )
}

fn has(text: &str, words: &[&str]) -> bool {
    let text = text.to_lowercase();
    words.iter().any(|word| text.contains(word))
}

fn is_refusal(text: &str) -> bool {
    has(
        text,
        &[
            "polic",
            "safety",
            "prohibited",
            "invalid_prompt",
            "blocked",
            "usage guidelines",
        ],
    )
}

/// Gemini names its limits, and then also tells you to look at your billing. That is about calls, not about money.
fn is_limited(text: &str) -> bool {
    has(text, &["quota exceeded for metric"])
}

fn is_unpaid(text: &str) -> bool {
    has(
        text,
        &[
            "insufficient_quota",
            "insufficientbalance",
            "insufficient balance",
            "insufficient_balance",
            "insufficient-balance",
            "billing",
            "credit balance",
            "credit_balance",
        ],
    )
}

/// A code may be a number or a word.
pub(super) fn word(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(text) => text.clone(),
        other => other.to_string(),
    }
}

/// An error a maker reports in the middle of an answer.
pub(super) fn reported(maker: Name, error: &Value) -> Problem {
    let code = word(&error["code"]);
    let message = error["message"].as_str().unwrap_or("unknown");
    let all = format!("{code} {message}");
    if is_refusal(&all) {
        return declined(maker);
    }
    if code == "402" || (is_unpaid(&all) && !is_limited(&all)) {
        return no_credit(maker);
    }
    Problem::new(
        format!("{} answered with an error: {message}", maker.en()),
        format!("{} báo lỗi: {message}", maker.en()),
        AGAIN,
    )
}

fn problem_of(fault: Fault, maker: Name) -> Problem {
    let (name, ten) = (maker.en(), maker.vi());
    let (status, code, kind, message, wait) = match fault {
        Fault::Known(problem) => return problem,
        Fault::Unread => {
            return Problem::new(
                format!("{name}’s answer could not be read."),
                format!("Không đọc được câu trả lời của {ten}."),
                AGAIN,
            );
        }
        Fault::Nobody if maker == Name::Other => {
            return Problem::new(
                "Nothing answers at this address. Is Ollama running?",
                "Không có gì trả lời ở địa chỉ này. Ollama đã bật chưa?",
                BOTH,
            );
        }
        Fault::Nobody | Fault::Cut => return broke(maker),
        Fault::Said {
            status,
            code,
            kind,
            message,
            wait,
        } => (status, code, kind, message, wait),
    };
    // The errors of Claude have a type and no code, and Gemini only repeats the status there.
    let code = if matches!(maker, Name::Claude | Name::Gemini) {
        String::new()
    } else {
        code
    };
    // Z.ai puts its own number in the body: 1113 and 1309 mean nothing left to pay with, 1301 means it would not do it.
    if maker == Name::Glm {
        match code.as_str() {
            "1113" | "1309" => return no_credit(maker),
            "1301" => return declined(maker),
            _ => {}
        }
    }
    let all = format!("{code} {kind} {message}");
    // Also halfway through an answer, where there is no status, only what the maker wrote.
    if status == Some(402) || code == "402" || (is_unpaid(&all) && !is_limited(&all)) {
        return no_credit(maker);
    }
    let Some(status) = status else {
        return if is_refusal(&message) {
            declined(maker)
        } else {
            broke(maker)
        };
    };
    let asked = || floor_model::wait_in(&message).map(|seconds| seconds.min(3600));
    let busy = Hint {
        wait: wait.or_else(asked),
        ..BOTH
    };
    // Gemini says with a limit of nothing that a free key does not get this model. Waiting does not help.
    let status = if status == 429 && has(&message, &["limit: 0,", "limit: 0 "]) {
        403
    } else {
        status
    };
    match status {
        401 => Problem::new(
            format!("The {name} API key was not accepted."),
            format!("{ten} không nhận API key này."),
            DOWN,
        ),
        400 if maker == Name::Gemini && has(&message, &["api key"]) => Problem::new(
            format!("The {name} API key was not accepted."),
            format!("{ten} không nhận API key này."),
            DOWN,
        ),
        400 if is_refusal(&all) => declined(maker),
        403 => Problem::new(
            format!("This {name} API key may not use the model."),
            format!("API key {ten} này không được dùng model đó."),
            Hint { size: true, ..DOWN },
        ),
        404 => Problem::new(
            format!("This {name} account cannot use one of the models."),
            format!("Tài khoản {ten} này không dùng được một trong các model."),
            Hint {
                size: true,
                ..NOTHING
            },
        ),
        429 => Problem::new(
            format!("{name} gets too many requests at once."),
            format!("{ten} đang nhận quá nhiều lượt gọi."),
            busy,
        ),
        408 | 409 | 500.. => Problem::new(
            format!("{name} is having trouble ({status})."),
            format!("{ten} đang trục trặc ({status})."),
            busy,
        ),
        _ => Problem::new(
            format!("{name} did not accept the request: {status} {message}"),
            format!("{ten} không nhận yêu cầu: {status} {message}"),
            NOTHING,
        ),
    }
}

/// Some makers echo the key they were sent. No message leaves the server with one in it.
const SECRETS: [&str; 9] = [
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN",
    "OPENAI_API_KEY",
    "OPENAI_ADMIN_KEY",
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "DEEPSEEK_API_KEY",
    "ZAI_API_KEY",
    "FLOOR_SIX_OTHER_KEY",
];

/// What follows the word Bearer, whoever it belongs to.
fn hide_bearer(text: &str) -> String {
    const WORD: &str = "bearer";
    // Only the letters of ASCII change, so every place is the same in both.
    let low = text.to_ascii_lowercase();
    let (mut out, mut from) = (String::new(), 0);
    while let Some(found) = low[from..].find(WORD) {
        let end = from + found + WORD.len();
        let rest = &text[end..];
        let key = rest.trim_start();
        let ends = |one: char| one.is_whitespace() || "\"',;".contains(one);
        let length = key.find(ends).unwrap_or(key.len());
        if key.len() == rest.len() || length == 0 {
            out.push_str(&text[from..end]);
            from = end;
            continue;
        }
        out.push_str(&text[from..from + found]);
        out.push_str("Bearer [key]");
        from = end + (rest.len() - key.len()) + length;
    }
    out + &text[from..]
}

fn clean(message: &str, keys: &[String], env: &Env) -> String {
    let own = SECRETS.iter().filter_map(|name| env(name));
    let hidden = keys
        .iter()
        .cloned()
        .chain(own)
        .fold(message.to_owned(), |text, key| match key.trim() {
            key if key.len() >= 4 => text.replace(key, "[key]"),
            _ => text,
        });
    hide_bearer(&hidden)
}

/// What the page gets instead of an answer.
pub(super) fn explain(fault: Fault, maker: Name, lang: Lang, keys: &[String], env: &Env) -> Value {
    let Problem { en, vi, hint } = problem_of(fault, maker);
    let words = if lang == Lang::Vi { vi } else { en };
    let mut said = Map::new();
    said.insert("error".into(), clean(&words, keys, env).into());
    for (name, on) in [
        ("again", hint.again),
        ("all", hint.all),
        ("down", hint.down),
        ("size", hint.size),
    ] {
        if on {
            said.insert(name.into(), true.into());
        }
    }
    if let Some(wait) = hint.wait {
        said.insert("wait".into(), json!(wait));
    }
    said.into()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_key_stays_in_a_message() {
        let env: Env =
            std::sync::Arc::new(|name| (name == "ZAI_API_KEY").then(|| "env-secret".to_owned()));
        let said = clean(
            "Khóa BEARER abc-1, env-secret, mine-1 bearer và Bearer",
            &["mine-1".into(), "ab".into()],
            &env,
        );
        assert_eq!(said, "Khóa Bearer [key], [key], [key] Bearer [key] Bearer");
    }
}
