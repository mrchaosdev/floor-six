/** For makers that promise JSON but not our shape: finds the answer and checks it. */
type Schema = { type?: string; anyOf?: Schema[]; enum?: unknown[]; properties?: Record<string, Schema>; required?: string[]; additionalProperties?: boolean; items?: Schema };

/** Only the parts of JSON Schema that server.ts writes. */
export function fits(value: unknown, { type, anyOf, enum: values, properties = {}, required = [], additionalProperties, items }: Schema): boolean {
  if (anyOf) return anyOf.some((schema) => fits(value, schema));
  if (values && !values.includes(value)) return false;
  if (type === "null") return value === null;
  if (type === "array") return Array.isArray(value) && (!items || value.every((item) => fits(item, items)));
  if (type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const found = value as Record<string, unknown>;
    return required.every((name) => Object.hasOwn(found, name)) && Object.entries(found).every(([name, item]) => (Object.hasOwn(properties, name) ? fits(item, properties[name]) : additionalProperties !== false));
  }
  return !type || typeof value === type || (type === "integer" && Number.isInteger(value));
}

/** The answer from its first brace on, without thinking or a code fence in front. Empty until there is a brace. */
export function visible(said: string): string {
  let answer = said.replace(/^\s*<think>[\s\S]*?(<\/think>|$)/, "");
  // Some templates open the tag themselves, so only the closing one arrives.
  if (!/^\s*(```\w*\s*)?\{/.test(answer)) answer = answer.replace(/^[\s\S]*<\/think>/, "");
  const from = answer.indexOf("{");
  return from < 0 ? "" : answer.slice(from);
}

/** The JSON in an answer, or null when there is none or it has the wrong shape. */
export function jsonOf(said: string, schema: Record<string, unknown>): string | null {
  const found = visible(said);
  const json = found.slice(0, found.lastIndexOf("}") + 1);
  try {
    return fits(JSON.parse(json), schema) ? json : null;
  } catch {
    return null;
  }
}
