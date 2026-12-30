import type { Book } from "./store.ts";
import type { Mate } from "./wire.ts";

/** What a job may cost before it is handed out. `low` and `high` are the cheapest and the dearest of `jobs` that went before. */
export type Guess = { jobs: number; low: number; usual: number; high: number };

const FEWEST = 3, LATEST = 10;

/**
 * Nobody can know what a job costs before it is done, so this only says what the last ones did cost. Jobs with a model
 * that is not in the team any more do not count, nor do those that never came to a result or that nobody knows the
 * price of. With too few of them there is no guess at all.
 */
export function guessOf(books: Book[], mates: Mate[]): Guess | null {
  const models = new Set(mates.map(({ model }) => model));
  const paid = books
    .filter(({ job, agents }) => ["ready", "accepted"].includes(job.state) && agents.length > 0 && agents.every(({ model }) => models.has(model)))
    .flatMap(({ job }) => (job.spend.usd ? [job.spend.usd] : []))
    .slice(-LATEST).sort((one, two) => one - two);
  if (paid.length < FEWEST) return null;
  const half = paid.length / 2;
  return { jobs: paid.length, low: paid[0], usual: (paid[Math.ceil(half) - 1] + paid[Math.floor(half)]) / 2, high: paid[paid.length - 1] };
}
