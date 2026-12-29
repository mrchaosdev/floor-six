import { openAsks, type Book } from "./store.ts";

/** The way of every job: hand it out, approve the plan, the team works, take the result, commit it. */
export const STAGES = ["give", "approve", "work", "take", "commit"] as const;
export type Stage = (typeof STAGES)[number];
export type StageWord = "write" | "again" | "plans" | "plan" | "works" | "asks" | "rests" | "merges" | "ready" | "commit" | "stopped" | "failed";
/** Where a job is, what to say about it, and whether the person has to do something now. */
export type Now = { at: Stage; word: StageWord; yours: boolean };

/** `dirty` says whether something in the project is not committed yet. */
export function stageOf(book: Book | null, dirty: boolean): Now {
  if (!book) return { at: "give", word: "write", yours: true };
  if (openAsks(book).length) return { at: "work", word: "asks", yours: true };
  switch (book.job.state) {
    case "planning": return { at: "approve", word: "plans", yours: false };
    case "approval": return { at: "approve", word: "plan", yours: true };
    case "working": return { at: "work", word: "works", yours: false };
    case "paused": return { at: "work", word: "rests", yours: true };
    case "merging": return { at: "work", word: "merges", yours: false };
    case "ready": return { at: "take", word: "ready", yours: true };
    case "accepted": return dirty ? { at: "commit", word: "commit", yours: true } : { at: "give", word: "again", yours: true };
    case "stopped": return { at: "give", word: "stopped", yours: true };
    case "failed": return { at: "give", word: "failed", yours: true };
  }
}

/** The words of a job as the one line that a commit begins with. */
export const lineFor = (text: string) => { const line = text.trim().split("\n")[0].trim(); return line.length > 72 ? `${line.slice(0, 71).trimEnd()}…` : line; };
