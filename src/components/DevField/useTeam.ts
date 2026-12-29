import { useMemo } from "react";
import { starters } from "@/content/dev-crew";
import { useDesk } from "@/dev/desk";
import { isOver, type Book } from "@/dev/store";
import type { Skill } from "@/dev/wire";

export const isGoing = (book: Book | null): book is Book => Boolean(book && !isOver(book) && book.job.state !== "ready");

/** What the field and the page of the team both need: every skill there is, and the way to send somebody home. */
export function useTeam() {
  const { book, words, lang, ask, crew: { crew, change } } = useDesk();
  const { crew: say } = words;
  const skills = useMemo((): Skill[] => { const kept = crew?.skills ?? [], first = starters(lang); return [...first.map((one) => kept.find(({ id }) => id === one.id) ?? one), ...kept.filter(({ id }) => !first.some((one) => one.id === id))]; }, [crew, lang]);
  /** Why somebody has to stay, if they have to. */
  const stays = (id: string): string | null => {
    // A plan that waits for a yes counts on everybody in it.
    if (book?.job.state === "approval" && book.plan?.parts.some((part) => part.agent === id)) return say.busy;
    return (crew?.mates.filter(({ role }) => role === "coder").length ?? 0) < 2 ? say.last : null;
  };
  const isAtWork = (id: string) => isGoing(book) && book.agents.some((agent) => agent.id === id && !["done", "stopped", "failed"].includes(agent.state));
  const fire = async (id: string, name: string) => {
    if (await ask({ title: say.fireAsk(name), text: isAtWork(id) ? say.fireLater : say.fireText, answers: [{ id: "no", label: words.middle.cancel }, { id: "yes", label: say.fire, look: "danger" }] }) !== "yes") return false;
    change((old) => ({ ...old, mates: old.mates.filter((mate) => mate.id !== id) }));
    return true;
  };
  return { skills, stays, fire };
}
