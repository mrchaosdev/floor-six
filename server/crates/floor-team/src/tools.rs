//! The tools as the models see them, and what they do.

use crate::{
    failures::{Reader, Tests},
    live::{Going, Live},
    plan,
};
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, EventBody, Run, RunState, Trust},
};
use floor_model::Tool;
use floor_repo::root::Root;
use floor_tools::{
    browser::{self, Act, Wanted},
    edit::Own,
    mcp::{MOST_TOOLS, Outside, Skill},
    policy::{Here, Shell, Verdict},
    read,
    redact::has_sign,
    run::{self, End, Order},
    shells,
};
use serde_json::{Value, json};
use std::time::Duration;

/// A command that takes longer than this is not one that an agent waits for.
const PATIENCE: Duration = Duration::from_secs(600);

fn text(about: &str) -> Value {
    json!({"type": "string", "description": about})
}

fn number(about: &str) -> Value {
    json!({"type": "integer", "minimum": 1, "description": about})
}

fn tool(name: &'static str, about: &'static str, needed: &[&str], fields: Value) -> Tool {
    Tool {
        name: name.into(),
        about: about.into(),
        input: json!({"type": "object", "required": needed, "properties": fields}),
    }
}

pub fn looking() -> Vec<Tool> {
    vec![
        tool(
            "list",
            "The files and folders in one folder.",
            &["path"],
            json!({
                "path": text("From the top of the project. Empty for the top itself."),
                "from": number("Where to go on in a long list."),
            }),
        ),
        tool(
            "read",
            "Lines of a file, each with its number and a tab in front, which are not part of the file.",
            &["path"],
            json!({
                "path": text("From the top of the project."),
                "from": number("The first line."),
                "lines": number("How many lines, at most 400."),
            }),
        ),
        tool(
            "search",
            "Finds words in all files of the project.",
            &["words"],
            json!({
                "words": text("What to look for."),
                "regex": {"type": "boolean", "description": "The words are a regular expression."},
                "from": number("Where to go on in a long list."),
            }),
        ),
    ]
}

pub fn running() -> Tool {
    tool(
        "run",
        "Runs a command in the top folder of the project and gives what it prints. Some commands wait for the person first.",
        &["command", "why"],
        json!({
            "command": text("One line for sh."),
            "why": text("One sentence for the person: what it is good for."),
        }),
    )
}

pub fn seeing() -> Tool {
    tool(
        "look",
        "Opens a page of the project in an empty browser and gives its words and what went wrong in it. The person gets a picture. It sees finished files only, so build the page first when it has to be built. It reaches no other address. Look at every page that you made, changed or check.",
        &["folder", "page"],
        json!({
            "folder": text("The folder with the finished page, such as dist. Empty for the top of the project."),
            "page": text("The address in it, such as / or /about.html"),
            "phone": {"type": "boolean", "description": "In a window as narrow as a phone."},
            "do": {"type": "array", "description": "What to do on the page first, in order.", "items": {
                "type": "object",
                "properties": {
                    "click": text("The words on a button or link, or a CSS selector."),
                    "type": text("What to write into a field."),
                    "into": text("The name of that field, or a CSS selector."),
                },
            }},
        }),
    )
}

/// What a program of the person can do. It describes itself, so that is no more than a claim.
pub fn outside(all: &[Outside]) -> Vec<Tool> {
    let all = all.iter().flat_map(|one| {
        one.skills.iter().map(|skill| Tool {
            name: skill.name.clone().into(),
            about: format!(
                "Belongs to `{}`, a program of the person from outside of the project. The person is asked first. It says about itself: {}",
                one.name, skill.about
            )
            .into(),
            input: skill.input.clone(),
        })
    });
    all.take(MOST_TOOLS).collect()
}

/// Uses a program of the person, when the rules or the person say yes. How freely the team may work does not count
/// here: nobody knows what such a program does.
pub fn reach(
    live: &Live,
    agent: &str,
    root: &Root,
    (one, skill): (&Outside, &Skill),
    input: &Value,
) -> Going<String> {
    let with = input.to_string();
    if has_sign(&with) {
        return Ok("This did not run. There is a key in it that you do not get to see.".into());
    }
    let name = format!("tool {} {}", one.name, skill.own);
    let here = Here::new(root);
    let asked = match live.policy.judge(&name, Shell::Sh, &here) {
        Verdict::Never { why } => {
            return Ok(format!("This did not run, and never will. {why}"));
        }
        Verdict::Run => live.trust() == Trust::AskAll,
        Verdict::Ask { .. } => true,
    };
    if asked {
        let risk = "A program of yours that runs outside of the sandbox, with your rights. What it does with this is up to it.";
        let whole = format!("{name} {with}");
        if !live.may(agent, &whole, &place_of(root), "", risk)? {
            return Ok("The person said no. Do without it.".into());
        }
        live.breathe(agent)?;
    }
    let said = one.call(skill, input, &|| live.is_stopped(agent));
    live.breathe(agent)?;
    Ok(said?)
}

