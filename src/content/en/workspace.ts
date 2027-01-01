import type { Workspace } from "../workspace";
import { JOBS } from "../job-addresses";

export const workspace: Workspace = {
  how: ["Say what you need in your own words, or press an example.", "{lead} shows who does what. Nothing starts before you say yes.", "The parts are checked and put together. Print it, change it or take it along."],
  section: "Work", title: "One job, six helpers", intro: "Say what you need. {lead} splits the work, the team does it, and you get one result.", go: "Start working",
  question: "What should the team do?", give: "Give the job", type: "Type it in your own words", orTry: "Or try one of these", allJobs: `See all ${JOBS} jobs`, who: "Who are you?", roles: ["Student", "Shop owner", "Office worker", "Teacher", "Developer", "Running a home"], code: "Go to the 3AM desk", teach: "Make a link for your class", groups: ["Learning", "Home", "Selling", "Office", "Trips and parties"], ideas: ["Plan a birthday for 20 people with $300", "A trip to Rome for 2, 4 days, $900", "Find a job as an office assistant", "Buy a laptop under $700", "Study for a driving test in 3 weeks"], ideaKinds: ["party", "trip", "cv", "buy", "study"], demoFree: "This is a free demo. No key needed.", liveCosts: "Real AI is on. Every job costs you money.", live: "Real AI", script: "Free demo", connect: "Connect your API",
  asks: (who) => `${who} asks you`, reply: (who) => `Answer ${who}`, send: "Send",
  open: "You left this unfinished", openDone: (done, all) => `${done} of ${all} parts are done`, past: "Jobs you did", openAsked: "Waiting for your approval", openReal: "It uses real AI. Connect your API again to go on.", onward: "Continue", drop: "Drop it",
  playing: "Playing an example by itself. Press here to give your own job.",
  steps: ["Give the job", "You approve", "Get the result"], now: [
    "{lead} cuts the job into parts that do not overlap. Each part gets one owner and a goal someone else can check.",
    "Look at the split before anyone starts. Changing the plan now is cheap, changing finished files is not.",
    "Parts that need nothing from each other run at the same time. This is where a team saves time.",
    "{review} did not make the work, so they read it with fresh eyes. Mistakes go back to the one who made them.",
    "{lead} gets the finished files, not the talk around them, and makes one result.",
    "Read the list of things to check yourself. The team drafts, you decide.",
  ], stop: "Cancel job", full: "Fill the screen", leave: "Leave full screen",
  approve: (who, parts) => `${who} split the job into ${parts === 1 ? "1 part" : `${parts} parts`}. Does that look right?`, ok: "Looks good, start", orChange: "Want it different? Type it here", change: "Want to change something?",
  working: "working", queued: (who) => `waiting for ${who} to check`, waitsFor: (who) => `waiting for ${who}`, checking: (who) => `${who} is checking`, fixing: "fixing it", done: "done",
  free: "free", off: "day off", standby: "ready", notYet: "not started", splitting: "splitting the job", yourYes: "waiting for you", teamWait: "waiting for the team", handed: "done", stuck: "stuck", stuckTitle: "Stuck for a moment", stuckHint: "Finished parts are kept.", team: "Who is doing what",
  ready: "Done! Here is your result", another: "Give another job", room: "See the office", result: "See the result",
  details: "Show details", hide: "Hide details", views: "Details", chat: "Chat", chatWhy: "everything that was said", files: "Files", filesWhy: "each part as it is made", map: "Map", mapWhy: "who needs whose file", board: "Task board", boardWhy: "change the model for each part", log: "Log", logWhy: "every command that ran", cost: "Cost", costWhy: "how much money",
};
