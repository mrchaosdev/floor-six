import type { ErrorCode } from "./wire";

/** What one button can do about a problem. */
export const FIXES = ["again", "settings", "git", "init", "files", "terminal", "you", "retry", "reload"] as const;
export type FixId = (typeof FIXES)[number];

/** The server puts what the maker said in brackets behind its own sentence. */
export const bare = (message: string) => message.replace(/ \([\s\S]*\)$/, "");

/** Sentences of the server that say more than their code. */
const BY_WORDS: Record<string, FixId> = {
  "It did the same thing over and over, so it was stopped.": "again",
  "It took too many steps without getting done.": "again",
  "The agent finished without an answer.": "again",
  "No part of the job was finished.": "again",
  "The maker did not answer in time.": "again",
  "The maker did not answer.": "again",
  "The maker is too busy at the moment.": "again",
  "It ended without handing in anything.": "settings",
  "The model did not want to do this.": "settings",
  "The key may not use this model.": "settings",
  "No model is connected yet. Connect one in the settings.": "settings",
};
const BY_CODE: Partial<Record<ErrorCode, FixId>> = {
  badKey: "settings", budget: "settings", gitRefused: "git", noGit: "init", notFound: "files", notAllowed: "terminal", notNow: "you", offline: "retry", badRequest: "reload", internal: "reload",
};
/** Those who only have a page, and no project yet. */
const ANYWHERE: FixId[] = ["retry", "reload"];
/** What an agent ran into is not mended by a new page. */
const IN_JOB: FixId[] = ["again", "settings", "git"];

/** The button for something that went wrong on the page. Nothing when the person has to choose, such as another name. */
export function fixOf({ code, message }: { code?: ErrorCode; message?: string }, project = true): FixId | null {
  const fix = (message && BY_WORDS[message]) || (code && BY_CODE[code]) || null;
  // Without a job at hand there is nothing to hand out again.
  if (!fix || fix === "again") return null;
  return project || ANYWHERE.includes(fix) ? fix : null;
}

/** The button for what stopped an agent. A job is handed out again only when it is over, and never by itself: the words go back into the box. */
export function fixOfTrouble({ code, message }: { code: ErrorCode; message: string }, over: boolean): FixId | null {
  const found = BY_WORDS[bare(message)] ?? BY_CODE[code], fix = found && IN_JOB.includes(found) ? found : "again";
  return fix === "again" && !over ? null : fix;
}
