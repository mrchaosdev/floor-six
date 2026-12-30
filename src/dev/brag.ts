import type { Book } from "./store.ts";

/** What a finished job can be proud of, in numbers only: no code, no names of files or of the project, and not what was asked for. */
export type Brag = { hands: number; minutes: number; files: number; added: number; removed: number; back: number; red: number; usd: number | null };

export function bragOf(book: Book): Brag {
  const start = book.log[0]?.at ?? 0;
  const end = book.log.findLast(({ body }) => body.kind === "job" && body.job.state === "ready")?.at ?? book.log.at(-1)?.at ?? start;
  // Two agents may have been in one file.
  const wrote = Object.values(book.files).flatMap(({ files }) => files);
  return {
    hands: book.agents.length,
    minutes: Math.max(1, Math.round((end - start) / 60_000)),
    files: new Set(wrote.map(({ path }) => path)).size,
    added: wrote.reduce((sum, file) => sum + file.added, 0),
    removed: wrote.reduce((sum, file) => sum + file.removed, 0),
    back: book.reviews.filter(({ passed }) => !passed).length,
    red: book.runs.filter(({ test, state, agent }) => test && state === "failed" && agent).length,
    usd: book.job.spend.usd,
  };
}
