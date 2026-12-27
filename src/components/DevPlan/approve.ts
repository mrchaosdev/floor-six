import type { Desk } from "@/dev/desk";
import { DevError } from "@/dev/client";

/** Lets the team start, with the plan as it stands on the screen. */
export async function approvePlan({ book, draft, setDraft, link, tell, say, words, open }: Desk) {
  if (!book?.plan) return;
  try {
    await link.call("POST", `/jobs/${book.job.id}/approve`, { plan: draft ?? book.plan });
    setDraft(null);
  } catch (error) {
    if (!(error instanceof DevError) || error.code !== "changed") return tell(error);
    setDraft(null);
    open("plan");
    say(words.plan.newer);
  }
}
