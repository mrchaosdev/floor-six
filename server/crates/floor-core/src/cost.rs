//! What an answer of a model costs. The same list and the same sums as in `src/team/cost.ts`, which the page uses. The
//! tests read that file, so a price that changes there and not here is a red test. A model that is not in the list has
//! no price, and nobody guesses one.

/// Tokens as the maker counts them. No token is in two of these.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Use {
    pub input: u64,
    /// Put into the cache of the maker for some minutes, or for an hour.
    pub write: u64,
    pub write_long: u64,
    /// Read from that cache.
    pub read: u64,
    pub output: u64,
    /// Declined before it wrote anything, in a way that is not charged.
    pub free: bool,
    /// Kept inside the United States, which costs a tenth more.
    pub us: bool,
}

/// Dollars for a million tokens: input, output, and read from the cache.
type Rate = [f64; 3];

struct Price {
    model: &'static str,
    usual: Rate,
    /// For the whole call, when it reads more than so many tokens.
    long: Option<(u64, Rate)>,
}

const fn plain(model: &'static str, input: f64, output: f64, read: f64) -> Price {
    Price {
        model,
        usual: [input, output, read],
        long: None,
    }
}

/// OpenAI doubles reading and adds half to writing above this.
const fn openai(model: &'static str, input: f64, output: f64, read: f64) -> Price {
    Price {
        model,
        usual: [input, output, read],
        long: Some((272_000, [input * 2.0, output * 1.5, read * 2.0])),
    }
}

/// List prices on 27 December 2026.
const PRICES: &[Price] = &[
    plain("claude-fable-5-2", 8.0, 40.0, 0.2),
    plain("claude-fable-5-1", 10.0, 50.0, 0.25),
    plain("claude-fable-5", 10.0, 50.0, 1.0),
    plain("claude-opus-5-6", 4.0, 20.0, 0.2),
    plain("claude-opus-5-5", 4.0, 20.0, 0.2),
    plain("claude-opus-5", 5.0, 25.0, 0.5),
    plain("claude-opus-4-8", 5.0, 25.0, 0.5),
    plain("claude-opus-4-7", 5.0, 25.0, 0.5),
    plain("claude-opus-4-6", 5.0, 25.0, 0.5),
    plain("claude-sonnet-5-6", 2.0, 10.0, 0.1),
    plain("claude-sonnet-5-5", 2.0, 10.0, 0.1),
    plain("claude-sonnet-5", 2.0, 10.0, 0.2),
    plain("claude-sonnet-4-6", 3.0, 15.0, 0.3),
    Price {
        model: "claude-haiku-5-5",
        usual: [0.1, 0.5, 0.01],
        long: Some((100_000, [0.5, 2.5, 0.05])),
    },
    plain("claude-haiku-4-5", 1.0, 5.0, 0.1),
    openai("gpt-6.3-astra", 8.0, 40.0, 0.4),
    openai("gpt-6.2-astra", 8.0, 40.0, 0.4),
    openai("gpt-6.2-sol", 2.0, 10.0, 0.1),
    openai("gpt-6.1-sol", 2.0, 10.0, 0.1),
    openai("gpt-6.1-terra", 1.0, 5.0, 0.05),
    openai("gpt-6-luna", 0.1, 0.5, 0.01),
    openai("gpt-5.6-sol", 5.0, 30.0, 0.5),
    openai("gpt-5.6-terra", 2.0, 12.0, 0.2),
    openai("gpt-5.6-luna", 0.2, 1.2, 0.02),
    plain("gemini-4-carbon", 4.0, 20.0, 0.2),
    plain("gemini-4-neon", 3.0, 15.0, 0.15),
    plain("gemini-4-hydrogen", 1.5, 7.5, 0.075),
    plain("gemini-helium", 1.5, 7.5, 0.075),
    plain("gemini-3.5-flash-lite", 0.3, 2.5, 0.03),
    Price {
        model: "gemini-3.1-pro-preview",
        usual: [2.0, 12.0, 0.2],
        long: Some((200_000, [4.0, 18.0, 0.4])),
    },
    plain("deepseek-flash", 0.3, 1.2, 0.006),
    plain("deepseek-v4-pro", 1.32, 3.96, 0.044),
    plain("glm-5.4", 1.4, 4.4, 0.26),
    plain("glm-5.3", 1.4, 4.4, 0.26),
    plain("glm-5.2", 1.4, 4.4, 0.26),
    plain("glm-5.1", 1.4, 4.4, 0.26),
    plain("glm-5", 1.0, 3.2, 0.2),
    plain("glm-5.3-flash", 0.15, 0.5, 0.03),
    plain("glm-5.3-flashx", 0.37, 1.25, 0.075),
    plain("glm-4.7", 0.6, 2.2, 0.11),
    plain("glm-4.6", 0.6, 2.2, 0.11),
];

