import { person, type Role } from "../../team/staff";
import type { Look } from "../looks";
import { BASE } from "./base";

export const OFFICE: Look = {
  ...BASE,
  name: "Office",
  grumbles: ["On it"],
  strike: ["Well...", "Break!"],
  thanks: ["Thanks", "Thanks"],
  lang: "en",
  hello: "Morning. What do you need done? I make a task board, you say yes, and the team gets going.",
  said: { ok: "OK to start?", good: "Good", notYet: "Not yet", fixed: "Fixed", here: "Here you go", waiting: (who) => `Waiting for ${who}`, doing: (doing) => doing, checking: "Comparing with the source", merging: "Putting it together", changing: "Changing it", waits: (files) => `waits for ${files.join(" and ")}`, takes: (file) => `takes ${file}, nobody else is in`, up: (tier) => `moves up to ${tier}`, fresh: "starts with a clean slate", result: "the result" },
  people: Object.fromEntries((["lead", "gather", "analyse", "make1", "make2", "review"] as Role[]).map((id) => [id, person(id)])) as unknown as Look["people"],
  ui: {
    links: [["work", "Work"], ["learn", "Learn"], ["plan", "Plan your own"], ["team", "The team"], ["connect", "Your API"], ["help", "Questions"]],
    title: "One chat, six agents", intro: "Tell {lead} what you need, then watch how agents split a job, share the work and check each other.",
    chat: "chat with", scripted: "scripted demo", live: "live AI", script: "script", connect: "connect your API", room: "An office from above. Six small people walk between their desks, a meeting table and the coffee. A dotted line shows each message.",
    placeholder: "What do you need?", busyPlaceholder: "Try: make the poster blue", run: "Yes, run it", download: "Download the result", try: "Jobs to try", all: "all", idle: "$ waiting for a job", hurry: "Walk faster", treat: "",
    board: "Task board", papers: "Files", head: ["", "Task", "Who", "Model", "Waits for", "Done when"], check: "Check each part", checkGoal: "Every number, date and name matches", merge: "Put it together", mergeGoal: "One result, nothing left out", last: "Check the result", lastGoal: "Fresh eyes, against the approved parts", assumed: "Assumed", every: "each part",
    empty: "The task board shows up here. Nobody starts before you have seen it.", status: { todo: "", waiting: "waiting", doing: "working", checking: "in check", fixing: "sent back", done: "done" }, reading: "Reading first", notStarted: "Not started", waitsFor: "Waits for", unchecked: "Nobody checked this:", review: "Check these yourself", result: "result", open: "Open", close: "Close",
    sheetTitle: "Who did what, and when", sheetIntro: "This fills in while they work. Striped time is an agent waiting for another one.", kinds: { plan: "Planning", work: "Working", check: "Checking", fix: "Fixing", wait: "Waiting" }, together: ["At work at once, at most", "Spent waiting for each other", "Sent back to fix"],
    liveNote: "Live: real models do the work. The walking takes office time.", scriptNote: "Scripted demo: no AI model is connected. One second here stands for a few minutes of work.",
    staffTitle: "Five roles, and what each may not do", rename: "Rename", staffIntro: "Click a name to change it. Pick a model for each role. Nobody gets a bigger one than the lead. Send someone home and another one covers, except for the checker.", model: "Model", price: (read, write) => `$${read} in, $${write} out per million tokens`, off: "Give the day off", back: "Ask them back", neverOff: "Never off", before: "When the task board is ready", askMe: "Show me first", justRun: "Just run it",
    apiTitle: "Bring your own API", apiIntro: "With your key the team stops acting and does the work. Add your own data and they read that too.", keyHint: "Kept in this tab only and sent to your own server. It is gone when you reload.", connectIt: "Connect", connected: "Connected. The next job is real and uses your credits.", forget: "Disconnect", noServer: "There is no server behind this page. Get the project, run npm run dev, and connect your key there.",
    dataTitle: "Your data", dataIntro: "An address that answers with JSON or text. The lead decides who reads it. Put {q} where a search word goes.", name: "Name", url: "Address", about: "What is in it", aboutHint: "Orders of the last 30 days", header: "Header, if it needs one", secret: "Its value", add: "Test and add", testing: "Asking it", answers: "It answers:", remove: "Remove", notLocal: "On a public site, add your data in server.ts. The form only works on your own computer.",
    askedTitle: "Asked at the front desk", asked: [
      ["Can I see what an agent is doing?", "Yes, all of it. Ask the lead how it is going, or press Show details, open Log and pick a name to read every command they ran."],
      ["What happens when one gets it wrong?", "{review} sends it back, twice at most. The second time the task gets a bigger model. After that it lands on your list instead of being passed off as good."],
      ["Can I change my mind halfway?", "Yes. Say what should be different. The one who made it changes it, and the others carry on."],
      ["Do they ever act on their own?", "They read, write and draft. They cannot send, delete, post or buy anything."],
      ["Why six and not sixty?", "Jobs get slower when more people need to talk to each other. Small jobs get one agent, not six."],
    ],
    foot: "{lead} is listening", made: "A made-up company. The people were drawn by",
  },
  jobs: ["Open my bakery on Saturday", "Find out why sign-ups fell", "Move the team to a new office"],
};
