import { useDesk } from "@/dev/desk";
import type { KeyId } from "@/dev/keys";
import { hideSide, usePanes, usualPanes } from "@/dev/panes";
import { setSettings, useSettings } from "@/dev/settings";
import { isOver, openAsks } from "@/dev/store";
import type { AskAnswer, ControlAction } from "@/dev/wire";
import { approvePlan } from "../DevPlan/approve";
import { useSendNotes } from "../DevNote/DevNote";

/** `key` is one of ours, or the name of a key that belongs to the editor. */
export type Command = { id: string; label: string; more?: string; also?: string; key?: KeyId | (string & {}); run: () => void };

/** What can be done right now, the most pressing first. */
export function useCommands(): Command[] {
  const desk = useDesk();
  const { book, books, words, link, tell, ask, open, goTo, showDiff, pinned, problems, openNamed, docs } = desk;
  const { keys: say, agents: people, you } = words;
  const { hidden } = usePanes();
  const { fun } = useSettings();
  const { send } = useSendNotes();
  const all: Command[] = [];
  const add = (id: string, label: string, run: () => void, more: Partial<Command> = {}) => all.push({ id, label, run, ...more });
  const call = (path: string, body?: unknown) => void link.call("POST", path, body).catch(tell);
  const sure = async (title: string, text: string, label: string, then: () => void) => { if (await ask({ title, text, answers: [{ id: "no", label: words.middle.cancel }, { id: "yes", label, look: "danger" }] }) === "yes") then(); };
  if (book) {
    const at = `/jobs/${book.job.id}`;
    const { state } = book.job;
    const control = (action: ControlAction, agent: string | null) => call(`${at}/control`, { action, agent });
    for (const { id, agent, command } of openAsks(book)) {
      const name = book.agents.find((one) => one.id === agent)?.name ?? "";
      add(`show ${id}`, say.see(name), () => goTo("you"), { more: command });
      // A yes is asked for once more: this list is made for quick fingers.
      const answer = (answer: AskAnswer) => call(`/asks/${id}`, { answer });
      add(`no ${id}`, say.no(name), () => answer("no"), { more: command });
      add(`once ${id}`, say.once(name), () => void sure(say.once(name), command, words.allow.once, () => answer("once")), { more: command });
    }
    if (state === "approval") { add("approve", you.approve, () => void approvePlan(desk)); add("plan", you.planOpen, () => open("plan")); }
    if (state === "ready") { add("accept", you.accept, () => call(`${at}/accept`, { files: null })); }
    if (state === "accepted") add("undo", you.undo, () => call(`${at}/undo`));
    if (pinned.length) add("notes", words.notes.sendAll(pinned.length), () => void send(pinned));
    if (!isOver(book) && state !== "ready") {
      if (state === "paused") add("resume", say.resume, () => control("resume", null)); else if (state !== "approval") add("pause", say.pause, () => control("pause", null));
      add("stop", say.stop, () => void sure(people.stopAllAsk, people.stopAllText, people.stopAll, () => control("stop", null)));
      for (const { id, name, role, state } of book.agents) if (role !== "lead" && !["done", "stopped", "failed"].includes(state)) add(`stop ${id}`, people.stop(name), () => void sure(people.stopAsk(name), people.stopText, people.stopAll, () => control("stop", id)));
    }
    for (const { id, name } of book.agents) if (book.files[id]) add(`diff ${id}`, people.changes(name), () => showDiff(id));
    add("papers", words.papers.title, () => open("papers"), { more: book.job.text });
    add("film", words.film.open, () => open("film"), { more: book.job.text });
  }
  if (!book || isOver(book)) add("brief", words.brief.title, () => goTo("you"));
  for (const one of books) if (one !== book) add(`job ${one.job.id}`, say.job(one.job.text), () => desk.chooseJob(one.job.id), { more: you.states[one.job.state] });
  add("board", words.board.title, () => open("board"), { key: "board" });
  add("search", words.search.title, () => open("search"), { key: "search" });
  if (!desk.demo && desk.code.spot) { add("definition", words.code.definition, () => desk.where("definition"), { key: "definition" }); add("uses", words.code.uses, () => desk.where("uses"), { key: "uses" }); }
  add("git", "Git", () => goTo("git"), { also: "commit branch" });
  add("terminal", words.terminal.title, () => goTo("terminal"), { key: "terminal" });
  add("files", words.tree.title, () => goTo("files"));
  add("team", people.title, () => goTo("team"));
  add("runs", words.output.title, () => goTo("runs"));
  add("problems", words.problems.title, () => goTo("problems"));
  if (problems[0]) add("problem", say.problem, () => openNamed(problems[0].path, { line: problems[0].line, column: problems[0].column ?? undefined }), { key: "problem", more: problems[0].text });
  add("web", words.preview.web, () => open("web"));
  add("settings", words.settings.title, () => open("settings"));
  if (docs.dirty().length) add("save", say.saveAll(docs.dirty().length), () => { for (const path of docs.dirty()) void docs.save(path).catch(tell); });
  for (const id of ["left", "below", "right"] as const) add(`side ${id}`, words.status.side(words.panes.names[id], hidden.includes(id)), () => hideSide(id));
  add("usual", words.panes.reset, usualPanes);
  add("fun", fun ? say.plain : say.play, () => setSettings({ fun: !fun }), { also: words.settings.names.fun });
  return all;
}
