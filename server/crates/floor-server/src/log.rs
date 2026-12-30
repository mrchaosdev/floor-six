//! What went wrong, in a file that can be sent to whoever repairs it. So nothing in it may open a door:
//! every line goes through [`Log::hidden`] before it is written, whoever writes it.

use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use regex::Regex;
use std::{
    fmt::Display,
    fs::{self, File},
    io::{self, Write},
    path::{Path, PathBuf},
    sync::{Mutex, MutexGuard, PoisonError},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

/// Then it becomes the old one, and the one that was old goes. So there are never more than two of this size.
const LARGEST: u64 = 1024 * 1024;
/// Of one line. Git can have a lot to say.
const LONGEST: usize = 8 * 1024;
const HIDDEN: &str = "[hidden]";

/// What looks like a key or a token, also when nobody told us about it. The first group stays.
const PATTERNS: &[&str] = &[
    // The ways the makers of models, GitHub and others begin their keys.
    r"()\b(?:sk|rk|pk|xai|pplx|gsk|hf|r8|key|ghp|gho|ghu|ghs|ghr|glpat|npm|github_pat)[-_][A-Za-z0-9_\-]{12,}",
    r"()\bAIza[A-Za-z0-9_\-]{16,}",
    r"()\b(?:AKIA|ASIA)[A-Z0-9]{12,}",
    r"()\beyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-.]+",
    r"()\b[0-9a-fA-F]{40,}\b",
    r"(?i)\b((?:bearer|basic)\s+)[A-Za-z0-9+/=_.~\-]{6,}",
    // `x-api-key: ...`, `"token":"..."`, `?key=...`
    r#"(?i)((?:key|token|secret|passw(?:or)?d|authorization|credentials?)["']?\s*[:=]\s*["']?)[^\s"'&,;}]{4,}"#,
    r"(://)[^/\s@]+@",
];

pub struct Log {
    folder: PathBuf,
    secrets: Mutex<Vec<String>>,
    patterns: Vec<Regex>,
    writing: Mutex<()>,
}

fn lock<T>(it: &Mutex<T>) -> MutexGuard<'_, T> {
    it.lock().unwrap_or_else(PoisonError::into_inner)
}

