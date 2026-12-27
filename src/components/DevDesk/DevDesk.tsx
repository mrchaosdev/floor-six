import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Bot, Files, FileCode2, Hand, SquareTerminal, X } from "lucide-react";
import { devWords, firstDevLang, keepDevLang } from "@/content/dev";
import type { Look } from "@/content/looks";
import { cn } from "@/lib/cn";
import { DevError, errorOf } from "@/dev/client";
import { DeskContext, type Desk, type Question } from "@/dev/desk";
import { goDemo, openSession } from "@/dev/session";
import { isOver, openAsks } from "@/dev/store";
import { EMPTY, closeTab, comparedOf, dropTabs, fileOf, openTab, readLayout, renameTabs, split, type Layout, type TabId } from "@/dev/tabs";
import { nameOf } from "@/dev/tree";
import type { Found, Plan, Project } from "@/dev/wire";
import type { Director } from "@/team/director";
import type { Lang } from "@/team/jobs";
import { DevAgents } from "../DevAgents";
import { DevAsk } from "../DevAsk";
import { DevLog } from "../DevLog";
import { DevOpen } from "../DevOpen";
import { DevOutput } from "../DevOutput";
import { DevScene } from "../DevScene";
import { DevTabs } from "../DevTabs";
import { DevTop } from "../DevTop";
import { DevTree } from "../DevTree";
import { DevYou } from "../DevYou";
import { CSS } from "./css";

const DevTerminal = lazy(() => import("../DevTerminal/DevTerminal"));

const PANELS = [["team", Bot], ["files", Files], ["code", FileCode2], ["you", Hand], ["terminal", SquareTerminal]] as const;
type Panel = (typeof PANELS)[number][0];
const LAST = "floor-six-dev-project";
const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };

/** The tabs of last time. A plan is only there with a job. */
function firstLayout(text: string | null, jobs: boolean) {
  const layout = readLayout(text);
  const left = layout && !jobs ? dropTabs(layout, (id) => id === "plan" || id === "diff") : layout;
  return left?.groups.some(({ tabs }) => tabs.length) ? left : null;
}

/** The desk of the developer mode. It fills the window. */
export function DevDesk({ director, look }: { director: Director; look: Look }) {
  const [lang, setLang] = useState<Lang>(firstDevLang);
  const [session] = useState(() => openSession(lang));
  const words = useMemo(() => devWords(lang), [lang]);
  const { data, line } = useSyncExternalStore(session.store.subscribe, session.store.get);
  const [chosen, setChosen] = useState<Project | null>(null);
  const [error, setError] = useState<{ what: string; how: string; detail: string | null } | null>(null);

  useEffect(() => { session.server?.speak(lang); }, [lang, session]);
  const tell = useCallback((problem: unknown) => { const { code, detail } = errorOf(problem) as DevError; const [what, how] = words.errors[code] ?? words.errors.internal; setError({ what, how, detail }); }, [words]);
  const say = useCallback((what: string) => setError({ what, how: "", detail: null }), []);

  // The project you were in last time, or the only one the demo has.
  useEffect(() => { if (!chosen) { const id = session.server ? data.projects[0]?.id : kept(LAST); const found = data.projects.find((one) => one.id === id || one.path === id); if (found) setChosen(found); } }, [data.projects, chosen, session]);
  const open = (project: Project) => { keep(LAST, project.path); setChosen(project); };
  // The newest word about it wins.
  const project = chosen ? data.projects.find(({ id }) => id === chosen.id) ?? chosen : null;
  const [jobId, setJobId] = useState<string | null>(null);
  const books = data.jobs.filter(({ job }) => job.project === project?.id);
  const book = books.find(({ job }) => job.id === jobId) ?? books.at(-1) ?? null;
  useEffect(() => { setJobId(null); }, [books.length]);

  return (
    <div lang={lang} className="dev-desk flex h-dvh flex-col overflow-hidden bg-[var(--t0)] text-[var(--t4)]">
      <style>{CSS}</style>
      <DevTop director={director} look={look} lang={lang} words={words} store={session.store} project={project} book={book} onLang={() => { const next = lang === "vi" ? "en" : "vi"; keepDevLang(next); setLang(next); }} />
      {line.state === "no" ? (
        <main className="dev-desk-refused grid flex-1 place-content-center justify-items-center gap-2 p-6 text-center"><h2 className="text-lg font-semibold text-white">{words.errors[line.error.code][0]}</h2><p>{words.errors[line.error.code][1]}</p><button type="button" onClick={goDemo} className="soft mt-2">{words.top.toDemo}</button></main>
      ) : project ? <Work key={project.id} {...{ director, lang, words, session, project, book, books, setJobId, tell, say }} /> : session.server ? null : <DevOpen words={words} link={session.link} known={data.projects} onOpen={open} onError={tell} />}
      {error ? (
        <div role="alert" className="dev-desk-error fixed right-3 bottom-3 z-50 flex w-[min(24rem,calc(100vw-1.5rem))] items-start gap-2 border border-[var(--red)] bg-[var(--t1)] p-3 shadow-xl max-lg:bottom-16">
          <div className="dev-desk-why min-w-0 flex-1"><p className="font-semibold text-white">{error.what}</p><p>{error.how}</p>{error.detail ? <pre className="code mt-1 max-h-32 overflow-auto text-[12px] whitespace-pre-wrap text-[var(--dim)]">{error.detail}</pre> : null}</div>
          <button type="button" onClick={() => setError(null)} aria-label={words.dismiss} title={words.dismiss} className="icon -mt-1 -mr-1"><X size={14} /></button>
        </div>
      ) : null}
    </div>
  );
}

