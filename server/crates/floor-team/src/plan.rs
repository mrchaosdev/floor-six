//! The plan: how it has to look, and what is put right in it, whoever wrote it.

use crate::live::CHECKER;
use floor_core::{
    problem::Result,
    wire::{ApiError, ErrorCode, Plan, PlanPart},
};
use floor_repo::root::clean;
use serde::Deserialize;
use serde_json::{Value, json};
use std::collections::HashSet;

const MOST: usize = 12;

/// What the lead hands in. Who does what is not its business.
#[derive(Debug, Deserialize)]
pub struct Draft {
    why: String,
    parts: Vec<DraftPart>,
    check: Option<DraftCheck>,
    #[serde(default)]
    pub answers: Vec<Answer>,
}

#[derive(Debug, Deserialize)]
struct DraftPart {
    id: String,
    title: String,
    brief: String,
    #[serde(default)]
    files: Vec<String>,
    #[serde(default)]
    after: Vec<String>,
    done: String,
}

#[derive(Debug, Deserialize)]
struct DraftCheck {
    title: String,
    brief: String,
    done: String,
}

/// To a note of the person about the plan before this one.
#[derive(Debug, Clone, Deserialize)]
pub struct Answer {
    pub note: String,
    pub changed: bool,
    pub text: String,
}

pub fn schema() -> Value {
    let text = |about: &str| json!({"type": "string", "description": about});
    let texts =
        |about: &str| json!({"type": "array", "items": {"type": "string"}, "description": about});
    json!({
        "type": "object",
        "required": ["why", "parts", "check"],
        "properties": {
            "why": text("One or two sentences for the person: why it is split this way, or why it is not."),
            "parts": {"type": "array", "items": {
                "type": "object",
                "required": ["id", "title", "brief", "files", "after", "done"],
                "properties": {
                    "id": text("Short, small letters, such as `tax`."),
                    "title": text("A few words."),
                    "brief": text("What to do, for somebody who knows nothing else."),
                    "files": texts("Files it will probably touch, from the top of the project."),
                    "after": texts("Ids of the parts that must be finished first."),
                    "done": text("How anyone can tell that it is done."),
                },
            }},
            "check": {
                "type": "object",
                "description": "The last part, in which somebody else checks everything.",
                "required": ["title", "brief", "done"],
                "properties": {"title": text("A few words."), "brief": text("What to look at."), "done": text("How anyone can tell that it is done.")},
            },
            "answers": {"type": "array", "description": "One for every note of the person, when there were any.", "items": {
                "type": "object",
                "required": ["note", "changed", "text"],
                "properties": {"note": text("The id of the note."), "changed": {"type": "boolean"}, "text": text("What is different now, or why nothing is.")},
            }},
        },
    })
}

fn wrong(why: impl Into<String>) -> ApiError {
    ApiError::new(ErrorCode::BadRequest, why)
}

/// Whether two parts would write in the same place. Large and small letters are the same file on many computers.
fn meet(a: &str, b: &str) -> bool {
    let (a, b) = (a.to_lowercase(), b.to_lowercase());
    a == b || a.starts_with(&format!("{b}/")) || b.starts_with(&format!("{a}/"))
}

/// Everything that has to be finished before `id`, near and far.
fn before(parts: &[PlanPart], id: &str) -> HashSet<String> {
    let mut found = HashSet::new();
    let mut open = vec![id.to_owned()];
    while let Some(id) = open.pop() {
        for part in parts.iter().filter(|part| part.id == id) {
            for after in &part.after {
                if found.insert(after.clone()) {
                    open.push(after.clone());
                }
            }
        }
    }
    found
}

/// The plan as it can be carried out, or what is wrong with it. Parts that meet in a file go one after the other, and
/// the check comes last.
pub fn arrange(mut plan: Plan, coders: &[String]) -> Result<Plan> {
    let is_check = |part: &PlanPart| part.agent == CHECKER;
    let work = plan.parts.iter().filter(|part| !is_check(part)).count();
    if work == 0 {
        return Err(wrong(
            "A plan needs at least one part that changes something.",
        ));
    }
    if plan.parts.len() > MOST || plan.parts.len() - work > 1 {
        return Err(wrong("That are too many parts."));
    }
    let mut ids = HashSet::new();
    for part in &mut plan.parts {
        let good = !part.id.is_empty()
            && part.id.len() <= 40
            && part
                .id
                .bytes()
                .all(|one| one.is_ascii_alphanumeric() || matches!(one, b'-' | b'_'));
        if !good || !ids.insert(part.id.clone()) {
            return Err(wrong(format!(
                "Every part needs a short id of its own, not {:?}.",
                part.id
            )));
        }
        if part.title.trim().is_empty() || part.brief.trim().is_empty() {
            return Err(wrong(format!(
                "The part {} does not say what to do.",
                part.id
            )));
        }
        if part.agent != CHECKER && !coders.contains(&part.agent) {
            return Err(wrong(format!("Nobody here is called {:?}.", part.agent)));
        }
        for file in &mut part.files {
            *file = clean(file)?;
        }
        part.files.retain(|file| !file.is_empty());
    }
    for part in &plan.parts {
        if let Some(unknown) = part.after.iter().find(|id| !ids.contains(*id)) {
            return Err(wrong(format!(
                "{} waits for {unknown}, which is not there.",
                part.id
            )));
        }
    }
    // The check waits for everybody, and nobody for the check.
    let check = plan
        .parts
        .iter()
        .position(is_check)
        .map(|at| plan.parts.remove(at));
    if let Some(check) = &check {
        for part in &mut plan.parts {
            part.after.retain(|id| *id != check.id);
        }
    }
    let circle = |parts: &[PlanPart]| {
        parts
            .iter()
            .find(|part| before(parts, &part.id).contains(&part.id))
            .map(|part| part.id.clone())
    };
    if let Some(id) = circle(&plan.parts) {
        return Err(wrong(format!("{id} waits for itself.")));
    }
    for later in 1..plan.parts.len() {
        for first in 0..later {
            let (a, b) = (plan.parts[first].clone(), plan.parts[later].clone());
            let same = a
                .files
                .iter()
                .any(|one| b.files.iter().any(|other| meet(one, other)));
            let ordered = before(&plan.parts, &b.id).contains(&a.id)
                || before(&plan.parts, &a.id).contains(&b.id);
            if same && !ordered {
                plan.parts[later].after.push(a.id);
            }
        }
    }
    if let Some(mut check) = check {
        check.after = plan.parts.iter().map(|part| part.id.clone()).collect();
        plan.parts.push(check);
    }
    Ok(plan)
}

