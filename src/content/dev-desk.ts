import type { KeyId } from "@/dev/keys";
import type { PaneId } from "@/dev/panes";
import type { FixId } from "@/dev/fix";
import type { GuideStep } from "@/dev/guide";
import type { Stage, StageWord } from "@/dev/stage";
import type { ErrorCode, Paper, Trust } from "@/dev/wire";
import { CREW_EN, CREW_VI } from "./dev-crew";
import { TERMS } from "./dev-terms";

export type HintId = "git" | "diff" | "tests" | "trust";

/** The words of the parts that came after the first ones: git, search, papers, settings and the like. */
export const DESK_EN = {
  hints: { title: "What do these words mean?", terms: {
    git: [["Git", "Remembers every earlier version of your project, so you can always go back."], ["Commit", "One saved version, with a line about what changed."], TERMS.en.branch, ["Push", "Sends your commits to a site such as GitHub. The server refuses it to agents."]],
    diff: [TERMS.en.diff, TERMS.en.merge, ["Your files", "The result only goes into them when you accept it."]],
    tests: [["Command", "A line that starts a program on the computer."], TERMS.en.test],
    trust: [TERMS.en.worktree, ["Command", "A line that starts a program on the computer."], ["Push", "Sends work to a site such as GitHub."]],
  } as Record<HintId, [string, string][]> },
  panes: { names: { left: "left side", right: "right side", below: "lower part", team: "team", terminal: "terminal", log: "log" } as Record<PaneId, string>, grip: (name: string) => `Size of the ${name}`, usual: "usual size", how: "Pull to resize. Double click for the usual size.", reset: "Usual layout" },
  crew: CREW_EN,
  scene: {
    label: "A cornfield at night. A developer with a whip keeps an eye on the team.", quiet: "Sound off", loud: "Sound on",
    red: ["Red again?", "Did you run it?"], back: ["Sent back!", "Who approved this?"], slow: ["Hurry up!", "Done yet?", "Just standing there?"], you: ["Boss, your turn!", "Boss? Hello?"], merged: "Merged. Go to sleep.",
    grumbles: ["You're absolutely right!", "Thinking...", "3% context left", "Fixed it (not yet)", "Working on it!"], excuses: ["Works on my machine!", "It was green a minute ago..."], sorry: "Sorry for the confusion", asleep: ["It is 3 am, boss...", "Five more minutes"], finished: ["But I am done!", "It is all green, boss!"],
    whip: "Crack the whip", play: "Only for fun. Nobody works faster.",
    each: {
      hai: { hit: ["I am the lead here!", "Not in front of the team..."], back: ["I will talk to them.", "My plan was fine!"], done: ["As planned."] },
      ti: { hit: ["Ow! Faster, I know!", "Already typing!"], back: ["Oops. One second!", "I was too quick again."], done: ["Done! What is next?"] },
      teo: { hit: ["It was Tủn!", "Works on my machine!"], back: ["The test is wrong, not me.", "Who even reads that file?"], done: ["Good enough. Nap time."] },
      tun: { hit: ["I am checking it twice...", "Please, not the whip!"], back: ["I knew it... sorry!", "I will write another test."], done: ["Green. I looked three times."] },
      bom: { hit: ["I only read the code!", "This whip has no tests."], back: ["Told you so."], done: ["Hm. I found nothing. Suspicious."] },
    } as Record<string, { hit: string[]; back: string[]; done: string[] }>, tell: (name: string) => `A word to ${name}`, sleeps: "asleep", bang: "CRACK!", strike: "Strike!", strikeText: "The whole field ran into a rate limit. Only for show: the real work goes on.", treat: "Hand out pretend tokens",
  },
  outside: {
    title: (project: string) => `Outside tools in ${project}`, what: "Programs that speak MCP, such as the one for GitHub or a database. They run with your rights, outside of the sandbox, so the team asks you before every use. To allow one thing for good, write a rule such as: tool github search_issues. What they send goes to the AI maker.",
    name: "Name", nameWhat: "Letters a to z, numbers and -", command: "Command that starts it", hands: "Variables it may have", handsWhat: "Only names, such as GITHUB_TOKEN. Set the key itself as a variable of your computer.", try: "Try", tryWhat: "Starts it once and shows what it can do", drop: "Take it out", can: (n: number) => (n ? `It works, and can do ${n} ${n === 1 ? "thing" : "things"}:` : "It works, but it can do nothing."), add: "Add a tool", how: "Counts from the next job on.", saved: "Saved. It counts from the next job on.",
  },
  code: {
    title: "Uses", name: (project: string) => `Understand the code of ${project}`, definition: "Go to definition", uses: "Where it is used", busy: "Reading the code...", close: "Close", yes: "Yes, read it", again: "Start it again", copy: "Copy the command", copied: "Copied.", get: "Get it with",
    what: "Goes to definitions, finds uses, and shows errors while you type. A language server reads the whole project for that, and may run parts of it, such as build scripts. So only say yes to code that you trust. While it runs it can need more memory than 3AM itself; it goes after ten minutes without a question.",
    here: (program: string) => `${program} is here`, broken: "The language server ended by itself.", askTitle: (project: string) => `Let a language server read ${project}?`, unknown: (file: string) => `3AM only understands TypeScript, JavaScript, Rust and Python, not ${file}.`,
    missing: (language: string) => `There is no language server for ${language} here`, missingText: "Type this into a terminal, then try again:",
    found: (name: string, places: number, files: number) => `${name ? `${name}: ` : ""}${places} ${places === 1 ? "place" : "places"} in ${files} ${files === 1 ? "file" : "files"}.`, outside: (n: number) => `${n} more outside of the project.`, nothing: (name: string) => (name ? `Nothing was found for ${name}.` : "There is no name at the cursor."), onlyOutside: (name: string) => `${name || "This"} comes from outside of the project, such as a library.`,
  },
  problems: { title: "Problems", none: "No problems found.", wait: "Nobody is here to fix it yet.", fix: "Let an agent fix it", fixAll: (n: number) => `Hand out ${n}`, fixThis: "Fix these:", levels: { error: "error", warning: "warning" } },
  git: {
    none: "This folder has no git, so nothing keeps its history and agents cannot work on it.", init: "Set up git here",
    who: { title: "Whose commit is this?", what: "Git writes a name and an address on every commit. Everybody who gets the project can see them.", name: "Name", email: "Email", everywhere: "Use it for all my projects on this computer", go: "Save and commit" },
    title: "Git", mine: "Changed by you", agents: "Brought in by agents", andYou: "+ you", branch: "Branch", newBranch: "New branch", make: "Make the branch", apart: (ahead: number, behind: number) => `${ahead} ahead, ${behind} behind`, again: "Look again",
    message: "What changed?", pickFirst: "Tick files first", commit: "Commit", howCommit: "Ctrl+Enter", pickAll: "Tick all", pick: (name: string) => `${name} goes into the commit`, before: "Earlier commits", clean: "Everything is committed", same: "Nothing changed here any more.", staged: "In the next commit", unstaged: "Not in the commit", partIn: "Add this part", partOut: "Take this part out",
  },
  trust: {
    title: "How free is the team?", alone: "By itself", asks: "Asks you", never: "Refused", neverText: "Commands that push, or delete outside of its copy",
    levels: {
      askAll: { name: "Ask it all", alone: "Reads files, edits its own copy", asks: "Before every command" },
      askSome: { name: "Ask if unsure", alone: "Reads, edits its copy, runs tests", asks: "Before any other command" },
      inFolder: { name: "Its own copy", alone: "Commands that stay in its own copy", asks: "Before commands that go outside, such as to the internet" },
    } as Record<Trust, { name: string; alone: string; asks: string }>,
  },
  status: { git: "To Git", problems: "To the problems", agents: "To the team", working: (n: number) => `${n} at work`, you: "To what waits for you", waiting: (n: number) => `${n} waiting for you`, money: "All jobs of today", today: "Today", board: "All jobs", side: (name: string, hidden: boolean) => `${hidden ? "Show" : "Hide"} the ${name}` },
  board: { day: "Today in the field", parts: "passed", whipped: (n: number) => (n === 1 ? "1 lash" : `${n} lashes`), most: "Most whipped", dayNote: "The whip comes down when the checker sends something back or a test fails.", title: "Jobs", none: "No jobs yet.", asks: "Asks you", groups: { mine: "Waiting for you", going: "Running", done: "Done", failed: "Stopped or failed" } },
  photo: {
    title: "Picture or clip of the job", what: "Only numbers and the names of the team: no code, no files, not what you asked for.", label: "The team in their field, and what they did in numbers", open: "Picture or clip to share",
    copy: "Copy", copied: "Copied", save: "Save the picture", close: "Close", noCopy: "This browser does not allow copying a picture. Save it instead.", failed: "The picture could not be drawn.", demo: "a recording",
    clip: "Save a clip", films: "Filming, about ten seconds. Leave this page open until it is done.", noClip: "The clip could not be made. Save the picture instead.",
    head: (minutes: number) => (minutes === 1 ? "Done in a minute." : `Done in ${minutes} minutes.`), under: (hands: number) => `${hands === 1 ? "One agent" : `${hands} agents`}, one field of corn and somebody with a whip.`,
    files: "files changed", lines: "lines", back: "sent back", red: "red tests", price: "for the AI",
  },
  record: {
    title: "Record of the job", what: "Everything about this job as Markdown, ready for a pull request", copy: "Copy the record", copied: "Copied", save: "Save as a file", noCopy: "This browser does not allow copying. Save it as a file.",
    plan: "Plan", result: "Result", changes: "Changes", tests: "Tests at the end", back: "Sent back by the checker", notes: "Notes", asked: "Commands that were asked for", yes: "allowed", no: "refused", round: (n: number) => `check ${n}`, more: (n: number) => `and ${n} more`, cost: (usd: string) => `Cost ${usd}.`, unknown: "Nobody knows what it cost.",
  },
  fixes: { again: "Write it again", settings: "Open the settings", git: "Look at git", init: "Set up git", files: "Look in the files", terminal: "To the terminal", you: "Look at the job", retry: "Try now", reload: "Reload the page" } as Record<FixId, string>,
  guide: {
    skip: "Skip the guide. The settings bring it back.", done: "Close the guide", watch: "Watch a recording, no key needed", fill: "Write a first job for me",
    steps: {
      connect: ["First, somebody to do the work", "Agents think with an AI that you connect with a key. No key? Watch a recording of a whole job: it is free."],
      give: ["1. Say what you want", "Write it as you would to a colleague, then press the yellow button. The shop in this project adds up wrong, so there is something to fix."],
      splits: ["2. The lead makes a plan", "It reads the code and splits up the job. On the left you see who does what. Nothing to press yet."],
      plan: ["2. You decide", "Read who does what. You may change it. No command runs before you approve."],
      works: ["3. The team works", "Each coder writes in a copy, and somebody else checks it. Your files stay as they are."],
      asks: ["3. An agent asks first", "Read the command and what it does. When in doubt say No: the team looks for another way."],
      take: ["4. Look before you take it", "Red lines go, green lines come. Your files only change when you put it into the project."],
      commit: ["5. Keep this version", "A commit is a saved version that you can always come back to. Press Commit it, then look at the line and confirm."],
      end: ["That was a whole job", "Every job goes this way: say it, approve, look, take it."],
    } as Record<GuideStep, [string, string]>,
    demo: {
      give: ["1. Every job starts with a sentence", "Here it is written already: a shop that adds up wrong. Press the yellow button."],
      end: ["That was a whole job", "Every job goes this way. To let a team work on your computer, install 3AM."],
    } as Partial<Record<GuideStep, [string, string]>>,
  },
  steps: {
    title: "The way of a job", done: "done", demo: "Start the recording below, then follow the steps: you approve, answer and take the result.", names: { give: "Job", approve: "Plan", work: "Team", take: "Take", commit: "Commit" } as Record<Stage, string>,
    now: {
      write: "Write down what should be done, or take a ready-made job.", again: "All done. The team is free for the next one.", plans: "The lead splits up the job. Nothing to do for you yet.", plan: "Read the plan, then approve it.",
      works: "The team is at work, each on a copy. You are only asked when needed.", asks: "Somebody wants to run a command. Yes or no?", rests: "The team is resting. Press the triangle above the field to go on.", merges: "The parts are being put together.",
      ready: "Read the changes, then put them into the project.", commit: "It is in the project. Commit it, so that you can always come back to it.", stopped: "This job was stopped. Say it another way, or hand out something else.", failed: "This job failed. Say it another way, or make it smaller.",
    } as Record<StageWord, string>,
  },
  inline: {
    demo: "In the demo this answer was written beforehand, and no AI is asked. With 3AM on your computer your own model answers.", demoWish: "Repair what is wrong here", title: "Change these lines", lines: (from: number, to: number) => (from === to ? `Line ${from}` : `Lines ${from} to ${to}`), wish: "What should change?", ask: "Ask", again: "Ask again", stop: "Stop", take: "Take it", leave: "Close, the file stays as it is", busy: "Writing",
    how: "One question to the model of the first coder. The lines and what stands around them go along. Nothing is written before you take it.", look: "Red goes, green comes. Ctrl+Z brings it back later.", same: "It would change nothing.", nothing: "The model gave no lines. Say it in another way.",
    moved: "These lines are no longer the same. Close this and choose them again.", notHere: "This only works on a practice copy for now, and never with a key or a password in the text.", tooLong: "That is too much at once. Choose fewer lines, or give it to the team.",
  },
  film: { title: "Replay", open: "Watch it again", play: "Play", pause: "Pause", again: "From the start", speed: "Speed", where: "Moment", short: "Long waits are cut short.", back: "Sent back, and why", none: "Nothing was sent back.", marks: { red: "Test failed", green: "Test passed", back: "Sent back", good: "Checked", merged: "Put together" } },
  papers: { title: "Papers of the job", count: (n: number) => `${n} ${n === 1 ? "note" : "notes"}`, answers: "This version answers", older: "An older version. The files now hold a newer one.", shot: (page: string) => `The page ${page} as the agent saw it`, noShot: "The picture is gone.", troubles: (n: number) => (n ? `${n} ${n === 1 ? "thing" : "things"} went wrong in the page` : "Nothing went wrong in the page") },
  search: {
    title: "Search", find: "Search in the whole project", case: "Match case", word: "Whole words", regex: "Regular expression", replaceWith: "Replace with", replace: "Replace", replaceAsk: (n: number, files: number) => `Replace ${n} in ${files} ${files === 1 ? "file" : "files"}?`, replaceText: "Files with changes you have not saved are left alone.", nothing: "(nothing)",
    replaced: (n: number) => `Changed ${n} ${n === 1 ? "file" : "files"}.`, skipped: (names: string[]) => `Left alone: ${names.join(", ")}.`, undone: (n: number) => `Put back ${n} ${n === 1 ? "file" : "files"}.`, busy: "Searching", stop: "Stop", stopped: "You stopped, so there may be more.", wrong: "This expression does not work.", count: (n: number, files: number) => `${n} in ${files} ${files === 1 ? "file" : "files"}`, none: "Nothing found.", cut: "There is more. Narrow it down.", undo: "Put it back", take: (name: string) => `Replace in ${name} too`,
  },
  keys: { title: "Commands", find: "A command or a file", none: "Nothing by that name.", see: (name: string) => `See what ${name} asks`, no: (name: string) => `Say no to ${name}`, once: (name: string) => `Let ${name} run it once`, resume: "Go on with the job", pause: "Pause the job", stop: "Stop the job", job: (text: string) => `Show: ${text}`, problem: "Next problem", saveAll: (n: number) => `Save ${n} ${n === 1 ? "file" : "files"}`, plain: "Only work: put the farm away", play: "Bring the farm back" },
  alerts: { approval: "A plan waits for you", ready: "Ready for your project", failed: "A job failed", ask: "An agent asks to run" },
  settings: {
    title: "Settings", noLimit: "No limit", spent: (usd: string) => `${usd} so far`, dayFailed: "The limit was not kept. Try again.", find: "Find a setting", none: "No setting by that name.", names: { makers: "AI that works for the team", text: "Text size", code: "Code size", tone: "Background", trust: "Freedom of the team", budget: "Limit for each job", day: "Limit for all jobs in 24 hours", sound: "Sound of the whip", notify: "Notifications", panes: "Sizes of the panels",
      crew: "Members, models and skills", pace: "At the same time", commands: (project: string) => `Commands and tests of ${project}`, lang: "Language", calm: "Nothing moves", guide: "Guide for the first job", fun: "Farm, whip and other play", people: "The two on the box you write in", whip: "The whip cracks by itself", lines: "Line numbers", saves: "Saving", wrap: "Long lines", tab: "Tab key", shell: "Terminal that opens first", history: "Lines it remembers", blink: "Blinking cursor", kinds: "Tell me when", carry: "Take the settings along", about: "This 3AM", updates: "Look for a new version every day" }, tones: { night: "Night", black: "Black" },
    next: "For the next job", notifyWhat: "Only when something is done, failed or waits for you", noNotify: "This browser does not allow notifications. Allow them for this page first.", off: "Off", on: "On", taken: (name: string) => `${name} belongs to the browser or to typing. Choose another one.`, twice: (name: string, other: string) => `${name} is already for: ${other}.`,
    key: "Key", keys: { palette: "commands", board: "all jobs and back", problem: "next problem", mine: "what waits for you", search: "search", terminal: "terminal", settings: "settings", definition: "go to definition", uses: "where it is used" } as Record<KeyId, string>, press: "Press a key", back: "Usual value", moved: "changed",
    groups: { ai: "AI and team", rules: "What they may do", look: "Look", fun: "Fun", editor: "Editor", terminal: "Terminal", news: "Notifications", keys: "Keys", about: "3AM" },
    crewWhat: "Hire, fire, choose a model for each", crewGo: "Open the team", paceWhat: "Fewer is slower, and kinder to an API with a tight limit", pace: { agents: "agents in each job, from the next job", jobs: "jobs" },
    calmWhat: "No animation anywhere on this desk", funWhat: "Turn it off and the team is a plain list, and nothing plays", whipWhat: "Without a sound", every: (seconds: number) => `every ${seconds} s`, never: "Only when I press",
    saves: { hand: "With Ctrl+S", soon: "By itself" }, savesWhat: "By itself: one second after you stop typing", wraps: { auto: "Only text files", on: "Wrap", off: "Do not wrap" }, tabs: { auto: "As in the file", "2": "2 spaces", "4": "4 spaces", "8": "8 spaces", tab: "Real tab" },
    shellAuto: "Automatic", shellWhat: "For the next terminal", historyWhat: "More lines take more memory", news: { approval: "a plan waits for my yes", ask: "somebody asks to run a command", ready: "a job is done", failed: "a job went wrong" },
    updatesWhat: "Asks GitHub for the number of the newest version, sends nothing about you, and never installs anything",
    carryWhat: "Without keys, rules and team: those stay on this computer",
    rules: { test: "Command that runs the tests", noTest: "None was found, such as npm test", save: "Save", saved: "Saved. It counts from the next job on.", guide: (name: string) => `The team reads ${name} first.`, noGuide: "Write an AGENTS.md in the project to tell the team how you want things done.", how: "One beginning of a command on each line. It counts from the next job on.", broken: "The rules of this project cannot be shown. The file in the folder of 3AM may be broken.", kinds: { run: ["Run without asking", "Also what follows it: npm run lint -- --fix", "npm run lint"], ask: ["Always ask me", "Even when the team is free to do more", "npm install"], never: ["Never", "Stronger than the other two", "docker"], show: ["May read files with keys", "The AI maker then sees the keys. One path on each line.", "config/.env.test"] } },
    about: { newer: "New version", look: "Look now", lookWhat: "Asks GitHub. Nothing about you is sent.", looking: "Looking...", lookFailed: "GitHub did not answer. Try again later.", newest: "This is the newest one.", noRelease: "No version has been published yet.", get: (version: string) => `3AM ${version} is out`, getWhat: "Opens the page to download it. Nothing is installed by itself.", version: "Version", there: "is here", missing: "is missing", lock: "Agents", data: "Data folder", copy: "Copy the path", copied: "Copied.", save: "Save to a file", load: "Load a file", taken: "The settings of the file are in place.", notOurs: "That is no file with settings of 3AM.", reset: "Reset everything", resetAsk: "Put all settings back?", resetWhat: "Text, colors, keys, editor, terminal and panels become as they were at the start. Connected AI, the team, rules, money limits of the server and your own ready-made jobs stay.", no: "Cancel" },
  },
  preview: {
    title: (name: string) => `${name}: preview`, of: (path: string) => `Preview of ${path}`, show: "Preview", noPicture: "Only text files can be shown here for now.", alone: "On its own: files it links to are not loaded.", web: "Website preview", address: "Port or address, such as 5173", go: "Open", reload: "Load again",
    onlyLocal: "Only addresses on this computer, such as localhost:5173.", notUs: "This is Floor Six itself. Enter the port of your own website.", demo: "The demo has no website that runs. With the app on your computer, yours shows up here.", how: "Start your website in the terminal, such as with npm run dev. Its address then shows up above. It is kept apart: no cookies, no storage and no way to Floor Six.",
  },
  makers: {
    title: "AI that works for the team", none: "No AI is connected yet, so nobody can start.", go: "Connect one", off: "not connected", on: "connected", inSafe: (safe: string) => `connected, key in the ${safe}`, inMemory: "connected until 3AM is closed", lost: "its key was not kept, type it again",
    demo: "This is a recording, and no AI works here. With 3AM on your computer you connect Claude or any address that talks like OpenAI in this place.", install: "How to install 3AM", script: "This server plays a script instead of a model, so there is nothing to connect.",
    key: "Key", asBefore: "kept as it is", maybe: "empty if none is needed", keep: (safe: string) => `Remember it in the ${safe}`, keepRisk: "Tests and scripts that agents run could read it there. Without this the key is gone when 3AM closes, and out of their reach.", noSafe: "The key is only in memory: type it again after each start.", connect: "Connect", save: "Save", drop: "Disconnect", claudeWhere: "You make a key at",
    own: "Your own address", address: "Address", ownWhat: "Any API that speaks the Chat Completions of OpenAI. Begin with https://, or http:// on this computer. What the agents read is sent there.", look: "Get its models", model: "Model", add: "Add", type: "Name of a model", pick: (n: number) => `Choose from ${n} models, or type a name`, leave: "Leave it out",
    prices: { input: "$ in", output: "$ out", cached: "$ cached" }, priceWhat: "Dollars for a million tokens, 0 when it is free. Leave it empty when you do not know: then a job with a money limit cannot use this model.",
    try: "Try it", trying: "Asking…", tryWhat: "Asks one short question. It costs a tiny amount.", works: "Works, and it can use tools", onlyTalks: "Answers, but uses no tools. An agent cannot work with it.",
    errors: { badKey: "The key was not accepted, or it is missing.", offline: "There is no answer from there.", notFound: "It has no list of models. Type the names yourself.", badRequest: "That does not work this way.", budget: "There is no money left for it." } as Partial<Record<ErrorCode, string>>,
  },
  away: { title: "The team cannot work here yet", what: "Files, editor, terminal, tests and git work as usual.", why: "Agents only work on practice copies for now, until somebody else has checked what keeps them in their folder." },
  practice: { title: "Try it on a practice project", what: "A small shop that adds up wrong. 3AM makes a new copy, so nothing of yours is touched.", go: "Open a practice copy", only: "For now the team only works on practice copies, not on this folder.", noGit: "Git is not on this computer, and agents cannot work without it.", noNode: "Node.js is not on this computer. The practice project needs it for its tests.", get: "Get it",
    old: (n: number) => `Clean up ${n} old ${n === 1 ? "copy" : "copies"}`, oldAsk: (n: number) => `Clean up ${n} old practice ${n === 1 ? "copy" : "copies"}?`, oldText: "They go to the bin of this computer, together with what was changed in them. The copy you opened last stays, and so does every copy with a job that is not over.", oldGo: "To the bin", oldLeft: (n: number) => `${n} could not go: another program still has ${n === 1 ? "it" : "them"} open.` },
  folders: { title: "Folders on this computer", up: "One folder up", open: (name: string) => `Open ${name}`, none: "No folders in here.", more: "There are more. Type the path above." },
  open: {
    title: "Open a project", path: "A folder, or an address from GitHub", go: "Open", last: "Opened before", first: "Nothing yet.", how: "Click your folder below. Or paste its path here, or an address from GitHub to get the code.",
    copy: "Get it", into: (path: string) => `It goes into ${path}. Choose another place below.`, copying: "Getting the code. A large project can take some minutes.", begin: "Set up git and open",
    noGit: "This folder has no git. You can write code here, but agents need git to work on a copy. Setting it up changes none of your files.",
    anyway: "Open it anyway", other: "Another folder", what: "Each agent edits a copy of its own. The result only goes into your files when you accept it.", practice: "For now the team only works on practice copies: what keeps agents in their folder has not been checked by somebody else yet.",
    alone: "By themselves", aloneList: ["Read files of the project", "Edit their own copy", "Run the tests", "Look at the page they made, in an empty browser"], asks: "Only when you say yes", asksList: ["Run any other command", "Install software", "Go to the internet"], never: "The server refuses", neverList: ["Edits outside of the copy", "Commands such as git push", "Opening files such as .env"],
    server: "Server", version: "Version", address: "Address", locked: "The operating system lets agents write only in their own copy. They can still read your files. Commands are told to stay off the network, but it is not blocked.", offline: "The operating system lets agents write only in their own copy, and blocks the network until you say yes to a command that needs it. Your home folder is hidden from them, apart from the tools in it.", unlocked: "Agents are not locked in yet.", local: "It runs on this computer. What agents read goes to the AI maker.",
  },
};

