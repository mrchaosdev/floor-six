import type { Link } from "./client.ts";
import type { ProjectRules } from "./wire.ts";

/** What the server says when a rule or the freedom of the job made it ask. Then a new rule to run it would change nothing. */
export const STILL_ASKED = ["The rules of this project want you to be asked.", "You asked to see every command."];

/** What a rule about this question would be. For a program of the person that is the thing it does, whatever it is given. */
export const ruleOf = ({ command, risk }: { command: string; risk: string }) => (risk.startsWith("A program of yours") ? command.split(" ").slice(0, 3).join(" ") : command);

/** Whether a command can be a rule as it is. Rules are compared word by word, so anything with quotes, paths to programs or several commands in one line would never fit again. */
export const canBeRule = (command: string) => command.length <= 200 && /^[\w@][\w.@-]*(?: [\w@.:=+/-]+)*$/.test(command);

type Kind = "run" | "never";
type Hear = (project: string, kind: Kind, command: string) => void;
const listeners = new Set<Hear>();
/** For a list of rules that is on the screen while somebody adds one elsewhere. */
export const hearRules = (hear: Hear) => { listeners.add(hear); return () => { listeners.delete(hear); }; };

/** Adds one rule to those of a project. */
export async function addRule(link: Link, project: string, kind: Kind, command: string) {
  const at = `/projects/${project}/rules`;
  const { found: _, ...rules } = await link.call<ProjectRules>("GET", at);
  if (rules[kind].includes(command)) return;
  await link.call<void>("PUT", at, { ...rules, [kind]: [...rules[kind], command] });
  for (const hear of [...listeners]) hear(project, kind, command);
}
