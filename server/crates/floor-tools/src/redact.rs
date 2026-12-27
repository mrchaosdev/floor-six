//! Takes keys, tokens and passwords out of everything that goes to the maker of a model. Two ways, one behind the other:
//! what is written in the key files of the project is hidden wherever it turns up again, and what looks like a key is
//! hidden without anybody knowing it. A secret that looks like an ordinary word and is in no key file gets through.

use crate::policy::{is_secret, key_files};
use regex::{Captures, Regex, RegexBuilder};
use std::{collections::BTreeSet, fs, path::Path, sync::LazyLock};

/// Stands where something was hidden.
pub const HIDDEN: &str = "[hidden: looks like a key]";
const HIDDEN_FILE: &str = "[hidden: this file may hold keys]\n";
/// A key file that is larger than this holds something else.
const LARGEST: u64 = 256 * 1024;

/// These are the texts of this program. A test makes every one of them.
fn made(source: &str) -> Option<Regex> {
    RegexBuilder::new(source)
        .size_limit(1 << 24)
        .build()
        .inspect_err(|error| debug_assert!(false, "{error}"))
        .ok()
}

/// The whole of it goes.
const WHOLE: &[&str] = &[
    r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----(?s:.*?)(?:-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----|\z)",
    r"\bsk-[A-Za-z0-9_-]{16,}",
    r"\b(?:sk|rk|whsec)_(?:live_|test_)?[A-Za-z0-9]{16,}",
    r"\bgh[pousr]_[A-Za-z0-9]{20,}",
    r"\bgithub_pat_[A-Za-z0-9_]{20,}",
    r"\bgl(?:pat|sa|dt|rt)[-_][A-Za-z0-9_-]{16,}",
    r"\bnpm_[A-Za-z0-9]{30,}",
    r"\bpypi-[A-Za-z0-9_-]{30,}",
    r"\bxai-[A-Za-z0-9]{20,}",
    r"\bgsk_[A-Za-z0-9]{20,}",
    r"\bhf_[A-Za-z0-9]{20,}",
    r"\bAIza[A-Za-z0-9_-]{30,}",
    r"\bya29\.[A-Za-z0-9_-]{20,}",
    r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    r"\bxox[a-z]-[A-Za-z0-9-]{10,}",
    r"\bxapp-[A-Za-z0-9-]{10,}",
    r"https://hooks\.slack\.com/[A-Za-z0-9/]{20,}",
    r"https://discord(?:app)?\.com/api/webhooks/[A-Za-z0-9/_-]{20,}",
    r"\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}",
    r"\bshp(?:at|ca|pa|ss)_[A-Za-z0-9]{20,}",
    r"\bdo[opr]_v1_[a-f0-9]{32,}",
    r"\blin_api_[A-Za-z0-9]{20,}",
    r"\bAGE-SECRET-KEY-1[A-Z0-9]{20,}",
    r"\b[0-9]{8,10}:[A-Za-z0-9_-]{35}\b",
    r"\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]*",
];

/// What the names of secrets have in them.
const NAMED: &str = r"[\w.-]*(?:secret|token|passw(?:or)?d|passwd|passphrase|pwd|api[_-]?key|access[_-]?key|account[_-]?key|private[_-]?key|signing[_-]?key|encryption[_-]?key|credential)[\w.-]*";

struct Patterns {
    whole: Vec<Regex>,
    /// Someone's password in an address: `postgres://an:password@host`.
    address: Option<Regex>,
    bearer: Option<Regex>,
    quoted: Option<Regex>,
    setting: Option<Regex>,
    bare: Option<Regex>,
    /// The middle of a key file of which the first line is not there.
    block: Option<Regex>,
    section: Option<Regex>,
    /// `path:12: text`, or `commit:path:12:text`, as searches print it.
    place: Option<Regex>,
    set: Option<Regex>,
}

