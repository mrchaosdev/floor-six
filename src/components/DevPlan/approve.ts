import type { Desk } from "@/dev/desk";
import { DevError } from "@/dev/client";

/** Jobs whose yes is on its way. */
const going = new Set<string>();

/** Lets the team start, with the plan as it stands on the screen. */
export async function approvePlan({ book, draft, setDraft, link, tell, say, words, open }: Desk) {
  if (!book?.plan || going.has(book.job.id)) return;
  going.add(book.job.id);
  try {
    await link.call("POST", `/jobs/${book.job.id}/approve`, { plan: draft ?? book.plan });
    setDraft(null);
  } catch (error) {
    if (!(error instanceof DevError) || error.code !== "changed") return tell(error);
    setDraft(null);
    open("plan");
    say(words.plan.newer);
  } finally { going.delete(book.job.id); }
}