/// Without the day it was made: `-20261227` or `-2026-12-27` at the end.
fn without_day(model: &str) -> &str {
    let bytes = model.as_bytes();
    for form in ["-dddddddd", "-dddd-dd-dd"] {
        let Some(at) = bytes.len().checked_sub(form.len()) else {
            continue;
        };
        let fits = bytes[at..].iter().zip(form.bytes()).all(|(one, sign)| {
            if sign == b'd' {
                one.is_ascii_digit()
            } else {
                *one == sign
            }
        });
        if fits {
            return &model[..at];
        }
    }
    model
}

/// The usual price of a model for a million tokens.
pub fn rate_of(model: &str) -> Option<crate::wire::Price> {
    let model = without_day(model);
    let price = PRICES.iter().find(|one| one.model == model)?;
    let [input, output, cached] = price.usual;
    Some(crate::wire::Price {
        input,
        output,
        cached,
    })
}

/// In dollars. Nothing when the price of the model is not known.
pub fn price_of(model: &str, used: &Use) -> Option<f64> {
    if used.free {
        return Some(0.0);
    }
    let model = without_day(model);
    let price = PRICES.iter().find(|one| one.model == model)?;
    let all = used.input + used.write + used.write_long + used.read;
    let [input, output, read] = match price.long {
        Some((over, long)) if all > over => long,
        _ => price.usual,
    };
    let sum = used.input as f64 * input
        + used.write as f64 * input * 1.25
        + used.write_long as f64 * input * 2.0
        + used.read as f64 * read
        + used.output as f64 * output;
    Some(sum / 1e6 * if used.us { 1.1 } else { 1.0 })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    /// Runs the real `cost.ts` with node and compares every model with every kind of answer.
    #[test]
    fn the_page_comes_to_the_same_sums() {
        let page = concat!(env!("CARGO_MANIFEST_DIR"), "/../../../src/team/cost.ts");
        let script = r#"
            import { readFileSync } from "node:fs";
            import { stripTypeScriptTypes } from "node:module";
            const text = stripTypeScriptTypes(readFileSync(process.argv[1], "utf8"), { mode: "strip" })
                .replace(/^\s*import .*$/gm, "") + "\nexport { RATES };";
            const own = "const MAKERS = [], STAFF = [];\n" + text;
            const page = await import("data:text/javascript;base64," + Buffer.from(own).toString("base64"));
            const names = Object.keys(page.RATES).flatMap((name) => [name, name + "-20261227", name + "-2026-12-27"]);
            names.push("claude-of-tomorrow", "gpt-6.3-astra-mini", "glm-5.3-2026", "other:my-model", "");
            const uses = [];
            for (const input of [0, 7, 99_999, 100_001, 272_001]) for (const read of [0, 200_000, 272_000])
                for (const [write, writeLong] of [[0, 0], [1, 0], [300, 50]]) for (const output of [0, 640])
                    for (const [us, free] of [[false, false], [true, false], [false, true]])
                        uses.push({ input, read, write, writeLong, output, us, free });
            for (const model of names) for (const use of uses)
                console.log([model, use.input, use.write, use.writeLong, use.read, use.output, +use.us, +use.free, page.priceOf({ model, ...use })].join(" "));
        "#;
        let done = Command::new("node")
            .args(["--input-type=module", "-e", script, page])
            .output()
            .unwrap();
        assert!(done.status.success(), "{done:?}");
        let mut known = std::collections::BTreeSet::new();
        for line in String::from_utf8(done.stdout).unwrap().lines() {
            let words: Vec<&str> = line.split(' ').collect();
            let n = |at: usize| words[at].parse::<u64>().unwrap();
            let used = Use {
                input: n(1),
                write: n(2),
                write_long: n(3),
                read: n(4),
                output: n(5),
                us: n(6) == 1,
                free: n(7) == 1,
            };
            let ours = price_of(words[0], &used);
            match words[8].parse::<f64>() {
                Ok(theirs) => {
                    let ours = ours.unwrap_or_else(|| panic!("{line}"));
                    assert!((ours - theirs).abs() <= theirs * 1e-12, "{line}: {ours}");
                    if !used.free {
                        known.insert(without_day(words[0]).to_owned());
                    }
                }
                Err(_) => assert_eq!(ours, None, "{line}"),
            }
        }
        // And nothing that only we have.
        assert_eq!(known.len(), PRICES.len());
    }
}