type Work = Pick<Desk, "lang" | "words" | "project" | "book" | "tell" | "say"> & { director: Director; session: ReturnType<typeof openSession>; books: Desk["book"][]; setJobId: (id: string) => void };

/** Everything about one project. */
function Work({ director, lang, words, session, project, book, books, setJobId, tell, say }: Work) {
  const { docs, tree } = session.room(project.id);
  const memory = `floor-six-dev-tabs:${project.path}`;
  const [layout, setLayout] = useState<Layout>(() => firstLayout(kept(memory), !session.server || session.store.get().data.jobs.length > 0) ?? (session.server ? openTab(openTab(EMPTY, "file:src/cart.js"), "file:README.md", { quiet: true }) : EMPTY));
  useEffect(() => keep(memory, JSON.stringify(layout)), [memory, layout]);
  const [panel, setPanel] = useState<Panel>("code");
  const [below, setBelow] = useState<"runs" | "log">("log");
  const [target, setTarget] = useState<Desk["target"]>(null);
  const [question, setQuestion] = useState<{ asked: Question; done: (id: string | null) => void } | null>(null);
  const [draft, setDraft] = useState<Plan | null>(null);
  const [whose, setWhose] = useState<string | null>(null);

  const ask = useCallback((asked: Question) => new Promise<string | null>((done) => setQuestion((old) => { old?.done(null); return { asked, done }; })), []);
  const show = useCallback<Desk["open"]>((tab, options) => { setLayout((old) => openTab(old, tab, options)); if (!options?.quiet) setPanel("code"); }, []);
  const openFile = useCallback<Desk["openFile"]>((path, place) => { if (place) setTarget((old) => ({ path, place, turn: (old?.turn ?? 0) + 1 })); show(`file:${path}`); }, [show]);

  const desk: Desk = {
    lang, words, link: session.link, store: session.store, project, docs, tree, book, target, draft, setDraft, whose, tell, say, ask, open: show, openFile,
    async openNamed(name, place) {
      const inside = name.replace(`${project.path.replaceAll("\\", "/").replace(/\/$/, "")}/`, "");
      try {
        const { paths } = await session.link.call<Found>("GET", `/projects/${project.id}/find?q=${encodeURIComponent(nameOf(inside))}`);
        // A program may stand in another folder than we do, so the end of the path decides.
        const path = paths.find((one) => one === inside) ?? paths.filter((one) => one.endsWith(`/${inside}`) || inside.endsWith(`/${one}`)).sort((a, b) => a.length - b.length)[0];
        if (path) openFile(path, place); else say(words.noFile(name));
      } catch (error) { tell(error); }
    },
    showDiff(agent) { setWhose(agent); show("diff"); },
    moved(from, to) { docs.moved(from, to); setLayout((old) => renameTabs(old, from, to)); },
    trashed(path) { const gone = (one: string | null) => Boolean(one && (one === path || one.startsWith(`${path}/`))); setLayout((old) => { for (const { tabs } of old.groups) for (const id of tabs) { const file = fileOf(id); if (file && gone(file)) queueMicrotask(() => docs.close(file)); } return dropTabs(old, (id) => gone(fileOf(id))); }); },
  };

  const close = async (group: number, id: TabId) => {
    const path = fileOf(id);
    const twice = layout.groups.filter(({ tabs }) => tabs.includes(id)).length > 1;
    if (path && !twice && docs.get(path)?.dirty) {
      const { middle } = words;
      const answer = await ask({ title: middle.closeAsk(nameOf(path)), text: middle.closeText, answers: [{ id: "no", label: middle.cancel }, { id: "drop", label: middle.drop }, { id: "save", label: middle.save, look: "main" }] });
      if (answer !== "drop" && answer !== "save") return;
      try { if (answer === "save" && !(await docs.save(path))) return; } catch (error) { return tell(error); }
    }
    setLayout((old) => closeTab(old, group, id));
    // The editor puts its things away first.
    if (path && !twice) setTimeout(() => docs.close(path), 0);
  };

  // The plan and the changes come up by themselves when it is their turn, once.
  const state = book && `${book.job.id}:${book.job.state}`;
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (state === before.current) return;
    const first = before.current === null;
    before.current = state;
    if (book?.job.state === "approval") { setDraft(null); show("plan", { quiet: first || docs.dirty().length > 0 }); setBelow("log"); }
    if (book?.job.state === "ready") { setWhose(null); show("diff", { quiet: first || docs.dirty().length > 0 }); }
    if (book?.job.state === "approval" || book?.job.state === "ready") setPanel("you");
  }, [state]);
  useEffect(() => { setDraft(null); }, [book?.plan]);

  // An empty desk starts with what the project says about itself.
  const files = useSyncExternalStore(tree.subscribe, tree.get);
  const [greeted, setGreeted] = useState(() => layout.groups.some(({ tabs }) => tabs.length));
  useEffect(() => {
    if (greeted || !files.ready) return;
    setGreeted(true);
    const readme = files.rows.find(({ entry }) => /^readme(\.|$)/i.test(entry.name) && entry.kind === "file");
    if (readme) setLayout((old) => (old.groups.some(({ tabs }) => tabs.length) ? old : openTab(old, `file:${readme.entry.path}`)));
  }, [files, greeted]);
  // Once it is settled whose version stays, there is nothing left to compare.
  const settled = useSyncExternalStore(docs.subscribe, () => layout.groups.flatMap(({ tabs }) => tabs).filter((id) => { const path = comparedOf(id); return path && !docs.get(path)?.clash; }).join("\n"));
  useEffect(() => { if (settled) setLayout((old) => dropTabs(old, (id) => settled.split("\n").includes(id))); }, [settled]);

  const here = layout.groups[layout.on]?.at ?? null;
  const file = here && fileOf(here);
  useEffect(() => {
    const save = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s") { event.preventDefault(); if (file) void docs.save(file).catch(tell); } };
    const stay = (event: BeforeUnloadEvent) => { if (docs.dirty().length) event.preventDefault(); };
    window.addEventListener("keydown", save);
    window.addEventListener("beforeunload", stay);
    return () => { window.removeEventListener("keydown", save); window.removeEventListener("beforeunload", stay); };
  }, [file, docs, tell]);

  const waiting = !book || isOver(book) ? 0 : openAsks(book).length + (["approval", "ready"].includes(book.job.state) ? 1 : 0);
  const only = (...names: Panel[]) => (names.includes(panel) ? "" : "max-lg:hidden");
  const heads = (now: "runs" | "log") => (
    <>
      <h2 className="mr-auto hidden min-[106.25rem]:block">{now === "runs" ? words.output.title : words.log.title}</h2>
      <span role="group" className="flex gap-3 min-[106.25rem]:hidden">{(["log", "runs"] as const).map((id) => <button key={id} type="button" aria-pressed={now === id} onClick={() => setBelow(id)} className={cn("h-[30px] border-b-2 pointer-coarse:h-11", now === id ? "border-[var(--sun)]" : "border-transparent font-normal text-[var(--dim)] hover:text-white")}>{id === "runs" ? words.output.title : words.log.title}</button>)}</span>
    </>
  );

  return (
    <DeskContext.Provider value={desk}>
      <main className="dev-desk-work grid min-h-0 flex-1 max-lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[clamp(14.5rem,16vw,22rem)_minmax(0,1fr)_clamp(18rem,21vw,28rem)] lg:grid-rows-[minmax(0,1fr)_clamp(11.5rem,29vh,24rem)]">
        <aside className={cn("dev-desk-left flex min-h-0 flex-col lg:border-r", only("team", "files"))}>
          <div className={cn("dev-desk-team flex max-h-[55%] min-h-0 flex-none flex-col border-b max-lg:max-h-none max-lg:flex-1 max-lg:border-b-0", only("team"))}>
            {books.length > 1 ? <label className="flex items-center gap-2 px-3 pt-2 text-[12px] text-[var(--dim)]">{words.agents.job}<select value={book?.job.id} onChange={(event) => setJobId(event.target.value)} className="field min-w-0 flex-1">{[...books].reverse().map((one, n) => <option key={one!.job.id} value={one!.job.id}>{books.length - n}. {one!.job.text}</option>)}</select></label> : null}
            <DevAgents />
          </div>
          <div className={cn("dev-desk-files flex min-h-0 flex-1 flex-col", only("files"))}><DevTree at={file} /></div>
          {panel === "team" ? <div className="dev-desk-scene h-52 flex-none lg:hidden"><DevScene director={director} label={words.scene} /></div> : null}
        </aside>
        <div className={cn("dev-desk-middle min-h-0 min-w-0", only("code"))}><DevTabs layout={layout} onChoose={(group, id) => setLayout((old) => openTab(old, id, { group }))} onClose={(group, id) => void close(group, id)} onSplit={() => setLayout(split)} onEnter={(group) => setLayout((old) => (old.on === group ? old : { ...old, on: group }))} /></div>
        <aside className={cn("dev-desk-right min-h-0 min-w-0 lg:border-l", only("you"))}><DevYou /></aside>
        <div className="dev-desk-corner min-h-0 border-t border-r max-lg:hidden"><DevScene director={director} label={words.scene} /></div>
        <div className={cn("dev-desk-below grid min-h-0 min-w-0 lg:col-span-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:border-t min-[106.25rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,0.9fr)] lg:grid-rows-[minmax(0,1fr)] max-lg:grid-rows-2", only("terminal"))}>
          <Suspense fallback={<div className="dev-desk-wait bg-[var(--t1)]" />}><DevTerminal shown /></Suspense>
          <div className={cn("dev-desk-runs min-h-0 min-w-0 border-l max-lg:border-t max-lg:border-l-0", below !== "runs" && "max-[106.25rem]:hidden")}><DevOutput head={heads("runs")} /></div>
          <div className={cn("dev-desk-log min-h-0 min-w-0 border-l max-lg:border-t max-lg:border-l-0", below !== "log" && "max-[106.25rem]:hidden")}><DevLog head={heads("log")} /></div>
        </div>
      </main>
      <nav aria-label={words.tabs.label} className="dev-desk-tabs grid flex-none grid-cols-5 border-t bg-[var(--t1)] lg:hidden">
        {PANELS.map(([id, Icon]) => <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(id)} className={cn("relative grid min-h-13 place-content-center justify-items-center gap-0.5 border-t-2 text-[11px]", panel === id ? "border-[var(--sun)] text-white" : "border-transparent")}><Icon size={17} aria-hidden />{words.tabs[id]}{id === "you" && waiting ? <b className="absolute top-1 left-[calc(50%+8px)] grid size-4 place-items-center rounded-full bg-[var(--sun)] text-[10px] text-[#14182f]">{waiting}</b> : null}</button>)}
      </nav>
      {question ? <DevAsk key={question.asked.title} question={question.asked} onAnswer={(id) => { question.done(id); setQuestion(null); }} /> : null}
    </DeskContext.Provider>
  );
}