type Desk = typeof DESK_EN;
/** A few more words for the parts that were there before. */
export const MORE_EN = {
  notes: { line: "Write a note on this line (c)", cancel: "Cancel", pin: "Add the note", unsent: "not sent yet", drop: "Take it back", sendAll: (n: number) => `Send ${n} ${n === 1 ? "note" : "notes"}`, on: (paper: string, name: string) => `Note on the ${paper.toLowerCase()}, for ${name}`, papers: { plan: "Plan", steps: "Steps", diff: "Changes", tests: "Tests", picture: "Picture", summary: "Summary" } as Record<Paper, string> },
  output: { list: "As a list", raw: "What the program wrote", bad: "Only lines with errors", everything: "All lines", mine: "You", run: (command: string) => `Run ${command} in the terminal`, running: "Running", passed: (n: number) => `${n} passed`, failed: (n: number) => `${n} failed`, got: (got: string, should: string) => `gave ${got}, should be ${should}`, where: (name: string) => `Go to: ${name}`, notYet: "Not run yet", noCommand: "No test command was found in this project." },
  log: { wrote: "You saved" },
  brief: { dropFile: (name: string) => `Leave out ${name}`, guess: (usual: string, low: string, high: string, jobs: number) => `Your last ${jobs} jobs cost about ${usual} each, from ${low} to ${high}.`, noGuess: "After three jobs with this team, what they cost is shown here.", tight: "This limit is lower than what a job usually costs. The team may have to stop halfway." },
  terminal: { which: "Choose a shell" },
  top: { change: "Open another project", keys: "Commands" },
  middle: { change: (name: string) => `${name}: not committed` },
};
export const MORE_VI: typeof MORE_EN = {
  notes: { line: "Góp ý cho dòng này (c)", cancel: "Thôi", pin: "Ghi lại", unsent: "chưa gửi", drop: "Bỏ góp ý này", sendAll: (n) => `Gửi ${n} góp ý`, on: (paper, name) => `Góp ý cho ${paper.toLowerCase()}, gửi ${name}`, papers: { plan: "Kế hoạch", steps: "Các bước", diff: "Bản sửa", tests: "Test", picture: "Ảnh", summary: "Tóm tắt" } },
  output: { list: "Xem dạng danh sách", raw: "Xem chữ gốc", bad: "Chỉ xem dòng lỗi", everything: "Xem hết", mine: "Bạn", run: (command) => `Chạy ${command} trong terminal`, running: "Đang chạy", passed: (n) => `${n} đạt`, failed: (n) => `${n} hỏng`, got: (got, should) => `ra ${got}, đúng ra phải là ${should}`, where: (name) => `Tới: ${name}`, notYet: "Chưa chạy lần nào", noCommand: "Dự án này chưa có lệnh chạy test." },
  log: { wrote: "Bạn lưu" },
  brief: { dropFile: (name) => `Bỏ ${name}`, guess: (usual, low, high, jobs) => `${jobs} việc gần đây tốn khoảng ${usual} mỗi việc, từ ${low} tới ${high}.`, noGuess: "Làm xong ba việc với đội này thì ở đây có giá để tham khảo.", tight: "Mức này thấp hơn giá thường gặp. Đội có thể phải dừng giữa chừng." },
  terminal: { which: "Chọn loại terminal" },
  top: { change: "Mở dự án khác", keys: "Bảng lệnh" },
  middle: { change: (name) => `${name}: chưa commit` },
};