pub fn writing() -> Vec<Tool> {
    vec![
        tool(
            "edit",
            "Replaces one passage of a file. The old passage has to be in the file exactly once, letter by letter.",
            &["path", "old", "new"],
            json!({
                "path": text("From the top of the project."),
                "old": text("The passage as it is now, without line numbers, with enough around it to be the only one."),
                "new": text("What stands there afterwards."),
            }),
        ),
        tool(
            "write",
            "Makes a new file.",
            &["path", "text"],
            json!({
                "path": text("From the top of the project."),
                "text": text("All of it."),
            }),
        ),
        tool(
            "remove",
            "Takes away one file.",
            &["path"],
            json!({"path": text("From the top of the project.")}),
        ),
        tool(
            "answer_note",
            "Answers a note of the person, after you did something about it or decided not to.",
            &["id", "changed", "text"],
            json!({
                "id": text("The id of the note."),
                "changed": {"type": "boolean"},
                "text": text("What is different now, or why nothing is."),
            }),
        ),
    ]
}

pub fn planning() -> Tool {
    Tool {
        name: "plan".into(),
        about: "Hands in the plan. That ends your work.".into(),
        input: plan::schema(),
    }
}

pub fn judging() -> Tool {
    tool(
        "verdict",
        "Hands in your judgement. That ends your work.",
        &["passed", "notes"],
        json!({
            "passed": {"type": "boolean"},
            "notes": {"type": "array", "description": "What has to change. Empty when it passed.", "items": {
                "type": "object",
                "required": ["text"],
                "properties": {
                    "path": text("The file, from the top of the project."),
                    "line": number("In the new file."),
                    "text": text("What is wrong, with an example."),
                },
            }},
        }),
    )
}

/// How a step is called on the page.
pub fn shown(tool: &str, input: &Value) -> (&'static str, String) {
    let word = |name: &str| input[name].as_str().unwrap_or_default().to_owned();
    match tool {
        "list" => {
            let path = word("path");
            ("read", if path.is_empty() { ".".into() } else { path })
        }
        "read" => ("read", word("path")),
        "search" => ("search", word("words")),
        "edit" | "write" | "remove" => ("edit", word("path")),
        "run" => ("run", word("command")),
        "look" => ("look", page_of(input)),
        _ if tool.contains("__") => ("outside", tool.replacen("__", " ", 1)),
        _ => ("say", tool.replace('_', " ")),
    }
}

/// A page as the person reads it: `dist/about`.
pub fn page_of(input: &Value) -> String {
    let word = |name: &str| input[name].as_str().unwrap_or_default().trim_matches('/');
    let both = [word("folder"), word("page")];
    let both: Vec<_> = both.into_iter().filter(|one| !one.is_empty()).collect();
    if both.is_empty() {
        return "index.html".into();
    }
    both.join("/")
}

fn acts(input: &Value) -> Result<Vec<Act>> {
    let all = input["do"]
        .as_array()
        .map(Vec::as_slice)
        .unwrap_or_default();
    all.iter()
        .map(|one| match one["click"].as_str() {
            Some(what) => Ok(Act::Click(what.into())),
            None => Ok(Act::Type {
                text: word(one, "type")?.into(),
                into: word(one, "into")?.into(),
            }),
        })
        .collect()
}

/// An agent looks at a page in its own copy. The picture is for the person.
pub fn see(live: &Live, agent: &str, root: &Root, input: &Value) -> Result<String> {
    let Some(there) = browser::there() else {
        return Err(ApiError::new(
            ErrorCode::NotFound,
            "There is no Chrome, Chromium or Edge on this computer.",
        ));
    };
    let wanted = Wanted {
        folder: word(input, "folder")?,
        page: word(input, "page")?,
        acts: &acts(input)?,
        phone: input["phone"].as_bool().unwrap_or(false),
    };
    let home = live.data.join("browser");
    let seen = browser::look(there, &home, root, &wanted, &|| live.is_stopped(agent))?;
    live.shot(agent, &seen, page_of(input))?;
    Ok(seen.text)
}

pub fn word<'a>(input: &'a Value, name: &str) -> Result<&'a str> {
    input[name].as_str().ok_or_else(|| {
        ApiError::new(
            ErrorCode::BadRequest,
            format!("{name} is missing, or is not text."),
        )
    })
}

fn count(input: &Value, name: &str, usual: usize) -> usize {
    input[name].as_u64().map_or(usual, |n| n as usize)
}