/// `2026-12-28T03:04:05Z`, without a library that knows about time zones.
fn time(since: Duration) -> String {
    let seconds = since.as_secs();
    let (days, rest) = (seconds / 86_400, seconds % 86_400);
    // Counted in years that begin in March, so that the odd day of a leap year comes last.
    let day = days + 719_468;
    let era = day / 146_097;
    let of_era = day % 146_097;
    let year = (of_era - of_era / 1460 + of_era / 36_524 - of_era / 146_096) / 365;
    let of_year = of_era - (365 * year + year / 4 - year / 100);
    let month = (5 * of_year + 2) / 153;
    let day = of_year - (153 * month + 2) / 5 + 1;
    let (month, next) = if month < 10 {
        (month + 3, 0)
    } else {
        (month - 9, 1)
    };
    let year = era * 400 + year + next;
    let (hour, minute, second) = (rest / 3600, rest / 60 % 60, rest % 60);
    format!("{year}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

impl Log {
    /// Writes in the folder `logs` of `data`, which is made with the first line.
    pub fn new(data: &Path) -> Self {
        Self {
            folder: data.join("logs"),
            secrets: Mutex::default(),
            patterns: PATTERNS
                .iter()
                .filter_map(|one| Regex::new(one).ok())
                .collect(),
            writing: Mutex::default(),
        }
    }

    pub fn file(&self) -> PathBuf {
        self.folder.join("floor-six.log")
    }

    /// From now on `secret` is not in any line. For the token, and for every key as soon as it is known.
    pub fn hide(&self, secret: &str) {
        let secret = secret.trim();
        // Something this short is in many words, and is no key.
        if secret.len() < 6 {
            return;
        }
        let quoted = serde_json::to_string(secret).unwrap_or_default();
        let mut secrets = lock(&self.secrets);
        for form in [
            secret.to_owned(),
            utf8_percent_encode(secret, NON_ALPHANUMERIC).to_string(),
            quoted.trim_matches('"').to_owned(),
        ] {
            if !secrets.contains(&form) {
                secrets.push(form);
            }
        }
        // The longest first: one key may begin with another.
        secrets.sort_by_key(|one| std::cmp::Reverse(one.len()));
    }

    /// `text` without anything that opens a door.
    pub fn hidden(&self, text: &str) -> String {
        let mut text = text.to_owned();
        for secret in &*lock(&self.secrets) {
            text = text.replace(secret, HIDDEN);
        }
        for pattern in &self.patterns {
            text = pattern
                .replace_all(&text, |found: &regex::Captures| {
                    format!("{}{HIDDEN}", found.get(1).map_or("", |one| one.as_str()))
                })
                .into_owned();
        }
        text
    }

    /// One line about something that went wrong in `place`. Never fails: a log that cannot be written is no reason to stop.
    pub fn error(&self, place: &str, what: impl Display) {
        // Hidden first and cut after, so that no half of a key is left at the end.
        let text = self.hidden(&format!("{place}: {what}"));
        let mut line = String::new();
        for one in text.chars() {
            if line.len() > LONGEST {
                line.push_str(" [cut]");
                break;
            }
            match one {
                '\n' => line.push_str("\\n"),
                // Whoever reads this in a terminal should not have it take orders.
                one if one.is_control() => line.push(' '),
                one => line.push(one),
            }
        }
        let since = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default();
        if let Err(error) = self.write(&format!("{} {line}\n", time(since))) {
            eprintln!("The log could not be written: {error}");
        }
    }

    fn write(&self, line: &str) -> io::Result<()> {
        let _writing = lock(&self.writing);
        let file = self.file();
        if fs::metadata(&file).is_ok_and(|about| about.len() + line.len() as u64 > LARGEST) {
            floor_repo::write::rename(&file, &self.folder.join("floor-six.old.log"))?;
        }
        fs::create_dir_all(&self.folder)?;
        // Opened for each line. There are few, and another server may be writing here as well.
        let mut options = File::options();
        options.create(true).append(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o600);
        }
        options.open(&file)?.write_all(line.as_bytes())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use floor_core::wire::{ApiError, ErrorCode};

    fn all(log: &Log) -> String {
        let old = fs::read_to_string(log.folder.join("floor-six.old.log")).unwrap_or_default();
        old + &fs::read_to_string(log.file()).unwrap_or_default()
    }

    #[test]
    fn times_are_right() {
        for (seconds, text) in [
            (0, "1970-01-01T00:00:00Z"),
            (951_782_400, "2000-02-29T00:00:00Z"),
            (1_798_390_800, "2026-12-27T17:00:00Z"),
            (4_107_542_399, "2100-02-28T23:59:59Z"),
            (4_107_542_400, "2100-03-01T00:00:00Z"),
        ] {
            assert_eq!(time(Duration::from_secs(seconds)), text);
        }
    }

    /// Keys nobody told the log about, made up here, in every place where one can turn up.
    #[test]
    fn what_looks_like_a_key_is_hidden() {
        let all_kinds = tempfile::tempdir().unwrap();
        let log = Log::new(all_kinds.path());
        let body = "FAKEfake0123456789abcdefFAKEfake";
        let hex = "0123456789abcdef".repeat(4);
        for key in [
            format!("sk-ant-api03-{body}"),
            format!("sk-proj-{body}_-x"),
            format!("AIza{body}"),
            format!("gsk_{body}"),
            format!("xai-{body}"),
            format!("ghp_{body}"),
            format!("github_pat_{body}"),
            "AKIAFAKEFAKEFAKEFAKE".into(),
            format!("eyJ{body}.{body}.{body}"),
            hex.clone(),
        ] {
            for text in [
                key.clone(),
                format!("invalid x-api-key: {key}, try again"),
                format!("https://x.example/v1?key={key}&a=1"),
                format!("{{\"error\":\"{key}\"}}"),
                format!("Authorization: Bearer {key}"),
                format!("line\n{key}\nline"),
                format!("({key})"),
            ] {
                let hidden = log.hidden(&text);
                assert!(
                    !hidden.contains(&key) && hidden.contains(HIDDEN),
                    "{hidden}"
                );
            }
        }
        for (text, hidden) in [
            ("password=hunter22 next", "password=[hidden] next"),
            ("\"token\": \"abcdef\"", "\"token\": \"[hidden]\""),
            (
                "https://an:pw@git.example/x",
                "https://[hidden]git.example/x",
            ),
            (
                "src/keyboard.js:14 is broken",
                "src/keyboard.js:14 is broken",
            ),
            (
                "Git refused. (fatal: bad object 4b5a942c)",
                "Git refused. (fatal: bad object 4b5a942c)",
            ),
        ] {
            assert_eq!(log.hidden(text), hidden);
        }
    }

    #[test]
    fn a_known_secret_is_in_no_line_however_it_is_written() {
        let folder = tempfile::tempdir().unwrap();
        let log = Log::new(folder.path());
        // Of no shape that anybody knows.
        let key = "một khóa/lạ+\"quá\"=";
        log.hide(key);
        log.hide("abc");
        let quoted = serde_json::to_string(key).unwrap();
        let encoded = utf8_percent_encode(key, NON_ALPHANUMERIC).to_string();
        log.error("plain", key);
        log.error(key, "as the place");
        log.error("json", &quoted);
        log.error("address", format!("https://x.example/?q={encoded}"));
        log.error(
            "api",
            ApiError::new(ErrorCode::BadKey, key).with(format!("said {key}")),
        );
        log.error("cut", format!("{}{key}", "x".repeat(LONGEST - 10)));
        log.error("short", "abc stays");
        let text = all(&log);
        assert_eq!(text.lines().count(), 7);
        for form in [
            key,
            "khóa/lạ",
            quoted.trim_matches('"'),
            &encoded,
            &encoded[..12],
        ] {
            assert!(!text.contains(form), "{form} in {text}");
        }
        assert!(text.contains("abc stays"));
    }

    #[test]
    fn it_stays_small_and_every_entry_is_one_line() {
        let folder = tempfile::tempdir().unwrap();
        let log = Log::new(folder.path());
        log.error("git", "one\r\ntwo\x1b[31m");
        let text = all(&log);
        assert!(text.ends_with(" git: one \\ntwo [31m\n"), "{text:?}");
        let long = "y ".repeat(LONGEST);
        for n in 0..400 {
            log.error(&n.to_string(), &long);
        }
        for entry in fs::read_dir(&log.folder).unwrap() {
            assert!(entry.unwrap().metadata().unwrap().len() <= LARGEST);
        }
        assert_eq!(fs::read_dir(&log.folder).unwrap().count(), 2);
        assert!(all(&log).contains(" 399: y "));
    }
}
