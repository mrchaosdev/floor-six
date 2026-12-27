import type { Output } from "./outputs";
import type { Kind, Role, Tier } from "./staff";
import { generalJob } from "./library/general";
import { tongue } from "./library/facts";
import { kindOfAsk } from "./library/match";

export type Lang = "en" | "vi";
export type Task = {
  id: string; who: Exclude<Role, "lead" | "review">; title: string;
  /** What has to be true before it counts as done. The checker holds it against this. */
  goal: string;
  /** Picked by a live lead when the usual model is too small or too big for it. */
  tier?: Tier;
  /** Names of your own APIs to read before starting. */
  sources?: string[];
  /** Shown at the desk while they are on it. */
  doing: string; file: string; type: Output["type"];
  /** Ids of the tasks this one waits for. */
  needs: string[];
  /** What the lead told them, for a live crew. */
  brief?: string;
};
export type Job = { ask: string; lang: Lang; plan: string; tasks: Task[];
  /** What the lead decided without asking you. */
  assumed: string[];
  /** Money, contracts, law or health: the checker gets the biggest model. */
  careful?: boolean;
};
export type Final = Extract<Output, { type: "final" }>;
export const kindOf = (who: Task["who"]): Kind => (who === "make1" || who === "make2" ? "make" : who);

/** A part of a sample job, with its answer already written. */
export type Scripted = Task & {
  seconds: number; steps: string[]; output: Output;
  /** A mistake in the first version, as a piece of its JSON, and what the checker says about it. */
  slip?: { note: string; wrong: string; right: string };
};
export type ScriptedJob = Omit<Job, "lang" | "tasks"> & { tasks: Scripted[]; final: Final };

