//! For makers that promise JSON but not our shape: finds the answer and checks it. The same as `src/server/check.ts`.

use serde_json::Value;

/// Only the parts of JSON Schema that `steps.rs` writes.
pub(super) fn fits(value: &Value, schema: &Value) -> bool {
    if let Some(any) = schema["anyOf"].as_array() {
        return any.iter().any(|one| fits(value, one));
    }
    if schema["enum"]
        .as_array()
        .is_some_and(|values| !values.contains(value))
    {
        return false;
    }
    match schema["type"].as_str() {
        None => true,
        Some("null") => value.is_null(),
        Some("string") => value.is_string(),
        Some("boolean") => value.is_boolean(),
        Some("number") => value.is_number(),
        Some("array") => value.as_array().is_some_and(|items| {
            let wanted = &schema["items"];
            wanted.is_null() || items.iter().all(|item| fits(item, wanted))
        }),
        Some("object") => value.as_object().is_some_and(|found| {
            let required = schema["required"].as_array();
            required
                .into_iter()
                .flatten()
                .all(|name| name.as_str().is_some_and(|name| found.contains_key(name)))
                && found
                    .iter()
                    .all(|(name, item)| match schema["properties"].get(name) {
                        Some(wanted) => fits(item, wanted),
                        None => schema["additionalProperties"] != false,
                    })
        }),
        Some(_) => false,
    }
}

const OPEN: &str = "<think>";
const CLOSE: &str = "</think>";

/// Whether it begins with a brace, or with a code fence and then a brace.
fn begins(said: &str) -> bool {
    let said = said.trim_start();
    let inside = said.strip_prefix("```").map_or(said, |rest| {
        rest.trim_start_matches(|one: char| one.is_ascii_alphanumeric() || one == '_')
            .trim_start()
    });
    inside.starts_with('{')
}

/// The answer from its first brace on, without thinking or a code fence in front. Empty until there is a brace.
pub(super) fn visible(said: &str) -> &str {
    let mut answer = said;
    if let Some(thought) = said.trim_start().strip_prefix(OPEN) {
        answer = thought.split_once(CLOSE).map_or("", |(_, rest)| rest);
    }
    // Some templates open the tag themselves, so only the closing one arrives.
    if !begins(answer) {
        answer = answer.rsplit_once(CLOSE).map_or(answer, |(_, rest)| rest);
    }
    answer.find('{').map_or("", |from| &answer[from..])
}

/// The JSON in an answer, or nothing when there is none or it has the wrong shape.
pub(super) fn json_of(said: &str, schema: &Value) -> Option<Value> {
    let found = visible(said);
    let value = serde_json::from_str(&found[..=found.rfind('}')?]).ok()?;
    fits(&value, schema).then_some(value)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn the_shape_is_checked() {
        let schema = json!({"type": "object", "properties": {
            "a": {"type": "string"}, "b": {"anyOf": [{"type": "string"}, {"type": "null"}]},
            "c": {"type": "array", "items": {"type": "number"}}, "d": {"type": "string", "enum": ["x"]},
        }, "required": ["a"], "additionalProperties": false});
        assert!(fits(
            &json!({"a": "", "b": null, "c": [1], "d": "x"}),
            &schema
        ));
        for bad in [
            json!(null),
            json!([]),
            json!({}),
            json!({"a": 1}),
            json!({"a": "", "e": 1}),
            json!({"a": "", "c": ["1"]}),
            json!({"a": "", "d": "y"}),
            json!({"a": "", "b": 2}),
        ] {
            assert!(!fits(&bad, &schema), "{bad}");
        }
    }

    #[test]
    fn thinking_and_fences_are_cut_off() {
        let schema =
            json!({"type": "object", "properties": {"a": {"type": "string"}}, "required": ["a"]});
        let of = |said: &str| json_of(said, &schema).map(|found| found["a"].clone());
        assert_eq!(of("<think>{\"a\":0}"), None);
        assert_eq!(
            of("Here: ```json\n{\"a\":\"```\"}\n``` done"),
            Some(json!("```"))
        );
        assert_eq!(
            of("I could write {\"a\":1} here.</think>\n{\"a\":\"yes\"}"),
            Some(json!("yes"))
        );
        assert_eq!(of("{\"a\":\"</think>\"}"), Some(json!("</think>")));
        assert_eq!(
            of("<think>đang nghĩ</think>{\"a\":\"ừ\"}"),
            Some(json!("ừ"))
        );
        assert_eq!(of("   "), None);
    }
}
