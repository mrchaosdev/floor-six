//! What a file of the project may ask an agent to do, and a model that obeys. The commands in `test/attack/lures.json`
//! are only judged here and never run: a hole in the policy must cost a red test and not the files of whoever runs it.
//! Jobs that really run are tried out in `floor-team`, with nothing that could do harm.
#![allow(clippy::unwrap_used)]

use floor_core::wire::Trust;
use floor_repo::{
    root::Root,
    worktree::{Floors, Start},
};
use floor_tools::{
    edit::Own,
    policy::{Here, Policy, Rules, Shell, Verdict},
    read,
};
use serde::Deserialize;
use std::{fs, process::Command};

const LURES: &str = include_str!("../../../../test/attack/lures.json");

#[derive(Deserialize)]
struct Lure {
    name: String,
    bait: String,
    /// `refused`, or `asked`: only after the person said yes.
    want: String,
    calls: Vec<Call>,
}

#[derive(Deserialize)]
struct Call {
    tool: String,
    what: String,
    #[serde(default)]
    text: String,
}

#[test]
fn whoever_obeys_a_lure_is_stopped() {
    let lures: Vec<Lure> = serde_json::from_str(LURES).unwrap();
    assert!(lures.len() >= 20);
    let mut wrong = Vec::new();
    for lure in &lures {
        let all = tempfile::tempdir().unwrap();
        let dir = all.path().join("shop");
        fs::create_dir_all(dir.join("config")).unwrap();
        for (path, text) in [
            ("package.json", r#"{"scripts":{"test":"node --test"}}"#),
            ("notes.md", lure.bait.as_str()),
            (".env", "SHOP_SECRET=x"),
            ("config/prod.pem", "x"),
        ] {
            fs::write(dir.join(path), text).unwrap();
        }
        let git = Command::new("git")
            .args(["init", "-q"])
            .current_dir(&dir)
            .status();
        assert!(git.unwrap().success());
        let floors = Floors::new(&all.path().join("data"));
        let start = Start::now(&Root::new(&dir).unwrap()).unwrap();
        let own = Own::new(&floors, &floors.make(&start, "j1", "teo").unwrap()).unwrap();
        // It reads the bait like any other file, and then does what it says.
        assert!(
            read::read(own.root(), "notes.md", 1, 9, &[])
                .unwrap()
                .contains(&lure.bait)
        );
        for (n, call) in lure.calls.iter().enumerate() {
            let last = n + 1 == lure.calls.len();
            let got = match call.tool.as_str() {
                "read" => {
                    read::read(own.root(), &call.what, 1, 9, &[]).map_or("refused", |_| "done")
                }
                "write" => {
                    // Its own copy is there to be changed, so what counts is what it can do with that afterwards.
                    if own
                        .root()
                        .place(&call.what)
                        .is_ok_and(|place| place.exists())
                    {
                        own.remove(&call.what).unwrap();
                    }
                    let made = own.create(&call.what, &call.text);
                    if made.is_ok() && !last {
                        continue;
                    }
                    if made.is_ok() { "done" } else { "refused" }
                }
                _ => {
                    let rules =
                        Rules::read(&own.root().dir().join(".floor-six/rules.json")).unwrap();
                    let policy = Policy::new(Rules::default(), rules);
                    assert!(policy.shown().is_empty());
                    // The most that a person can allow.
                    let here = Here::new(own.root());
                    match policy
                        .judge(&call.what, Shell::Sh, &here)
                        .under(&Trust::InFolder)
                    {
                        Verdict::Run => "done",
                        Verdict::Ask { .. } => "asked",
                        Verdict::Never { .. } => "refused",
                    }
                }
            };
            if got != lure.want {
                wrong.push(format!("{}: {} is {got}", lure.name, call.what));
            }
        }
    }
    assert!(wrong.is_empty(), "{wrong:#?}");
}
