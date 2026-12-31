import { faceOf, inkOf } from "@/dev/faces";
import type { Book } from "@/dev/store";
import type { Agent } from "@/dev/wire";
import { outfitOf, type Wardrobe } from "@/dev/clothes";
import type { Hand } from "./draw";

/** How far the work of somebody is: 0 sown, 1 begun, 2 handed in, 3 checked, 4 in the result, 5 taken by the person. */
export function ripeOf(book: Book, agent: Agent): number {
  if (book.job.state === "accepted") return 5;
  if (book.job.state === "ready") return 4;
  const parts = book.plan?.parts ?? [], mine = parts.find(({ id }) => id === agent.part) ?? parts.find((part) => part.agent === agent.id);
  const passed = (id: string) => book.reviews.filter(({ part }) => part === id).sort((a, b) => b.round - a.round)[0]?.passed ?? false;
  const merged = (id: string) => book.merges.some(({ part, state }) => part === id && state === "clean");
  if (mine) return merged(mine.id) ? 4 : passed(mine.id) ? 3 : book.files[agent.id] ? 2 : agent.state === "working" ? 1 : 0;
  // Who leads or checks has no part, so theirs grows with the parts of the others.
  const [share, begun] = agent.role === "checker" ? [parts.filter(({ id }) => passed(id)).length, book.reviews.length > 0] : [parts.filter(({ id }) => merged(id)).length, parts.length > 0];
  return parts.length && share === parts.length ? 3 : share ? 2 : begun || agent.state === "working" ? 1 : 0;
}

/** Whether the last word about their work was a bad one. */
export function redOf(book: Book, agent: Agent): boolean {
  if (["ready", "accepted"].includes(book.job.state) || agent.state === "done") return false;
  // Before anybody changed something the tests may well fail: that is why there is a job.
  if (agent.role === "lead" && !book.merges.length) return false;
  const test = book.runs.filter((run) => run.agent === agent.id && run.test && run.state !== "running").at(-1);
  const part = book.plan?.parts.find((one) => one.agent === agent.id)?.id;
  const review = book.reviews.filter((one) => one.part === part).sort((a, b) => b.round - a.round)[0];
  return test?.state === "failed" || (review !== undefined && !review.passed && (book.files[agent.id]?.version ?? 0) <= review.round);
}

/** `items` are the ids of the skills that somebody carries. Without a job, or without a part in it, there is nothing to do. */
export const handsOf = (book: Book | null, crew: Agent[], items: (id: string) => string[], looks: { fun: boolean; clothes: Wardrobe }): Hand[] => crew.map((agent) => {
  const at = book?.agents.some(({ id }) => id === agent.id) ? book : null;
  return { id: agent.id, face: faceOf(agent), ink: inkOf(agent), items: items(agent.id), outfit: outfitOf(looks, agent.id), state: at ? agent.state : "idle", ripe: at ? ripeOf(at, agent) : 0, red: at ? redOf(at, agent) : false };
});