static PATTERNS: LazyLock<Patterns> = LazyLock::new(|| Patterns {
    whole: WHOLE.iter().filter_map(|one| made(one)).collect(),
    address: made(r"(\b[a-z][a-z0-9+.-]*://[^\s:/@]*:)([^\s/@]{3,})(@)"),
    bearer: made(r"(?i)(\b(?:bearer|basic)\s+)([A-Za-z0-9+/._~-]{20,}=*)()"),
    quoted: made(&format!(
        r#"(?i)(\b{NAMED}["'`]?\s*(?:=>|:=|==?=?|:)\s*["'`])([^\s"'`]{{8,}})(["'`])"#
    )),
    // `DB_PASSWORD=x`, the way files with settings are written, also behind a number, a path or a sign of a change.
    setting: made(r#"(\b[A-Z][A-Z0-9_]*=["']?)([^\s"']{4,})(["']?)"#),
    bare: made(&format!(
        r"(?im)((?:^|[\s:+-]){NAMED}\s*[:=]\s*)([A-Za-z0-9+/_=@!#%^&*~.-]{{8,}})(\s*$)"
    )),
    block: made(r"(?m)^((?:\d+\t|[ +-])?)([A-Za-z0-9+/]{60,76}={0,2})($)"),
    section: made(r"(?m)^(?:diff --(?:git|cc|combined) (.*)|commit [0-9a-f]{7,}.*|=== (.*))$"),
    place: made(r"(?m)^((?:([^\s:]+):)?([^\s:]+?)(?::|-\d+-)(?:\d+:)?).+$"),
    set: made(r#"^\s*(?:export\s+)?["']?([\w.-]+)["']?\s*[:=]\s*(.+?),?\s*$"#),
});

static NAME: LazyLock<Option<Regex>> = LazyLock::new(|| made(&format!("(?i)^{NAMED}$")));

/// Whether the name says that there is a secret behind it.
fn is_named(name: &str) -> bool {
    NAME.as_ref().is_some_and(|one| one.is_match(name))
}

/// Something that everybody writes where a secret would be.
fn is_filler(value: &str) -> bool {
    let value = value.to_lowercase();
    value.starts_with(['$', '<', '{', '%'])
        || value.contains("${")
        || value.contains("process.env")
        || ["your", "xxx", "***", "...", "changeme", "example"]
            .iter()
            .any(|one| value.starts_with(one))
}

/// More than words: with digits, or long and in one piece.
fn is_dense(value: &str) -> bool {
    let digit = value.bytes().any(|one| one.is_ascii_digit());
    let letter = value.bytes().any(|one| one.is_ascii_alphabetic());
    let words = value
        .bytes()
        .all(|one| one.is_ascii_lowercase() || matches!(one, b'-' | b'_' | b'.' | b'/' | b':'));
    (digit && letter && value.len() >= 8)
        || (value.len() >= 16 && !words)
        || (value.len() >= 16 && value.bytes().all(|one| one.is_ascii_lowercase()))
}

/// What a job must not tell anybody.
#[derive(Debug, Default)]
pub struct Secrets {
    /// The longest first, so that no half of one is left.
    known: Vec<String>,
}

impl Secrets {
    /// From the files with keys below these folders.
    pub fn of(folders: &[&Path]) -> Self {
        let mut known = BTreeSet::new();
        for folder in folders {
            for file in key_files(folder) {
                let file = folder.join(file);
                if fs::metadata(&file).is_ok_and(|one| one.is_file() && one.len() <= LARGEST)
                    && let Ok(text) = fs::read(&file)
                {
                    values(&String::from_utf8_lossy(&text), &mut known);
                }
            }
        }
        let mut known: Vec<String> = known.into_iter().collect();
        known.sort_by_key(|one| std::cmp::Reverse(one.len()));
        Self { known }
    }

    /// The text without its secrets.
    pub fn hide(&self, text: &str) -> String {
        let mut text = without_files(text);
        if let Some(place) = &PATTERNS.place {
            let hide = |found: &Captures| {
                let names = [found.get(2), found.get(3)];
                if names.iter().flatten().any(|one| is_secret(one.as_str())) {
                    format!("{}{HIDDEN}", &found[1])
                } else {
                    found[0].to_owned()
                }
            };
            text = place.replace_all(&text, hide).into_owned();
        }
        for secret in &self.known {
            if text.contains(secret.as_str()) {
                text = text.replace(secret.as_str(), HIDDEN);
            }
        }
        let all = &*PATTERNS;
        for one in &all.whole {
            text = one.replace_all(&text, HIDDEN).into_owned();
        }
        text = middle(&all.address, &text, |found| !is_filler(&found[2]));
        text = middle(&all.bearer, &text, |found| is_dense(&found[2]));
        text = middle(&all.quoted, &text, |found| {
            !is_filler(&found[2]) && is_dense(&found[2])
        });
        text = middle(&all.setting, &text, |found| {
            let name = found[1].split('=').next().unwrap_or_default();
            is_named(name) && !is_filler(&found[2])
        });
        text = middle(&all.bare, &text, |found| {
            !is_filler(&found[2]) && is_dense(&found[2])
        });
        middle(&all.block, &text, |found| {
            let has = |how: fn(&u8) -> bool| found[2].as_bytes().iter().any(how);
            has(u8::is_ascii_lowercase) && has(u8::is_ascii_uppercase) && has(u8::is_ascii_digit)
        })
    }
}

/// Hides the second of three pieces when `is_one` says so.
fn middle(pattern: &Option<Regex>, text: &str, is_one: impl Fn(&Captures) -> bool) -> String {
    let Some(pattern) = pattern else {
        return text.into();
    };
    pattern
        .replace_all(text, |found: &Captures| {
            if found[2].contains("[hidden") || !is_one(found) {
                found[0].to_owned()
            } else {
                format!("{}{HIDDEN}{}", &found[1], &found[3])
            }
        })
        .into_owned()
}

/// What git tells about a file with keys, also one that was taken out long ago.
fn without_files(text: &str) -> String {
    let Some(section) = &PATTERNS.section else {
        return text.into();
    };
    let mut out = String::new();
    let (mut from, mut hiding) = (0, false);
    for found in section.captures_iter(text) {
        let Some(all) = found.get(0) else { continue };
        if !hiding {
            out.push_str(&text[from..all.start()]);
        }
        // With or without `a/` in front, and with quotes when there are unusual letters.
        let secret = (1..=2)
            .filter_map(|n| found.get(n))
            .flat_map(|paths| paths.as_str().split(' '))
            .any(|path| is_secret(path.trim_matches('"')));
        out.push_str(all.as_str());
        from = all.end();
        if secret {
            out.push('\n');
            out.push_str(HIDDEN_FILE);
        }
        hiding = secret;
    }
    if !hiding {
        out.push_str(&text[from..]);
    }
    out
}

/// What is secret in a file of settings, or in one that is nothing but a key.
fn values(text: &str, known: &mut BTreeSet<String>) {
    for line in text.lines() {
        let line = line.trim();
        if line.starts_with(['#', ';']) || line.starts_with("-----") {
            continue;
        }
        let set = PATTERNS.set.as_ref().and_then(|set| set.captures(line));
        let (name, value) = match &set {
            Some(set) => (&set[1], set[2].trim_matches(['"', '\''])),
            None => ("", line),
        };
        let least = if is_named(name) { 6 } else { 8 };
        let secret = is_named(name) || is_dense(value);
        if value.len() >= least && secret && !is_filler(value) && !value.contains(' ') {
            known.insert(value.to_owned());
        }
        // Also when somebody puts the address together again.
        if let Some(address) = &PATTERNS.address
            && let Some(found) = address.captures(value)
            && found[2].len() >= 6
        {
            known.insert(found[2].to_owned());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// None of them is real. They are put together here, so that nobody who looks for keys finds one in this file.
    fn fakes() -> Vec<String> {
        let long = "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8s9T0";
        let upper = "A1B2C3D4E5F6G7H8";
        [
            "sk-ant-api03-@",
            "sk-proj-@",
            "sk_live_@",
            "rk_live_@",
            "whsec_@",
            "ghp_@",
            "gho_@",
            "github_pat_@",
            "glpat-@",
            "npm_@",
            "pypi-@",
            "xai-@",
            "gsk_@",
            "hf_@",
            "AIza@",
            "ya29.@",
            "xoxb-123-@",
            "https://hooks.slack.com/services/T0/B0/@",
            "SG.@.@",
            "shpat_@",
            "lin_api_@",
            "123456789:AAa1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q",
            "eyJhbGciOi.eyJzdWIiOi.@",
        ]
        .iter()
        .map(|one| one.replace('@', long))
        .chain([format!("AKIA{upper}"), format!("ASIA{upper}")])
        .collect()
    }

    #[test]
    fn every_pattern_can_be_read() {
        let all = &*PATTERNS;
        assert_eq!(all.whole.len(), WHOLE.len());
        for one in [
            &all.address,
            &all.bearer,
            &all.quoted,
            &all.setting,
            &all.bare,
            &all.block,
            &all.section,
            &all.place,
            &all.set,
            &*NAME,
        ] {
            assert!(one.is_some());
        }
    }

    #[test]
    fn what_looks_like_a_key_is_hidden_wherever_it_stands() {
        let none = Secrets::default();
        for fake in fakes() {
            for around in [
                "@",
                "const x = \"@\";",
                "12\tcall(@)",
                "a.js:3: @",
                "+  @",
                "{\"a\":\"@\"}",
                "x=@&y=1",
            ] {
                let text = none.hide(&around.replace('@', &fake));
                assert!(!text.contains(&fake[fake.len() - 12..]), "{text}");
                assert!(text.contains(HIDDEN), "{text}");
            }
        }
    }

    #[test]
    fn a_name_that_says_secret_is_enough() {
        let none = Secrets::default();
        for line in [
            "DB_PASSWORD=Swordfish",
            "export DB_PASSWORD='Swordfish'",
            "3\tDB_PASSWORD=Swordfish",
            "+DB_PASSWORD=Swordfish",
            "config/x:3:DB_PASSWORD=Swordfish",
            "postgres://an:Swordfish@db.local/shop",
            "const password = \"Swordfish77\";",
            "\"apiKey\": \"Swordfish77\"",
            "client_secret: Swordfish77",
            "aws_secret_access_key = Swordfish/77+aaaaaaaaaaaaaaaaaaaaaa",
            "Authorization: Bearer Swordfish77aaaaaaaaaaaaa",
        ] {
            let text = none.hide(line);
            assert!(!text.contains("Swordfish"), "{line} -> {text}");
        }
    }

    #[test]
    fn ordinary_code_stays_as_it_is() {
        let none = Secrets::default();
        for line in [
            "const token = readToken(request);",
            "password: string,",
            "token: args.next()",
            "const HEADER_TOKEN = \"x-floor-six-token\";",
            "\"password\": \"Password\",",
            "PASSWORD=$DB_PASSWORD npm test",
            "TOKEN=your-token-here",
            "secret: process.env.SECRET_1",
            "commit 0123456789abcdef0123456789abcdef01234567",
            "index 0123456..89abcde 100644",
            "import { applyCoupons } from \"../src/coupons.js\";",
            "http://localhost:3000/a@b",
            "NODE_ENV=production PORT=3000",
            "  \"integrity\": \"sha512-abc\"",
            "ok 1 - the total is right",
        ] {
            assert_eq!(none.hide(line), line);
        }
        // The sample itself has nothing to hide.
        let sample = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../test/sample-repo");
        for file in [
            "src/cart.js",
            "src/coupons.js",
            "test/cart.test.js",
            "README.md",
            "package.json",
        ] {
            let text = fs::read_to_string(sample.join(file)).unwrap();
            assert_eq!(none.hide(&text), text, "{file}");
        }
    }

    #[test]
    fn private_keys_go_whole_and_also_from_the_middle_on() {
        let none = Secrets::default();
        let line = "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7VJTUt9Us8cKj";
        let word = "PRIVATE KEY";
        let whole = format!("a\n-----BEGIN {word}-----\n{line}\n{line}\n-----END {word}-----\nb\n");
        assert_eq!(none.hide(&whole), format!("a\n{HIDDEN}\nb\n"));
        let begun = format!("a\n-----BEGIN RSA {word}-----\n{line}\n");
        assert_eq!(none.hide(&begun), format!("a\n{HIDDEN}"));
        assert!(
            !none
                .hide(&format!("7\t{line}\n8\t{line}\n"))
                .contains("MIIE")
        );
    }

    #[test]
    fn what_is_in_a_key_file_is_known_everywhere() {
        let all = tempfile::tempdir().unwrap();
        fs::create_dir(all.path().join("config")).unwrap();
        fs::write(
            all.path().join(".env"),
            "# a note\nNODE_ENV=production\nPORT=3000\nPASSWORD=lantern\nOTHER=\"plain-but-l0ng\"\nDB=mysql://a:doorbell@h/x\n",
        )
        .unwrap();
        fs::write(
            all.path().join("config/secrets.json"),
            "{\n  \"pepper\": \"cinnamon99\",\n  \"debug\": true\n}\n",
        )
        .unwrap();
        let secrets = Secrets::of(&[all.path()]);
        let text = "it said lantern, plain-but-l0ng, doorbell and cinnamon99 in production on 3000";
        let hidden = secrets.hide(text);
        for word in ["lantern", "l0ng", "doorbell", "cinnamon"] {
            assert!(!hidden.contains(word), "{hidden}");
        }
        assert!(hidden.contains("in production on 3000"));
    }

    #[test]
    fn history_does_not_tell_what_a_key_file_held() {
        let id = "0123456789abcdef0123456789abcdef01234567";
        let text = format!(
            "commit {id}\nAuthor: An\n\ndiff --git a/.env b/.env\n--- a/.env\n+++ /dev/null\n-NAME=quiet\n\ndiff --git a/src/a.js b/src/a.js\n+one\ncommit {id}\ndiff --git a/x.pem b/x.pem\n-two\n"
        );
        let hidden = Secrets::default().hide(&text);
        assert!(hidden.contains("+one") && hidden.matches("commit").count() == 2);
        assert!(
            !hidden.contains("quiet") && !hidden.contains("-two"),
            "{hidden}"
        );
        for line in [
            "HEAD~3:.env:NAME=quiet",
            ".env:1:NAME=quiet",
            ".env-1-NAME=quiet",
            "diff --git .env .env\n+quiet",
            "diff --cc .env\n++quiet",
        ] {
            assert!(!Secrets::default().hide(line).contains("quiet"), "{line}");
        }
    }
}