export const DESK_VI: Desk = {
  hints: { title: "Mấy chữ này là gì?", terms: {
    git: [["Git", "Nhớ mọi bản cũ của dự án, nên lúc nào cũng quay lại được."], ["Commit", "Một bản đã lưu, kèm một câu nói đã sửa gì."], TERMS.vi.branch, ["Push", "Gửi các commit lên trang như GitHub. Máy chủ không cho agent làm việc này."]],
    diff: [TERMS.vi.diff, TERMS.vi.merge, ["File của bạn", "Kết quả chỉ vào đó khi bạn nhận."]],
    tests: [["Lệnh", "Một dòng chữ để chạy một chương trình trên máy."], TERMS.vi.test],
    trust: [TERMS.vi.worktree, ["Lệnh", "Một dòng chữ để chạy một chương trình trên máy."], ["Push", "Gửi phần đã làm lên trang như GitHub."]],
  } },
  panes: { names: { left: "cột trái", right: "cột phải", below: "phần dưới", team: "đội", terminal: "terminal", log: "nhật ký" }, grip: (name) => `Kích thước ${name}`, usual: "cỡ mặc định", how: "Kéo để đổi cỡ. Nhấp đúp để về mặc định.", reset: "Về bố cục mặc định" },
  crew: CREW_VI,
  scene: {
    label: "Ruộng ngô ban đêm. Một anh dev cầm roi canh cả đội làm việc.", quiet: "Tắt tiếng", loud: "Bật tiếng",
    red: ["Lại đỏ à?", "Chạy thử chưa đấy?"], back: ["Bị trả về kìa!", "Ai duyệt cái này?"], slow: ["Nhanh lên!", "Xong chưa?", "Đứng đó làm gì?"], you: ["Sếp ơi, tới lượt sếp!", "Sếp ơi?"], merged: "Gộp xong. Ngủ thôi.",
    grumbles: ["Bạn hoàn toàn đúng!", "Đang suy nghĩ...", "Context còn 3%", "Sửa xong rồi (chưa)", "Em đang làm mà!"], excuses: ["Trên máy em chạy mà!", "Lúc nãy còn xanh..."], sorry: "Xin lỗi vì nhầm lẫn", asleep: ["3 giờ sáng mà sếp...", "Cho em năm phút"], finished: ["Em xong rồi mà!", "Xanh hết rồi sếp!"],
    whip: "Quất", play: "Quất cho vui thôi, không ai làm nhanh hơn đâu.",
    each: {
      hai: { hit: ["Anh là trưởng nhóm đấy!", "Đừng quất trước mặt tụi nhỏ..."], back: ["Để anh nói chuyện với nó.", "Kế hoạch anh chuẩn mà!"], done: ["Đúng kế hoạch."] },
      ti: { hit: ["Ui da! Nhanh ngay đây!", "Em đang gõ mà!"], back: ["Chết, một giây thôi!", "Lại nhanh ẩu rồi."], done: ["Xong! Việc gì nữa?"] },
      teo: { hit: ["Tại thằng Tủn!", "Trên máy em chạy mà!"], back: ["Test sai chứ em đâu sai.", "Ai đi đọc file đó làm gì?"], done: ["Tạm được rồi. Ngủ thôi."] },
      tun: { hit: ["Em đang soát lần hai...", "Đừng quất em mà!"], back: ["Biết ngay mà... em xin lỗi!", "Để em viết thêm test."], done: ["Xanh rồi. Em xem ba lần."] },
      bom: { hit: ["Em chỉ đọc code thôi mà!", "Cây roi này chưa có test."], back: ["Đã bảo rồi mà."], done: ["Hừm. Không thấy lỗi. Đáng ngờ."] },
    }, tell: (name) => `Nhắn ${name}`, sleeps: "đang ngủ", bang: "CHÁT!", strike: "Đình công!", strikeText: "Cả ruộng dính rate limit. Diễn thôi, việc thật vẫn chạy.", treat: "Nạp token giả",
  },
  outside: {
    title: (project) => `Công cụ ngoài trong ${project}`, what: "Chương trình nói chuẩn MCP, ví dụ của GitHub hay của cơ sở dữ liệu. Nó chạy bằng quyền của bạn, ngoài phần khóa, nên lần nào đội dùng cũng hỏi bạn. Muốn cho luôn một việc thì viết luật, ví dụ: tool github search_issues. Những gì nó trả về sẽ gửi tới hãng AI.",
    name: "Tên", nameWhat: "Chữ a tới z, số và dấu -", command: "Lệnh để mở nó", hands: "Biến được đưa cho nó", handsWhat: "Chỉ ghi tên, ví dụ GITHUB_TOKEN. Còn key thì đặt làm biến môi trường của máy.", try: "Thử", tryWhat: "Mở một lần và xem nó làm được gì", drop: "Bỏ đi", can: (n) => (n ? `Chạy được, làm được ${n} việc:` : "Chạy được, nhưng không làm được việc nào."), add: "Thêm công cụ", how: "Áp dụng từ việc sau.", saved: "Đã lưu. Áp dụng từ việc sau.",
  },
  code: {
    title: "Nơi dùng", name: (project) => `Hiểu code của ${project}`, definition: "Tới chỗ định nghĩa", uses: "Tìm nơi dùng", busy: "Đang đọc code...", close: "Đóng", yes: "Cho đọc", again: "Chạy lại", copy: "Chép lệnh", copied: "Đã chép.", get: "Cài bằng lệnh",
    what: "Tới chỗ định nghĩa, tìm nơi dùng, báo lỗi ngay khi đang gõ. Để làm vậy, một language server đọc cả dự án và có thể chạy vài phần của nó, ví dụ script dựng. Vì thế chỉ bật với code bạn tin. Lúc chạy nó có thể tốn bộ nhớ hơn cả 3AM; mười phút không ai hỏi thì nó tự tắt.",
    here: (program) => `đã có ${program}`, broken: "Language server vừa tự tắt.", askTitle: (project) => `Cho language server đọc ${project}?`, unknown: (file) => `3AM chỉ hiểu TypeScript, JavaScript, Rust và Python, không hiểu ${file}.`,
    missing: (language) => `Máy này chưa có language server cho ${language}`, missingText: "Gõ lệnh này vào terminal rồi thử lại:",
    found: (name, places, files) => `${name ? `${name}: ` : ""}${places} chỗ trong ${files} file.`, outside: (n) => `Thêm ${n} chỗ ngoài dự án.`, nothing: (name) => (name ? `Không tìm thấy gì cho ${name}.` : "Con trỏ không nằm ở tên nào."), onlyOutside: (name) => `${name || "Chỗ này"} đến từ bên ngoài dự án, ví dụ một thư viện.`,
  },
  problems: { title: "Lỗi", none: "Chưa thấy lỗi nào.", wait: "Chưa có ai để giao sửa.", fix: "Giao cho agent sửa", fixAll: (n) => `Giao ${n} lỗi`, fixThis: "Sửa các lỗi này:", levels: { error: "lỗi", warning: "cảnh báo" } },
  git: {
    none: "Thư mục này chưa có git, nên không có lịch sử để quay lại và agent chưa làm được.", init: "Tạo git ở đây",
    who: { title: "Commit này của ai?", what: "Git ghi tên và email vào mỗi commit. Ai có dự án cũng thấy được.", name: "Tên", email: "Email", everywhere: "Dùng cho mọi dự án của tôi trên máy này", go: "Lưu rồi commit" },
    title: "Git", mine: "Bạn sửa", agents: "Agent sửa, bạn đã nhận", andYou: "+ bạn", branch: "Nhánh", newBranch: "Nhánh mới", make: "Tạo nhánh", apart: (ahead, behind) => `hơn ${ahead} commit, kém ${behind} commit`, again: "Xem lại",
    message: "Đã sửa gì?", pickFirst: "Đánh dấu file trước", commit: "Commit", howCommit: "Ctrl+Enter", pickAll: "Chọn hết", pick: (name) => `Đưa ${name} vào commit`, before: "Các commit trước", clean: "Đã commit hết", same: "Chỗ này không còn gì khác.", staged: "Sẽ vào commit", unstaged: "Chưa vào commit", partIn: "Thêm đoạn này", partOut: "Bỏ đoạn này ra",
  },
  trust: {
    title: "Đội được tự làm tới đâu?", alone: "Tự làm", asks: "Phải hỏi bạn", never: "Bị từ chối", neverText: "Lệnh push, hay xóa thứ ngoài bản sao",
    levels: {
      askAll: { name: "Hỏi mọi thứ", alone: "Đọc file, sửa trên bản sao", asks: "Trước mọi lệnh" },
      askSome: { name: "Hỏi khi cần", alone: "Đọc file, sửa trên bản sao, chạy test", asks: "Trước mọi lệnh khác" },
      inFolder: { name: "Tự làm", alone: "Chạy lệnh trong bản sao của mình", asks: "Trước lệnh ra ngoài, như tải từ internet" },
    },
  },
  status: { git: "Tới Git", problems: "Tới bảng lỗi", agents: "Tới đội", working: (n) => `${n} đang làm`, you: "Tới chỗ chờ bạn", waiting: (n) => `${n} việc chờ bạn`, money: "Mọi việc hôm nay", today: "Hôm nay", board: "Mọi việc", side: (name, hidden) => `${hidden ? "Hiện" : "Ẩn"} ${name}` },
  board: { day: "Hôm nay trên ruộng", parts: "phần đạt", whipped: (n) => `${n} roi`, most: "Trùm ăn roi", dayNote: "Bị người soát trả lại hoặc làm test đỏ thì ăn roi.", title: "Các việc", none: "Chưa có việc nào.", asks: "Đang hỏi bạn", groups: { mine: "Chờ bạn", going: "Đang chạy", done: "Xong", failed: "Đã dừng hoặc hỏng" } },
  photo: {
    title: "Ảnh hoặc clip của việc này", what: "Chỉ có con số và tên của đội: không có code, tên file hay nội dung việc.", label: "Cả đội đứng ở ruộng, và những gì đã làm bằng con số", open: "Ảnh, clip để khoe",
    copy: "Chép ảnh", copied: "Đã chép", save: "Lưu ảnh", close: "Đóng", noCopy: "Trình duyệt không cho chép ảnh. Hãy lưu ảnh.", failed: "Không vẽ được ảnh.", demo: "bản ghi mẫu",
    clip: "Lưu clip", films: "Đang quay, chừng mười giây. Cứ để trang mở tới khi xong.", noClip: "Không quay được clip. Hãy lưu ảnh.",
    head: (minutes) => `Xong trong ${minutes} phút.`, under: (hands) => `${hands} đứa, một ruộng bắp và một người cầm roi.`,
    files: "file đã sửa", lines: "dòng", back: "lần bị trả lại", red: "lần test đỏ", price: "tiền AI",
  },
  record: {
    title: "Hồ sơ của việc", what: "Mọi thứ về việc này dạng Markdown, dán thẳng vào pull request", copy: "Chép hồ sơ", copied: "Đã chép", save: "Lưu ra file", noCopy: "Trình duyệt không cho chép. Hãy lưu ra file.",
    plan: "Kế hoạch", result: "Kết quả", changes: "Đã sửa", tests: "Test lúc cuối", back: "Bị người soát trả lại", notes: "Góp ý", asked: "Lệnh đã xin chạy", yes: "cho chạy", no: "từ chối", round: (n) => `lần soát ${n}`, more: (n) => `và ${n} file nữa`, cost: (usd) => `Tốn ${usd}.`, unknown: "Không rõ tốn bao nhiêu.",
  },
  fixes: { again: "Viết lại việc này", settings: "Mở Cài đặt", git: "Xem bảng Git", init: "Khai git cho thư mục", files: "Tìm trong cây file", terminal: "Tới terminal", you: "Xem việc tới đâu", retry: "Thử ngay", reload: "Tải lại trang" },
  guide: {
    skip: "Bỏ qua hướng dẫn. Bật lại trong Cài đặt.", done: "Đóng hướng dẫn", watch: "Xem bản ghi, không cần key", fill: "Viết giúp tôi việc đầu tiên",
    steps: {
      connect: ["Trước hết, cần có AI", "Agent suy nghĩ bằng AI mà bạn nối vào bằng key. Chưa có key thì xem bản ghi cả một việc, không tốn tiền."],
      give: ["1. Nói bạn muốn gì", "Viết như nhắn đồng nghiệp, rồi bấm nút vàng. Cửa hàng trong dự án này đang tính sai tiền, nên có việc để sửa."],
      splits: ["2. Trưởng nhóm lên kế hoạch", "Nó đọc code rồi chia việc. Bên trái là ai đang làm gì. Chưa cần bấm gì."],
      plan: ["2. Bạn quyết định", "Đọc xem ai làm gì, sửa cũng được. Bạn chưa duyệt thì chưa lệnh nào chạy."],
      works: ["3. Cả đội làm", "Mỗi người viết trên một bản sao, rồi có người khác kiểm tra. File của bạn vẫn nguyên."],
      asks: ["3. Agent hỏi trước khi chạy", "Đọc lệnh và xem nó làm gì. Không chắc thì bấm Không, đội sẽ tìm cách khác."],
      take: ["4. Xem rồi mới nhận", "Đỏ là bỏ, xanh là thêm. Bạn đưa vào dự án thì file của bạn mới đổi."],
      commit: ["5. Giữ lại bản này", "Commit là một bản đã lưu, lúc nào cũng quay lại được. Bấm Commit, xem lại câu mô tả rồi xác nhận."],
      end: ["Vậy là xong trọn một việc", "Việc nào cũng đi như vậy: nói, duyệt, xem, nhận."],
    },
    demo: {
      give: ["1. Việc nào cũng bắt đầu bằng một câu", "Ở đây câu đó đã viết sẵn: một cửa hàng tính sai tiền. Bấm nút vàng."],
      end: ["Vậy là xong trọn một việc", "Việc nào cũng đi như vậy. Muốn có một đội làm trên máy bạn thì cài 3AM."],
    },
  },
  steps: {
    title: "Đường đi của một việc", done: "xong", demo: "Bấm nút vàng bên dưới, rồi đi theo từng bước: bạn duyệt, trả lời và nhận kết quả.", names: { give: "Giao", approve: "Duyệt", work: "Đội làm", take: "Nhận", commit: "Commit" },
    now: {
      write: "Viết việc cần làm, hoặc bấm một mẫu có sẵn.", again: "Xong hết rồi. Giao việc tiếp được.", plans: "Trưởng nhóm đang chia việc. Bạn chưa cần làm gì.", plan: "Đọc kế hoạch, thấy ổn thì duyệt.",
      works: "Đội đang làm, mỗi người trên một bản sao. Khi cần mới hỏi bạn.", asks: "Có người xin chạy lệnh. Cho hay không?", rests: "Đội đang nghỉ. Bấm hình tam giác trên ruộng để làm tiếp.", merges: "Đang gộp phần của từng người.",
      ready: "Xem bản sửa, thấy ổn thì đưa vào dự án.", commit: "Đã vào dự án. Commit để lúc nào cũng quay lại được bản này.", stopped: "Việc này đã dừng. Nói lại cách khác, hoặc giao việc mới.", failed: "Việc này hỏng. Nói lại cách khác, hoặc chia nhỏ hơn.",
    },
  },
  inline: {
    demo: "Trong bản diễn thử, câu trả lời đã soạn sẵn, không hỏi AI. Cài 3AM thì model của bạn trả lời.", demoWish: "Sửa chỗ sai ở đây", title: "Sửa mấy dòng này", lines: (from, to) => (from === to ? `Dòng ${from}` : `Dòng ${from} tới ${to}`), wish: "Cần đổi gì?", ask: "Hỏi", again: "Hỏi lại", stop: "Dừng", take: "Nhận", leave: "Đóng, file giữ nguyên", busy: "Đang viết",
    how: "Hỏi một câu, model của người viết code đầu tiên trả lời. Gửi kèm các dòng này và đoạn quanh nó. Bạn nhận thì mới ghi vào.", look: "Đỏ là bỏ, xanh là thêm. Nhận rồi vẫn bấm Ctrl+Z để trả lại được.", same: "Không có gì khác.", nothing: "Model không đưa ra dòng nào. Thử nói cách khác.",
    moved: "Mấy dòng này đã khác lúc hỏi. Đóng lại rồi chọn lại.", notHere: "Hiện chỉ dùng được trên bản tập, và không bao giờ gửi đoạn có key hay mật khẩu.", tooLong: "Nhiều quá. Chọn ít dòng hơn, hoặc giao cho đội.",
  },
  film: { title: "Xem lại", open: "Xem lại cả việc", play: "Chạy", pause: "Dừng", again: "Từ đầu", speed: "Tốc độ", where: "Thời điểm", short: "Lúc chờ lâu được cắt ngắn.", back: "Bị trả lại, và vì sao", none: "Không phần nào bị trả lại.", marks: { red: "Test hỏng", green: "Test đạt", back: "Bị trả lại", good: "Soát đạt", merged: "Đã gộp" } },
  papers: { title: "Giấy tờ của việc", count: (n) => `${n} góp ý`, answers: "Bản này trả lời góp ý", older: "Bản cũ. File bây giờ đã là bản mới hơn.", shot: (page) => `Trang ${page}, như agent đã thấy`, noShot: "Ảnh này không còn.", troubles: (n) => (n ? `${n} chỗ lỗi trong trang` : "Trang không báo lỗi nào") },
  search: {
    title: "Tìm", find: "Tìm trong cả dự án", case: "Phân biệt hoa thường", word: "Nguyên từ", regex: "Biểu thức", replaceWith: "Thay bằng", replace: "Thay", replaceAsk: (n, files) => `Thay ${n} chỗ trong ${files} file?`, replaceText: "File nào bạn đang sửa mà chưa lưu thì để yên.", nothing: "(không có gì)",
    replaced: (n) => `Đã sửa ${n} file.`, skipped: (names) => `Để yên: ${names.join(", ")}.`, undone: (n) => `Đã trả lại ${n} file.`, busy: "Đang tìm", stop: "Dừng", stopped: "Bạn đã dừng, có thể còn nữa.", wrong: "Biểu thức này không dùng được.", count: (n, files) => `${n} chỗ trong ${files} file`, none: "Không thấy.", cut: "Còn nữa. Hãy tìm cụ thể hơn.", undo: "Trả lại như cũ", take: (name) => `Thay cả trong ${name}`,
  },
  keys: { title: "Bảng lệnh", find: "Tên lệnh hoặc tên file", none: "Không có gì tên như vậy.", see: (name) => `Xem ${name} hỏi gì`, no: (name) => `Từ chối ${name}`, once: (name) => `Cho ${name} chạy một lần`, resume: "Cho cả đội làm tiếp", pause: "Cho cả đội nghỉ", stop: "Dừng việc này", job: (text) => `Xem việc: ${text}`, problem: "Lỗi tiếp theo", saveAll: (n) => `Lưu ${n} file`, plain: "Chỉ làm việc: cất nông trại đi", play: "Mở lại nông trại" },
  alerts: { approval: "Có kế hoạch chờ bạn duyệt", ready: "Xong, chờ bạn nhận", failed: "Có việc bị hỏng", ask: "Có agent xin chạy lệnh" },
  settings: {
    title: "Cài đặt", noLimit: "Không giới hạn", spent: (usd) => `Đã tiêu ${usd}`, dayFailed: "Chưa lưu được mức tiền. Thử lại nhé.", find: "Tìm cài đặt", none: "Không có cài đặt nào tên như vậy.", names: { makers: "AI làm việc cho đội", text: "Cỡ chữ", code: "Cỡ chữ của code", tone: "Màu nền", trust: "Mức tự làm của đội", budget: "Mức tiền mỗi việc", day: "Mức tiền mọi việc trong 24 giờ", sound: "Tiếng roi", notify: "Thông báo", panes: "Cỡ các ô",
      crew: "Thành viên, model và skill", pace: "Làm cùng lúc", commands: (project) => `Lệnh và test của ${project}`, lang: "Ngôn ngữ", calm: "Đứng yên hết", guide: "Hướng dẫn việc đầu tiên", fun: "Nông trại, roi và các trò khác", people: "Hai nhân vật trên khung viết", whip: "Tự quất roi", lines: "Số dòng", saves: "Lưu file", wrap: "Dòng dài", tab: "Phím Tab", shell: "Terminal mở đầu tiên", history: "Số dòng nhớ lại", blink: "Con trỏ nhấp nháy", kinds: "Báo khi", carry: "Mang cài đặt đi", about: "Bản 3AM này", updates: "Mỗi ngày xem có bản mới không" }, tones: { night: "Đêm", black: "Đen" },
    next: "Áp dụng từ việc sau", notifyWhat: "Chỉ khi có việc xong, hỏng hoặc chờ bạn", noNotify: "Trình duyệt đang chặn thông báo. Hãy cho phép trang này trước.", off: "Tắt", on: "Bật", taken: (name) => `${name} là phím của trình duyệt hoặc để gõ chữ. Chọn phím khác.`, twice: (name, other) => `${name} đang dùng cho: ${other}.`,
    key: "Phím", keys: { palette: "bảng lệnh", board: "xem mọi việc và quay lại", problem: "lỗi tiếp theo", mine: "chỗ đang chờ bạn", search: "tìm", terminal: "terminal", settings: "cài đặt", definition: "tới chỗ định nghĩa", uses: "tìm nơi dùng" }, press: "Bấm một phím", back: "Về mặc định", moved: "đã đổi",
    groups: { ai: "AI và đội", rules: "Quyền của đội", look: "Giao diện", fun: "Cho vui", editor: "Viết code", terminal: "Terminal", news: "Thông báo", keys: "Phím tắt", about: "3AM" },
    crewWhat: "Thuê, đuổi, chọn model cho từng người", crewGo: "Mở trang cả đội", paceWhat: "Ít thì chậm hơn, nhưng hợp với API bị giới hạn", pace: { agents: "agent trong mỗi việc, từ việc sau", jobs: "việc" },
    calmWhat: "Tắt mọi chuyển động trong 3AM", funWhat: "Tắt thì đội còn là danh sách gọn, không còn trò nào", whipWhat: "Quất không tiếng", every: (seconds) => `${seconds} giây`, never: "Chỉ khi tôi bấm",
    saves: { hand: "Bấm Ctrl+S", soon: "Tự lưu" }, savesWhat: "Tự lưu: ngừng gõ một giây là lưu", wraps: { auto: "Chỉ file chữ", on: "Xuống dòng", off: "Để nguyên" }, tabs: { auto: "Theo file", "2": "2 dấu cách", "4": "4 dấu cách", "8": "8 dấu cách", tab: "Tab thật" },
    shellAuto: "Tự chọn", shellWhat: "Áp dụng từ terminal sau", historyWhat: "Nhiều dòng thì tốn bộ nhớ hơn", news: { approval: "có kế hoạch chờ duyệt", ask: "có người xin chạy lệnh", ready: "có việc xong", failed: "có việc hỏng" },
    updatesWhat: "Chỉ hỏi GitHub số của bản mới nhất, không gửi gì về bạn và không tự cài",
    carryWhat: "Không kèm key, luật và đội: những thứ đó ở lại máy này",
    rules: { test: "Lệnh chạy test", noTest: "Không tìm thấy, ví dụ npm test", save: "Lưu", saved: "Đã lưu. Áp dụng từ việc sau.", guide: (name) => `Đội đọc ${name} trước khi làm.`, noGuide: "Viết file AGENTS.md trong dự án để dặn đội bạn muốn làm kiểu gì.", how: "Mỗi dòng là phần đầu của một lệnh. Áp dụng từ việc sau.", broken: "Không xem được luật của dự án này. Có thể file trong thư mục của 3AM bị hỏng.", kinds: { run: ["Chạy luôn, khỏi hỏi", "Tính cả phần đi sau: npm run lint -- --fix", "npm run lint"], ask: ["Luôn hỏi tôi", "Kể cả khi đội được tự làm nhiều hơn", "npm install"], never: ["Cấm hẳn", "Mạnh hơn hai loại kia", "docker"], show: ["Được đọc file có key", "Khi đó hãng AI sẽ thấy key. Mỗi dòng một đường dẫn.", "config/.env.test"] } },
    about: { newer: "Bản mới", look: "Xem ngay", lookWhat: "Hỏi GitHub, không gửi gì về bạn.", looking: "Đang xem...", lookFailed: "GitHub không trả lời. Thử lại sau nhé.", newest: "Bạn đang dùng bản mới nhất.", noRelease: "Chưa có bản nào được phát hành.", get: (version) => `Đã có 3AM ${version}`, getWhat: "Mở trang tải về. Không có gì tự cài.", version: "Phiên bản", there: "đã có", missing: "chưa có", lock: "Agent", data: "Thư mục dữ liệu", copy: "Chép đường dẫn", copied: "Đã chép.", save: "Lưu ra file", load: "Lấy từ file", taken: "Đã dùng cài đặt trong file.", notOurs: "File này không phải cài đặt của 3AM.", reset: "Đặt lại tất cả", resetAsk: "Đưa mọi cài đặt về ban đầu?", resetWhat: "Cỡ chữ, màu, phím, chỗ viết code, terminal và các ô về như lúc đầu. AI đã nối, đội, luật, mức tiền trong 24 giờ và mẫu việc của bạn vẫn giữ nguyên.", no: "Thôi" },
  },
  preview: {
    title: (name) => `${name}: xem trước`, of: (path) => `Xem trước ${path}`, show: "Xem trước", noPicture: "Hiện chỉ xem trước được file chữ.", alone: "Chỉ một mình file này, không tải file nó gọi tới.", web: "Xem trang web", address: "Cổng hoặc địa chỉ, ví dụ 5173", go: "Mở", reload: "Tải lại",
    onlyLocal: "Chỉ mở được địa chỉ trên máy này, ví dụ localhost:5173.", notUs: "Đây là chính Floor Six. Hãy nhập cổng trang web của bạn.", demo: "Bản diễn thử không có trang web nào đang chạy. Cài về máy thì trang của bạn hiện ở đây.", how: "Chạy trang web trong terminal, ví dụ npm run dev. Địa chỉ của nó sẽ hiện ở trên. Trang được tách riêng: không cookie, không lưu dữ liệu, không gọi được Floor Six.",
  },
  makers: {
    title: "AI làm việc cho đội", none: "Chưa nối AI nào nên chưa ai làm được.", go: "Nối ngay", off: "chưa nối", on: "đã nối", inSafe: (safe) => `đã nối, key cất trong ${safe}`, inMemory: "đã nối tới khi tắt 3AM", lost: "key không được giữ lại, dán lại nhé",
    demo: "Đây là bản diễn thử, không có AI nào làm việc. Cài 3AM về máy thì nối Claude hoặc bất kỳ địa chỉ nào nói kiểu OpenAI ở đúng chỗ này.", install: "Cách cài 3AM", script: "Máy chủ này diễn theo kịch bản, không hỏi AI thật, nên không có gì để nối.",
    key: "Key", asBefore: "vẫn giữ key cũ", maybe: "không cần thì để trống", keep: (safe) => `Nhớ trong ${safe}`, keepRisk: "Test và script agent chạy có thể đọc được key ở đó. Không nhớ thì tắt 3AM là mất key, nhưng chúng không với tới được.", noSafe: "Key chỉ nằm trong bộ nhớ, lần sau mở lại phải dán lại.", connect: "Nối", save: "Lưu", drop: "Ngắt", claudeWhere: "Tạo key ở",
    own: "Địa chỉ riêng của bạn", address: "Địa chỉ", ownWhat: "API nào nói kiểu Chat Completions của OpenAI cũng được. Bắt đầu bằng https://, hoặc http:// nếu ở ngay máy này. Những gì agent đọc sẽ được gửi tới đó.", look: "Lấy danh sách model", model: "Model", add: "Thêm", type: "Tên model", pick: (n) => `Chọn trong ${n} model, hoặc gõ tên`, leave: "Bỏ ra",
    prices: { input: "$ đọc", output: "$ viết", cached: "$ đọc lại" }, priceWhat: "Đô la cho một triệu token, miễn phí thì ghi 0. Không biết thì để trống: khi đó việc có đặt mức tiền không dùng được model này.",
    try: "Thử", trying: "Đang hỏi…", tryWhat: "Hỏi một câu ngắn, tốn một chút xíu tiền.", works: "Chạy được, biết dùng công cụ", onlyTalks: "Có trả lời nhưng không biết dùng công cụ. Agent không làm việc với nó được.",
    errors: { badKey: "Key không được nhận, hoặc chưa có key.", offline: "Không thấy bên đó trả lời.", notFound: "Bên đó không có danh sách model. Tự gõ tên nhé.", badRequest: "Như vậy chưa được.", budget: "Hết tiền cho việc này rồi." },
  },
  away: { title: "Đội chưa làm được ở dự án này", what: "Xem file, viết code, terminal, test và git vẫn dùng như thường.", why: "Hiện agent chỉ làm trên bản tập, cho tới khi có người ngoài soát lại phần khóa agent." },
  practice: { title: "Thử trên dự án tập", what: "Một cửa hàng nhỏ tính sai tiền. 3AM chép ra bản mới, không đụng gì của bạn.", go: "Mở một bản tập", only: "Hiện đội chỉ làm trên bản tập, chưa làm trên thư mục này.", noGit: "Máy này chưa có Git, thiếu nó agent không làm việc được.", noNode: "Máy này chưa có Node.js. Dự án tập cần nó để chạy test.", get: "Tải về",
    old: (n) => `Dọn ${n} bản tập cũ`, oldAsk: (n) => `Dọn ${n} bản tập cũ?`, oldText: "Các bản này vào thùng rác của máy, cùng những gì đã sửa trong đó. Bản mở gần nhất và bản còn việc dở thì ở lại.", oldGo: "Bỏ vào thùng rác", oldLeft: (n) => `Còn ${n} bản chưa dọn được, vì chương trình khác đang mở.` },
  folders: { title: "Thư mục trên máy này", up: "Lên một cấp", open: (name) => `Mở ${name}`, none: "Trong này không có thư mục nào.", more: "Còn nữa. Gõ đường dẫn ở trên." },
  open: {
    title: "Mở dự án", path: "Thư mục trên máy, hoặc địa chỉ GitHub", go: "Mở", last: "Đã mở trước đây", first: "Chưa có dự án nào.", how: "Bấm vào thư mục của bạn ở dưới. Hoặc dán đường dẫn, hay địa chỉ GitHub để tải code về.",
    copy: "Tải về", into: (path) => `Sẽ tải vào ${path}. Muốn chỗ khác thì chọn ở dưới.`, copying: "Đang tải code về. Dự án lớn có thể mất vài phút.", begin: "Tạo git rồi mở",
    noGit: "Thư mục này chưa có git. Bạn vẫn viết code được, nhưng agent cần git để làm trên bản sao. Tạo git không đổi file nào của bạn.",
    anyway: "Vẫn mở", other: "Thư mục khác", what: "Mỗi agent sửa trên bản sao của mình. Kết quả chỉ vào file của bạn khi bạn nhận.", practice: "Hiện đội chỉ làm trên bản tập: phần khóa agent chưa được người ngoài soát lại.",
    alone: "Tự làm", aloneList: ["Đọc file trong dự án", "Sửa trên bản sao của mình", "Chạy test", "Xem trang mình làm, bằng trình duyệt trắng"], asks: "Bạn đồng ý mới làm", asksList: ["Chạy lệnh khác", "Cài phần mềm", "Ra internet"], never: "Máy chủ từ chối", neverList: ["Sửa file ngoài bản sao", "Lệnh như git push", "Mở file như .env"],
    server: "Máy chủ", version: "Phiên bản", address: "Địa chỉ", locked: "Hệ điều hành chỉ cho agent ghi trong bản sao của mình. Agent vẫn đọc được file của bạn. Lệnh được dặn đừng dùng mạng, nhưng mạng chưa bị chặn.", offline: "Hệ điều hành chỉ cho agent ghi trong bản sao của mình, và chặn mạng cho tới khi bạn đồng ý với một lệnh cần mạng. Thư mục nhà của bạn bị giấu, trừ chỗ để công cụ.", unlocked: "Agent chưa bị khóa trong bản sao.", local: "Chạy ngay trên máy này. Những gì agent đọc được gửi tới hãng AI.",
  },
};