/// Makes a plan out of what the lead handed in. The coders take turns.
pub fn read(input: &Value, version: u32, coders: &[String]) -> Result<(Plan, Vec<Answer>)> {
    let draft: Draft = serde_json::from_value(input.clone())
        .map_err(|error| wrong("The plan cannot be read.").with(error))?;
    let mut parts: Vec<PlanPart> = draft
        .parts
        .into_iter()
        .enumerate()
        .map(|(n, part)| PlanPart {
            id: part.id,
            title: part.title,
            brief: part.brief,
            agent: coders
                .get(n % coders.len().max(1))
                .cloned()
                .unwrap_or_default(),
            files: part.files,
            after: part.after,
            done: part.done,
            estimate: None,
        })
        .collect();
    if let Some(check) = draft.check {
        let mut id = "check".to_owned();
        while parts.iter().any(|part| part.id == id) {
            id.push('-');
        }
        parts.push(PlanPart {
            id,
            title: check.title,
            brief: check.brief,
            agent: CHECKER.into(),
            files: Vec::new(),
            after: Vec::new(),
            done: check.done,
            estimate: None,
        });
    }
    let plan = Plan {
        version,
        why: draft.why,
        parts,
    };
    let plan = arrange(plan, coders)?;
    Ok((plan, draft.answers))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn coders() -> Vec<String> {
        ["teo", "tun", "ti"].map(str::to_owned).into()
    }

    fn handed(parts: Value) -> Result<Plan> {
        let check = json!({"title": "Check", "brief": "Run the tests.", "done": "Green"});
        read(
            &json!({"why": "x", "parts": parts, "check": check}),
            1,
            &coders(),
        )
        .map(|(plan, _)| plan)
    }

    fn part(id: &str, files: &[&str], after: &[&str]) -> Value {
        json!({"id": id, "title": id, "brief": "Do it.", "files": files, "after": after, "done": "Green"})
    }

    #[test]
    fn parts_that_meet_go_one_after_the_other_and_the_check_comes_last() {
        let plan = handed(json!([
            part("a", &["src/receipt.js"], &[]),
            part("b", &["src/tax.js", "./SRC/receipt.js"], &[]),
            part("c", &["src"], &["b"]),
            part("d", &["docs/x.md"], &[]),
        ]))
        .unwrap();
        let after: Vec<_> = plan.parts.iter().map(|part| part.after.join(",")).collect();
        assert_eq!(after, ["", "a", "b", "", "a,b,c,d"]);
        let agents: Vec<_> = plan.parts.iter().map(|part| part.agent.as_str()).collect();
        assert_eq!(agents, ["teo", "tun", "ti", "teo", "bom"]);
        // The order that is asked for is kept, also when it is the other way around.
        let plan = handed(json!([part("a", &["x"], &["b"]), part("b", &["x"], &[])])).unwrap();
        assert_eq!(plan.parts[1].after, [""; 0]);
    }

    #[test]
    fn a_plan_that_cannot_work_is_refused() {
        for parts in [
            json!([]),
            json!([part("a", &[], &[]), part("a", &[], &[])]),
            json!([part("a", &[], &["b"])]),
            json!([part("a", &[], &["a"])]),
            json!([part("a", &[], &["b"]), part("b", &[], &["a"])]),
            json!([part("../a", &[], &[])]),
            json!([part("a", &["../../x"], &[])]),
            json!([{"id": "a"}]),
        ] {
            assert!(handed(parts.clone()).is_err(), "{parts}");
        }
        let mut plan = handed(json!([part("a", &[], &[])])).unwrap();
        plan.parts[0].agent = "eve".into();
        assert!(arrange(plan, &coders()).is_err());
    }
}
