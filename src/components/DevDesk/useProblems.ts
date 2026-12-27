import { useMemo, useRef } from "react";
import { problemsIn, type Problem } from "@/dev/problems";
import type { Book } from "@/dev/store";

/** Reading long output again costs time, and most of it is the same as a moment ago. */
const read = (kept: Map<string, { text: string; found: ReturnType<typeof problemsIn> }>, key: string, text: string) => {
  const old = kept.get(key);
  if (old?.text === text) return old.found;
  const found = problemsIn(text.slice(-400_000));
  kept.set(key, { text, found });
  return found;
};

/** What went wrong and is not put right yet: from the last time each command ran, from the terminals, and from whoever checks. */
export function useProblems(book: Book | null, heard: Record<string, string>, called: (agent: string | null) => string): Problem[] {
  const kept = useRef(new Map<string, { text: string; found: ReturnType<typeof problemsIn> }>());
  const runs = book?.runs, reviews = book?.reviews, state = book?.job.state;
  return useMemo(() => {
    // Once everything is put together the last run counts, whoever ran it. What was red in one copy before that is over.
    const last = new Map((state === "accepted" ? [] : runs ?? []).filter(({ state }) => state !== "running").map((run) => [state === "ready" ? run.command : `${run.agent} ${run.command}`, run]));
    const all: Problem[] = [
      ...(state === "accepted" ? [] : reviews ?? []).filter(({ part, passed, round }) => !passed && !reviews!.some((one) => one.part === part && one.round > round)).flatMap(({ notes }) => notes.flatMap(({ path, line, text }): Problem[] => (path ? [{ path, line: line ?? 1, column: null, text, level: "error", from: called("bom") }] : []))),
      ...Object.entries(heard).flatMap(([id, text]) => read(kept.current, id, text).map((one): Problem => ({ ...one, from: "terminal" }))),
      ...[...last.values()].flatMap((run) => read(kept.current, `${book!.job.id} ${run.id}`, run.text).map((one): Problem => ({ ...one, from: `${called(run.agent)}, ${run.command}` }))),
    ];
    return all.sort((a, b) => Number(b.level === "error") - Number(a.level === "error"));
  }, [runs, reviews, state, heard]);
}

/** Addresses on this computer in what programs print, such as `http://localhost:5173/`. */
export const addressesIn = (texts: string[]) => [...new Set(texts.flatMap((text) => [...text.slice(-50_000).matchAll(/https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/[\w./-]*)?/g)].map(([address]) => (/:\d+$/.test(address) ? `${address}/` : address))))].slice(-4);