export const JOBS: ScriptedJob[] = [
  {
    ask: "Open my bakery on Saturday", plan: "Four parts. {analyse} waits for {gather}, {make1} and {make2} can start now.",
    assumed: ["Doors open at 8 in the morning", "The shop is at 22 Sample Street"],
    final: { type: "final", title: "Ready for Saturday", summary: "Doors open at 8. The rush is from 9 to 11, so have most of the bread out by then.\n\nThe poster and the order page say the same day and the same time.", review: ["The count in street.md is for one Saturday. Is that a normal week?", "Prices in order.html come from menu.json. Are they still right?"] },
    tasks: [
      { id: "street", who: "gather", title: "The street on a Saturday", goal: "Every hour has a number and a source", doing: "Counting footfall", file: "street.md", type: "table", needs: [], seconds: 6, steps: ['search "footfall Sample Street"', "read council-count.csv", "open rival-bakery/hours", "write street.md"],
        output: { type: "table", title: "People passing by", columns: ["Hour", "People"], rows: [["8", "40"], ["9", "130"], ["10", "160"], ["11", "120"], ["12", "70"]], note: "Source: council-count.csv, rows 8 to 12." } },
      { id: "poster", who: "make1", title: "Window poster", goal: "Right day, right time, right address", doing: "Moving the bun left", file: "poster.svg", type: "poster", needs: [], seconds: 9, steps: ["read brand/colours.txt", "draw bun --size huge", "move bun --left 40", "write poster.svg"],
        output: { type: "poster", headline: "Bread from eight", lines: ["Saturday, 8 o’clock", "22 Sample Street"], picture: "bun", background: "#f2b33d" }, slip: { note: "It says Sunday", wrong: "Sunday, 8", right: "Saturday, 8" } },
      { id: "page", who: "make2", title: "Page to order ahead", goal: "You can place an order on a phone", doing: "Testing the form", file: "order.html", type: "page", needs: [], seconds: 8, steps: ["read menu.json", "write order.html", "run 40 test orders", "fix button on phones"],
        output: { type: "page", title: "Order for Saturday", intro: "Pick up from 8. Orders close at 6 pm on Friday.", items: [{ name: "Rye loaf", price: 6 }, { name: "Seeded bun", price: 2 }, { name: "Cinnamon knot", price: 3 }], button: "Place order", color: "#8a3b1c" } },
      { id: "rush", who: "analyse", title: "When it gets busy", goal: "Matches street.md, names the busy hours", doing: "Finding the rush", file: "rush.svg", type: "chart", needs: ["street"], seconds: 6, steps: ["read street.md", "compare hours", "draw 1 line", "write rush.svg"],
        output: { type: "chart", title: "The rush is from 9 to 11", labels: ["8", "9", "10", "11", "12"], series: [{ name: "People", values: [40, 130, 160, 120, 70] }], note: "People an hour. Four in five come between 9 and 11." } },
    ],
  },
  {
    ask: "Find out why sign-ups fell", plan: "Numbers and complaints first. Then {make1} and {make2}.",
    assumed: ["“Fell” means the last seven days", "A sign-up counts once the account exists"],
    final: { type: "final", title: "Why sign-ups fell", summary: "The release on the 4th hid the sign-up button behind the phone keyboard. Phone sign-ups went from 204 to 118. Desktop stayed level.\n\nMove the button back and watch the phone line for two days.", review: ["Was anything else released on the 4th? It is not in the data."] },
    tasks: [
      { id: "numbers", who: "gather", title: "Numbers by day", goal: "Every day has both numbers", doing: "Asking the database", file: "daily.csv", type: "table", needs: [], seconds: 6, steps: ["query signups --by day", "query signups --by device", "write daily.csv"],
        output: { type: "table", title: "Sign-ups a day", columns: ["Day", "Phone", "Desktop"], rows: [["2nd", "210", "94"], ["3rd", "204", "97"], ["4th", "118", "95"], ["5th", "112", "92"]], note: "Down on the 4th, on phones only." }, slip: { note: "Desktop did not fall. Look again", wrong: "on the 4th, everywhere", right: "on the 4th, on phones only" } },
      { id: "complaints", who: "analyse", title: "What people wrote", goal: "The reasons add up to 212", doing: "Reading 212 messages", file: "quotes.md", type: "table", needs: [], seconds: 8, steps: ["read inbox/212 messages", "group by reason", 'count "button"', "write quotes.md"],
        output: { type: "table", title: "212 messages", columns: ["Reason", "Messages"], rows: [["Button behind the keyboard", "57"], ["Code never came", "18"], ["Asked for a phone number", "11"], ["Something else", "126"]], note: "“I can see half a button and it is the wrong half.”" } },
      { id: "chart", who: "make1", title: "One chart", goal: "Same numbers as daily.csv", doing: "Deleting gridlines", file: "chart.svg", type: "chart", needs: ["numbers"], seconds: 6, steps: ["read daily.csv", "draw 2 lines", "delete gridlines", "write chart.svg"],
        output: { type: "chart", title: "Phones fell on the 4th", labels: ["1st", "2nd", "3rd", "4th", "5th", "6th"], series: [{ name: "Phone", values: [206, 210, 204, 118, 112, 115] }, { name: "Desktop", values: [96, 94, 97, 95, 92, 96] }], note: "Sign-ups a day" } },
      { id: "report", who: "make2", title: "One-page report", goal: "The cause is in the first line", doing: "Putting the answer first", file: "report.md", type: "text", needs: ["numbers", "complaints"], seconds: 7, steps: ["read daily.csv", "read quotes.md", "write report.md", "move answer to line 1"],
        output: { type: "text", title: "Move the button back", body: "The release on the 4th put the sign-up button behind the phone keyboard. Phone sign-ups went from 204 to 118 the same day. Desktop did not change.\n\n57 of 212 messages describe the same thing.\n\nMove the button back, then watch the phone line for two days." } },
    ],
  },
  {
    ask: "Move the team to a new office", plan: "{gather} finds three places. {analyse} works out what to unplug first.",
    assumed: ["32 people, one desk each", "The move is over one weekend"],
    final: { type: "final", title: "The move to Dock 5", summary: "Dock 5 has exactly 32 desks for $3,800 a month. Old Bank is cheaper, but wants 11 months’ notice.\n\nThe server goes off last on Friday at 18:00. Everyone starts there on Monday at 8:00.", review: ["The email names Dock 5. Send it only after the lease is signed."] },
    tasks: [
      { id: "places", who: "gather", title: "Three places to rent", goal: "Price, desks and notice for each", doing: "Reading leases", file: "places.md", type: "table", needs: [], seconds: 7, steps: ['search "office, 32 desks"', "read lease-a.pdf", "read lease-c.pdf --page 14", "write places.md"],
        output: { type: "table", title: "Three places", columns: ["Place", "A month", "Desks"], rows: [["Mill Yard", "$4,100", "36"], ["Dock 5", "$3,800", "32"], ["Old Bank", "$3,200", "40"]], note: "Old Bank wants 11 months’ notice. It is on page 14." } },
      { id: "cables", who: "analyse", title: "What gets unplugged", goal: "The server goes off last", doing: "Labelling cables", file: "unplug.csv", type: "table", needs: [], seconds: 7, steps: ["list devices", "check what must stay on", "write unplug.csv"],
        output: { type: "table", title: "Order to switch off", columns: ["When", "What"], rows: [["Thu 17:00", "Printers"], ["Fri 12:00", "Screens"], ["Fri 17:00", "Wi-Fi"], ["Fri 18:00", "The server, last"]], note: "Everything is back on by Monday, 8:00." } },
      { id: "desks", who: "make1", title: "Desk plan", goal: "32 desks, two quiet rooms", doing: "Moving a desk to the window", file: "desks.svg", type: "floor", needs: ["places"], seconds: 7, steps: ["read places.md", "draw 2 quiet rooms", "place desks", "write desks.svg"],
        output: { type: "floor", title: "Dock 5", desks: 32, rooms: ["Quiet room", "Quiet room"] }, slip: { note: "31 desks. We are 32", wrong: '"desks":31', right: '"desks":32' } },
      { id: "email", who: "make2", title: "Email to everyone", goal: "Says when, where and what to bring", doing: "Finding a kinder word", file: "email.txt", type: "text", needs: ["places"], seconds: 6, steps: ["read places.md", "write email.txt", "find a kinder word"],
        output: { type: "text", title: "We are moving to Dock 5", body: "Pack your desk by Friday at noon. Screens and cables are taken care of.\n\nCarry your own laptop. Plants travel by car, not in the van.\n\nMonday, 8:00, Dock 5. There will be coffee before there is Wi-Fi." } },
    ],
  },
];

/** A sample, a worked example of an everyday job, or worksheets for whatever else was asked. The examples are only fetched when somebody needs one. */
export async function scriptedJob(ask: string, lang: Lang, samples: ScriptedJob[] = JOBS): Promise<Omit<Job, "tasks"> & { tasks: Scripted[]; final: Final }> {
  const sample = samples.find((job) => job.ask.toLowerCase() === ask.toLowerCase());
  if (sample) return { ...sample, lang: /[à-ỹđ]/i.test(sample.ask) ? "vi" : lang };
  const spoken = tongue(ask, lang);
  const kind = kindOfAsk(ask);
  if (kind) {
    try {
      const { fromLibrary } = await import("./library");
      return fromLibrary(kind, ask, spoken);
    } catch { /* The connection is gone. The worksheets are already here. */ }
  }
  return generalJob(ask, spoken);
}
