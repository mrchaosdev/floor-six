import type { Lesson } from "../lesson";

export const lesson: Lesson = {
  guide: "What is happening", idle: "Give {lead} a job. Each step is explained here as it happens.",
  pause: "Pause", go: "Carry on",
  flow: "Flow", splits: "Splits the job", checks: "Checks each part", nobody: "Nobody checks", result: "The result", gets: "Gets", blind: "Does not see", gives: "Hands over", why: "Why",
  request: "Your request", slip: "A slip", goal: "Done when", yourChat: "Your chat with {lead}", others: "Other parts:", copy: "Copy this plan as a prompt", copied: "Copied. Paste it into any AI chat.", copyFailed: "The browser did not allow copying.", follow: "Follow the work", tap: "Pick anyone to see what they know.",
  lead: { gets: ["Your request", "The finished files, at the end"], blind: ["How each part was made"], gives: ["One slip for each part", "One result"], why: "One agent keeps the whole job in view, so the others only need their own part." },
  review: { gets: ["The goal", "The finished file", "What it was made from"], blind: ["Who made it, and how"], gives: ["A yes, or the worst mistake"], why: "Whoever made something tends to believe it. A separate checker has nothing to defend." },
  final: { gets: ["All finished files", "Problems nobody could fix"], blind: ["How each part was made"], gives: ["One result, and a list for you"], why: "The checker reads the whole once more, because parts can be right and still not fit together." },
  side: "It needs nobody else’s file, so it can start right away.", waits: (files) => `It is built on ${files}. Starting sooner would mean guessing.`,
  bold: "Run it again without {review}", unchecked: "Nobody checked this run. Open the files and look for the mistake that got through.", again: "Bring {review} back and run it again",
  own: {
    title: "Now you are the lead", intro: "This plan has a few mistakes in it. Fix them, or write your own, then send it to the floor and see how it goes.", ask: "What do you want to have at the end?", name: "Name of this part", goal: "Done when", goalHint: "Has 20 names, each with an address", who: "Who does it", type: "Makes a", waits: "Waits for", add: "Add a part", full: "Five parts is plenty. More parts means more to put together.", remove: "Remove part", open: "Change part", coach: "Before you run it", fine: "Clear parts, goals someone can check, and no needless waiting. Run it.", one: "One agent", team: "This team", steps: (n) => `${n} steps`,
    run: "Run it on the floor", copy: "Copy as a prompt", skill: "Download for Claude Code", skillWhy: "Each part becomes an agent, the whole plan a skill", skillSaved: (name) => `Downloaded. Unpack it into your working folder, open Claude Code there and type /${name}`, reset: "Start over with the example", live: "Live AI is on. Paid makers use your credits; a model on your own computer is free.", script: "The floor plays every step. The content is a stand-in until you connect your API.",
    kinds: { gather: "Gathers", analyse: "Analyses", make: "Makes" }, types: { text: "Text", table: "Table", poster: "Poster", page: "Page" },
    share: {
      share: "Share this plan", copied: "Link copied", paste: "Paste it to a friend. The plan is inside the link, so nothing is uploaded.", byHand: "The browser did not allow copying. Take the link from here:", peek: "See what they will see", peekTitle: "What your friend will see",
      title: "Someone sent you a plan", broken: "This link is not complete. Ask for it to be sent again.", close: "Close", watch: "Watch it run", edit: "Change it", back: "Back to my own plan",
      first: "First", then: "Then", together: (n) => `${n} parts at the same time`, noGoal: "No goal given", finish: "{review} checks every part, and {lead} puts it all together.", unchecked: "{lead} puts it all together. Nobody checks it.",
    },
    sample: { ask: "A birthday party for 20 people", parts: [
      { id: "own-1", title: "Guest list", goal: "20 names, each with what they cannot eat", kind: "gather", type: "table", needs: [] },
      { id: "own-2", title: "Invitation", goal: "Looks nice", kind: "make", type: "poster", needs: ["own-1"] },
      { id: "own-3", title: "Menu", goal: "", kind: "analyse", type: "table", needs: ["own-2"] },
    ] },
  },
  makers: {
    title: "Mix the makers", intro: "Claude, GPT, Gemini, DeepSeek, GLM and models of your own can work on one team. A checker from another maker may catch what the first one overlooks.", all: (name) => `All ${name}`, mix: "Mix Claude, GPT and Gemini",
    noKey: "no key yet", key: (name) => `${name} API key`, on: "Connected", off: "Not connected", server: "with the key on the server",
    reads: "Each agent sends your request, its papers and its data to whoever runs its model: the company that makes it, or the address you typed for Other. A model on your own computer keeps them there. Jobs may use every maker that is connected.",
    pick: "Press a maker to connect it.", address: "Address", model: "Model name", optionalKey: "Key, if it needs one", ollama: "Any API that talks like OpenAI. Ollama: http://localhost:11434/v1", fillOllama: "Fill in Ollama", onlyLocal: "An address of your own only works when Floor Six runs on your computer.",
    installed: "Models there. Press one:", connectedHere: "Connected. The next job is real and runs on your own computer, with no credits used.", connectedOwn: "Connected. The next job is real and goes to the address for Other.",
  },
  stuck: { label: "stuck", title: "Waiting for a model", trying: "Trying again", next: (time) => `Tries again in ${time}`, yours: "This will not fix itself", retry: "Try now", stop: "Stop the job", pick: "Finished parts are kept. You can also add a key, or pick another model." },
  cost: {
    byMaker: "By maker", sizes: ["Small", "Medium", "Large"],
    tab: "Cost", head: ["Who", "Model", "Cost", "", "Calls", "Tokens read", "Tokens written"], all: "This job", steps: { plan: "Splitting", make: "First versions", check: "Checking", fix: "Fixing", merge: "Putting together", talk: "Your messages" },
    where: "Where the money goes", what: "The same tokens on one model", whatNote: "Another model would write a different number of tokens, so this only shows the difference in price.",
    empty: "Nothing used yet. A plan you wrote yourself costs nothing until the parts start.",
    real: "Counted by each maker, at their list prices. Tokens written include thinking. Your invoice has the final say. DeepSeek is counted at its peak price, so outside those hours it costs less.", demo: "An estimate. This is the scripted demo, so nothing is charged. It goes by the length of the texts and leaves out thinking, so a real run costs more.",
    more: "≥ means a call is still running, was cut off, or used a model without a known price.", noPrice: "no price known", session: "Spent since this page opened",
  },
  enough: {
    title: "Is one agent enough?", intro: "Often it is. Pick a job, or change the parts, and see who finishes first.", find: "Try to find a job the team finishes first, and one where a single agent does.",
    jobs: [["Rename a button", [false]], ["Plan a launch", [false, true, false, false]], ["Write a story, chapter by chapter", [false, true, true, true]], ["Read six contracts", [false, false, false, false, false, false]]],
    try: "Jobs to compare", parts: "Parts", workers: "Agents on the parts", fewer: "Fewer", more: "More", part: "Part", needs: (n) => `needs part ${n}`, free: "starts any time",
    lanes: ["Lead", "Agent", "Checker"], one: "One agent, unchecked", team: "The team, checked", steps: (n) => `${n} steps`, asks: (n) => `One agent can do it in a single request to the model. This floor makes at least ${n}: the split, every part, every check, putting it together and the last check. That costs more.`,
    single: "Use one agent. There is nothing to split, so the team only adds meetings.", chain: "Use one agent. Each part waits for the one before, so nobody can work side by side.", faster: (saved) => `Use a team. It is ${saved} steps faster, and every part gets checked.`, slower: "Use one agent for speed. The team spends more on splitting and checking than it saves.", idle: (n) => (n === 1 ? "One agent never gets a part. Leave them out." : `${n} agents never get a part. Leave them out.`),
    note: "A simple model: a part takes 4 steps, and splitting, each check and putting together take 1 each. Real jobs vary.",
  },
};
