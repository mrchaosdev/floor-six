import type { Words } from "../words";

const list = (names: string[], and: string) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} ${and} ${names.at(-1)}` : names[0]);
const low = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** Everything the lead says. */
export const words: Words = {
  start: "On it. Making the task board.",
  off: (who: string, to: string | null) => (to ? `${who} is off, so ${to} takes that part.` : `${who} is off and nobody is left, so I do that part myself.`),
  unchecked: `{review} is off, so nobody checks it today.`,
  back: (file: string, note: string, who: string | null) => `{review} sent back ${file}: ${low(note).replace(/\.$/, "")}. ${who ? `${who} is` : "I am"} fixing it.`,
  board: (n: number) => (n > 1 ? "Nobody starts until you say yes. To change a model, open “Task board”." : "This is small enough for one of us. Shall we start?"),
  go: "Go. I will bring you the result.",
  merging: "Everything is in. I am putting it together.",
  ready: (left: number) => `Here it is, all in one piece.${left ? ` ${left === 1 ? "One thing needs" : `${left} things need`} your eye, listed in the result.` : ""}`,
  models: (tier: string) => `Everyone works with ${tier} now, as far as my own model allows.`,
  raised: (who: string, tier: string) => `Sent back twice, so ${who} gets ${tier} for this one.`,
  stuck: (file: string) => `${file} came back three times. I leave it as it is and put it on your list.`,
  passed: (who: string | null, file: string) => (who ? `I told ${who}. The others carry on.` : `I will change ${file} myself.`),
  strike: "They sat down. A treat might help.",
  treated: "Everybody is back to work.",
  nothing: "Nothing is waiting for a yes.",
  keep: "Fine. Tell me what should be different, or change it on the board.",
  fine: "Fine.",
  stopped: "Stopped. Everyone is back at their desk.",
  hello: "Give me a job in one line. While we work you can ask how it is going, change something, or give someone the day off.",
  me: "Me? I have never had a day off.",
  already: (who: string, off: boolean) => `${who} is already ${off ? "off" : "in"}.`,
  goes: (who: string, again: boolean) => `${who} has the day off.${again ? " I make a new board without them." : ""}`,
  comes: (who: string, again: boolean) => `${who} is back.${again ? " I make a new board." : ""}`,
  renamed: (old, name) => `${old} goes by ${name} from now on.`,
  noKey: (maker) => `There is no key for ${maker} yet. Add it under “Your API”.`,
  taken: (name) => `We already have a ${name}. Pick another name.`,
  splitting: "One second, I am still splitting it up.",
  later: "Noted, and it goes into the prompt under “Take it home”. If you meant a new job, press “Cancel job” first and give it again.",
  onward: (done, all) => (done ? `${done} of ${all} parts were done before the page closed. We carry on with the rest.` : "We pick it up where we left it."),
  anew: (ask: string) => `Changed. Every part starts again from: ${ask}`,
  cannot: "Noted. The free version cannot write that itself, so I put it in the prompt under “Take it home” for another AI to do. Here I can change numbers, a colour or one word.",
  report: (done: number, all: number, busy: string[], waits: [string, string][]) =>
    `${done} of ${all} parts are done. ${busy.length ? `${list(busy, "and")} ${busy.length > 1 ? "are" : "is"} working.` : ""} ${waits.map(([who, on]) => `${who} is waiting for ${on}.`).join(" ")}`.trim(),
  failed: (reason: string) => `Something broke and I stopped the job: ${reason}`,
  again: (reason) => `${reason} Trying again.`, trying: "Trying again", waiting: "Waiting to try again", resumed: "going again",
  stepsIn: (from, to) => `${from} is out for now, so ${to} takes over.`,
  held: (who, reason, auto) => `${who ? `${who} is` : "I am"} stuck: ${reason} The rest carries on and nothing finished is lost. ${auto ? "I keep trying." : "I need you for this one."}`,
  retrying: "Trying again now.",
};
