import type { Look } from "./looks";
import { speech } from "./speech";
import type { LibraryKind } from "../team/library/match";
import { named } from "../team/staff";

/** What the work section says. Written for someone who has never heard of agents, so no trade words until the details are opened. */
export type Workspace = {
  /** What happens at each step, for the first visit. */
  how: [string, string, string];
  section: string; title: string; intro: string; go: string;
  question: string; give: string; type: string; orTry: string; allJobs: string; /** Who you are, in the order of ROLES. */ who: string; roles: string[]; code: string; teach: string; /** The kinds of life the jobs belong to. What is in each is in examples.ts. */ groups: string[]; ideas: string[]; /** The kind of each idea, for its sign. The test holds them against each other. */ ideaKinds: LibraryKind[]; demoFree: string; liveCosts: string; live: string; script: string; connect: string;
  asks: (who: string) => string; reply: (who: string) => string; send: string;
  playing: string;
  open: string; openDone: (done: number, all: number) => string; openAsked: string; past: string; openReal: string; onward: string; drop: string;
  steps: [string, string, string]; now: string[]; stop: string; full: string; leave: string;
  approve: (who: string, parts: number) => string; ok: string; orChange: string; change: string;
  working: string; queued: (who: string) => string; waitsFor: (who: string) => string; checking: (who: string) => string; fixing: string; done: string;
  free: string; off: string; standby: string; notYet: string; splitting: string; yourYes: string; teamWait: string; handed: string; stuck: string; stuckTitle: string; stuckHint: string; team: string;
  ready: string; another: string; room: string; result: string;
  details: string; hide: string; views: string; chat: string; chatWhy: string; files: string; filesWhy: string; map: string; mapWhy: string; board: string; boardWhy: string; log: string; logWhy: string; cost: string; costWhy: string;
};

export const workspace = (look: Look): Workspace => {
  const { id, lang, ui } = look;
  const own = { ...speech(lang).workspace, ...look.desk };
  // The yard and the night keep their own jokes in the title and the first lines.
  return named(id === "office" ? own : { ...own, title: ui.title, intro: ui.intro });
};