/// `shown` are files that the person allowed although they may hold keys.
pub fn look(root: &Root, tool: &str, input: &Value, shown: &[String]) -> Result<String> {
    let from = count(input, "from", 1);
    match tool {
        "list" => read::list(root, input["path"].as_str().unwrap_or_default(), from),
        "read" => {
            let lines = count(input, "lines", 400);
            read::read(root, word(input, "path")?, from, lines, shown)
        }
        _ => {
            let regex = input["regex"].as_bool().unwrap_or(false);
            read::search(root, word(input, "words")?, regex, from)
        }
    }
}

pub fn write(own: &Own, tool: &str, input: &Value) -> Result<String> {
    let path = word(input, "path")?;
    let texts = ["path", "old", "new", "text"].map(|name| input[name].as_str().unwrap_or_default());
    if texts.iter().any(|text| has_sign(text)) {
        return Err(ApiError::new(
            ErrorCode::NotAllowed,
            "There is a key in that passage that you do not get to see. Change only what is around it.",
        ));
    }
    match tool {
        "edit" => own
            .replace(path, word(input, "old")?, word(input, "new")?)
            .map(|path| format!("{path} is changed.")),
        "write" => own
            .create(path, word(input, "text")?)
            .map(|path| format!("{path} is there now.")),
        _ => own.remove(path).map(|path| format!("{path} is gone.")),
    }
}

pub fn place_of(root: &Root) -> String {
    root.dir().to_string_lossy().replace('\\', "/")
}

pub struct Tried {
    pub text: String,
    pub ended: Tests,
}

/// A command that an agent asked for: judged first, then asked about when it has to be, then run.
pub fn attempt(live: &Live, agent: &str, root: &Root, command: &str, why: &str) -> Going<Tried> {
    let refused = |text: String| Tried {
        text,
        ended: Tests::default(),
    };
    let command = command.trim();
    if command.is_empty() {
        return Ok(refused("There is no command.".into()));
    }
    if has_sign(command) {
        return Ok(refused(
            "This did not run. There is a key in it that you do not get to see.".into(),
        ));
    }
    let here = Here::new(root).with_aliases(live.aliases.clone());
    let (_, shell) = shells::for_agents();
    let (verdict, network) = live.policy.judge_with_network(command, shell, &here);
    // From here on it only runs with a yes, of the person or of a rule of theirs.
    match verdict.under(&live.trust()) {
        Verdict::Never { why } => {
            return Ok(refused(format!("This did not run, and never will. {why}")));
        }
        Verdict::Ask { risk, .. } => {
            if !live.may(agent, command, &place_of(root), why, &risk)? {
                return Ok(refused("The person said no. Do without it.".into()));
            }
        }
        Verdict::Run => {}
    }
    // The answer may have taken hours.
    live.breathe(agent)?;
    // The tests of the project run closed, whatever stands in them.
    let network = network && live.test.as_deref() != Some(command);
    carry_out(live, agent, root, command, network)
}

/// Runs a command that may run, and shows it to the person.
fn carry_out(live: &Live, agent: &str, root: &Root, command: &str, network: bool) -> Going<Tried> {
    let mut shown = Run {
        id: live.next_run(),
        command: command.into(),
        cwd: place_of(root),
        state: RunState::Running,
        code: None,
        test: live.test.as_deref() == Some(command),
    };
    live.run(agent, shown.clone());
    let order = Order {
        // Without one on this computer it runs as the person does. The page says so.
        sandbox: live.sandbox.get().ok(),
        line: command,
        network,
        folder: root.dir(),
        patience: PATIENCE,
    };
    let mut reader = Reader::default();
    let ran = run::run(&order, &|| live.is_stopped(agent), &mut |text| {
        reader.add(text);
        live.tell(
            Some(agent),
            EventBody::Output {
                run: shown.id.clone(),
                text: text.into(),
            },
        );
    });
    shown.state = match &ran {
        Ok(ran) if ran.end == End::Stopped => RunState::Stopped,
        Ok(ran) if ran.code == Some(0) => RunState::Passed,
        _ => RunState::Failed,
    };
    shown.code = ran.as_ref().ok().and_then(|ran| ran.code);
    live.run(agent, shown);
    let ran = ran?;
    let end = match (ran.end, ran.code) {
        (End::Stopped, _) => return Err(crate::live::Halt::Stopped),
        (End::TooLong, _) => "It took more than ten minutes and was stopped.".to_owned(),
        (End::Ended, Some(0)) => "It ended well, with code 0.".to_owned(),
        (End::Ended, Some(code)) => format!("It failed, with code {code}."),
        (End::Ended, None) => "It was ended by the computer.".to_owned(),
    };
    let hint = if !network && ran.code != Some(0) && run::wanted_network(&ran.text) {
        "\nThe network is closed for this command. Ask for the command that needs it by itself, with a reason."
    } else {
        ""
    };
    Ok(Tried {
        ended: Tests {
            good: Some(ran.end == End::Ended && ran.code == Some(0)),
            red: reader.end(),
        },
        text: format!("{end}\n{}{hint}", ran.text),
    })
}
