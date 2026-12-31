import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from "react";
import { Bot, Files, FileCode2, Hand, SquareTerminal, X } from "lucide-react";
import { devWords, firstDevLang, keepDevLang } from "@/content/dev";
import type { Look } from "@/content/looks";
import { cn } from "@/lib/cn";
import { DevError, errorOf } from "@/dev/client";
import { useCrew } from "@/dev/crew";
import { useMakers } from "@/dev/makers";
import { DeskContext, type Desk, type Part, type Question } from "@/dev/desk";
import { callOf } from "@/dev/faces";
import { fixOf, type FixId } from "@/dev/fix";
import { KEYS, keyName, type KeyId } from "@/dev/keys";
import { hideSide, paneStyle, usePanes } from "@/dev/panes";
import { settings, useSettings } from "@/dev/settings";
import { CodeDesk, wordAt } from "@/dev/code";
import { goDemo } from "@/dev/door";
import { openSession } from "@/dev/session";
import { waitsFor } from "@/dev/store";
import { EMPTY, closeTab, aboutOf, comparedOf, dropTabs, fileOf, openBeside, openTab, readLayout, renameTabs, split, type Layout, type TabId } from "@/dev/tabs";
import { nameOf } from "@/dev/tree";
import { testsIn, type Tested } from "@/dev/tests";
import { useZoom } from "@/dev/zoom";
import type { Problem } from "@/dev/problems";
import type { CodeWish, Found, NewNote, Plan, Project } from "@/dev/wire";
import type { Director } from "@/team/director";
import type { Lang } from "@/team/jobs";
import { DevAlert } from "../DevAlert";
import { DevAsk } from "../DevAsk";
import { DevField } from "../DevField";
import { DevGit } from "../DevGit";
import { DevKeys } from "../DevKeys";
import { DevLog } from "../DevLog";
import { DevOpen } from "../DevOpen";
import { DevOutput } from "../DevOutput";
import { DevPanes } from "../DevPanes";
import { DevProblems } from "../DevProblems";
import { DevPlaces } from "../DevPlaces";
import { DevStatus } from "../DevStatus";
import { DevTabs } from "../DevTabs";
import { DevTeam } from "../DevTeam";
import { DevTop } from "../DevTop";
import { DevTree } from "../DevTree";
import { DevYou } from "../DevYou";
import { CSS } from "./css";
import { addressesIn, useProblems } from "./useProblems";

const DevTerminal = lazy(() => import("../DevTerminal/DevTerminal"));

const PANELS = [["team", Bot], ["files", Files], ["code", FileCode2], ["you", Hand], ["terminal", SquareTerminal]] as const;
type Panel = (typeof PANELS)[number][0];
const LAST = "floor-six-dev-project";
const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* private window */ } };

/** The tabs of last time. A plan is only there with a job. */
function firstLayout(text: string | null, jobs: boolean) {
  const layout = readLayout(text);
  const left = layout && !jobs ? dropTabs(layout, (id) => id === "plan" || id === "diff" || id === "papers" || id === "film") : layout;
  return left?.groups.some(({ tabs }) => tabs.length) ? left : null;
}

/** The demo opens with the mistake next to the test that it breaks, or behind it when there is no room for both. */
function demoLayout(): Layout {
  const all = openTab(openTab(EMPTY, "file:src/tax.js"), "file:README.md", { quiet: true });
  return innerWidth >= 1440 ? openBeside(all, "file:test/tax.test.js") : openTab(all, "file:test/tax.test.js", { quiet: true });
}
/** What the tests said last time, for the next time the page opens. */
const readTested = (text: string | null): Tested | null => { try { const { at, tests } = JSON.parse(text ?? "") as Tested; return Number.isFinite(at) && Array.isArray(tests) && tests.length ? { at, tests } : null; } catch { return null; } };
/** Demos that played their tests already, so coming back to the desk does not do it again. */
const played = new WeakSet<object>();

/** The desk of the developer mode. It fills the window. */
export function DevDesk({ director, look, team, onWork }: { director: Director; look: Look; /** The page of the team instead of the work, which goes on behind it. */ team: boolean; onWork: () => void }) {
  const [lang, setLang] = useState<Lang>(firstDevLang);
  const [session] = useState(() => openSession(lang));
  const words = useMemo(() => devWords(lang), [lang]);
  const { data, line } = useSyncExternalStore(session.store.subscribe, session.store.get);
  const [chosen, setChosen] = useState<Project | null>(null);
  /** Another project was asked for, so the last one does not open by itself. */
  const [choosing, setChoosing] = useState(false);
  const [keys, setKeys] = useState(false);
  const { text, code, tone, calm } = useSettings();
  const speakIn = (next: Lang) => { keepDevLang(next); setLang(next); };
  const zoom = useZoom();
  const [error, setError] = useState<{ what: string; how: string; detail: string | null; code?: DevError["code"]; message?: string } | null>(null);

  useEffect(() => { session.server?.speak(lang); }, [lang, session]);
  const tell = useCallback((problem: unknown) => { const { code, detail, message } = errorOf(problem) as DevError; const [what, how] = words.ends[message] ?? words.errors[code] ?? words.errors.internal; setError({ what, how, detail, code, message }); }, [words]);
  const say = useCallback((what: string) => setError({ what, how: "", detail: null }), []);

  /** What a project can do about a problem, while one is open. */
  const mend = useRef<((id: FixId) => void) | null>(null);
  const fix = (id: FixId) => { setError(null); if (id === "retry") session.store.retry(); else if (id === "reload") location.reload(); else mend.current?.(id); };
  // It says "no connection" until there is one.
  useEffect(() => { if (line.state !== "off") setError((old) => (old?.code === "offline" ? null : old)); }, [line.state]);

  // The project you were in last time, or the only one the demo has.
  useEffect(() => { if (!chosen && !choosing) { const id = session.server ? data.projects[0]?.id : kept(LAST); const found = data.projects.find((one) => one.id === id || one.path === id); if (found) setChosen(found); } }, [data.projects, chosen, choosing, session]);
  const open = (project: Project) => { keep(LAST, project.path); setChosen(project); setChoosing(false); setError(null); };
  const practise = useCallback(() => { session.link.call<Project>("POST", "/practice").then(open, tell); }, [session, tell]);
  // The newest word about it wins.
  const project = chosen ? data.projects.find(({ id }) => id === chosen.id) ?? chosen : null;
  const [jobId, setJobId] = useState<string | null>(null);
  const books = data.jobs.filter(({ job }) => job.project === project?.id);
  const book = books.find(({ job }) => job.id === jobId) ?? books.at(-1) ?? null;
  // A new job is shown right away.
  useEffect(() => { setJobId(null); }, [data.jobs.length]);
  const chooseJob = useCallback((id: string) => {
    const { data } = session.store.get();
    const home = data.projects.find((one) => one.id === data.jobs.find(({ job }) => job.id === id)?.job.project);
    if (home) { keep(LAST, home.path); setChosen(home); }
    setJobId(id);
  }, [session]);

  const mendable = error && fixOf(error, Boolean(project));

  return (
    <div lang={lang} data-tone={tone} data-calm={calm || undefined} style={{ "--zoom": zoom, "--code-size": `${code}px`, ...(text ? { fontSize: text } : {}) } as CSSProperties} className="dev-desk flex flex-col overflow-hidden bg-[var(--t0)] text-[var(--t4)]">
      <style>{CSS}</style>
      <DevTop team={team} director={director} look={look} lang={lang} words={words} store={session.store} project={project} book={book} onKeys={project ? () => setKeys(true) : undefined} onChange={session.server ? undefined : () => { setChosen(null); setChoosing(true); }} onLang={() => speakIn(lang === "vi" ? "en" : "vi")} />
      {line.state === "no" ? (
        <main className="dev-desk-refused grid flex-1 place-content-center justify-items-center gap-2 p-6 text-center"><h2 className="text-lg font-semibold text-white">{words.errors[line.error.code][0]}</h2><p>{words.errors[line.error.code][1]}</p><button type="button" onClick={goDemo} className="soft mt-2">{words.top.toDemo}</button></main>
      ) : project ? <Work key={project.id} {...{ mend, lang, words, session, project, book, books, tell, say, chooseJob, practise, keys, setKeys, team, onWork, speakIn }} jobs={data.jobs} /> : session.server ? null : <DevOpen words={words} lang={lang} link={session.link} known={data.projects} onOpen={open} onPractise={practise} onError={tell} />}
      {error ? (
        <div role="alert" className="dev-desk-error fixed right-3 bottom-3 z-50 flex w-[min(24rem,calc(100vw-1.5rem))] items-start gap-2 border border-[var(--red)] bg-[var(--t1)] p-3 shadow-xl max-lg:bottom-16 lg:bottom-9">
          <div className="dev-desk-why min-w-0 flex-1"><p className="font-semibold text-white">{error.what}</p><p>{error.how}</p>{error.detail ? <pre className="code mt-1 max-h-32 overflow-auto text-[12px] whitespace-pre-wrap text-[var(--dim)]">{error.detail}</pre> : null}{mendable ? <button type="button" onClick={() => fix(mendable)} className="key mt-2">{words.fixes[mendable]}</button> : null}</div>
          <button type="button" onClick={() => setError(null)} aria-label={words.dismiss} title={words.dismiss} className="icon -mt-1 -mr-1"><X size={14} /></button>
        </div>
      ) : null}
    </div>
  );
}

type Work = { mend: RefObject<((id: FixId) => void) | null> } & Pick<Desk, "speakIn" | "lang" | "words" | "project" | "book" | "books" | "tell" | "say" | "chooseJob" | "practise"> & { session: ReturnType<typeof openSession>; jobs: Desk["books"]; keys: boolean; setKeys: (open: boolean) => void; team: boolean; onWork: () => void };
type Below = "runs" | "problems" | "places" | "log";
/** The two pages under the field: the files, and what changed in them. */
type Shelf = "files" | "git";
/** Where the keyboard goes for each part. */
const PLACES: Record<Part, string> = { team: ".dev-field", files: ".dev-tree-list", code: ".dev-tabs .cm-content, .dev-tabs [role=tab][aria-selected=true]", you: ".dev-you .key:enabled, .dev-you textarea, .dev-you input", git: ".dev-git textarea, .dev-git select, .dev-git-lists", terminal: ".dev-terminal-screen:not([hidden]) textarea", runs: ".dev-output-lines, .dev-output", problems: ".dev-problems li button, .dev-problems", log: ".dev-log-lines" };

/** Everything about one project. */
function Work({ mend, speakIn, lang, words, session, project, book, books, jobs, chooseJob, practise, tell, say, keys, setKeys, team, onWork }: Work) {
  /** Whatever is opened belongs to the page of the work. */
  const back = useRef(() => {});
  back.current = () => { if (team) onWork(); };
  const { docs, tree } = session.room(project.id);
  const memory = `floor-six-dev-tabs:${project.path}`;
  const [layout, setLayout] = useState<Layout>(() => firstLayout(kept(memory), !session.server || session.store.get().data.jobs.length > 0) ?? (session.server ? demoLayout() : EMPTY));
  useEffect(() => keep(memory, JSON.stringify(layout)), [memory, layout]);
  const [panel, setPanel] = useState<Panel>(session.server && !book ? "you" : "code");
  const [below, setBelow] = useState<Below>("log");
  const [shelf, setShelf] = useState<Shelf>("files");
  const [target, setTarget] = useState<Desk["target"]>(null);
  const [question, setQuestion] = useState<{ asked: Question; done: (id: string | null) => void } | null>(null);
  const [draft, setDraft] = useState<Plan | null>(null);
  const [whose, setWhose] = useState<string | null>(null);
  const [diffAt, setDiffAt] = useState<Desk["diffAt"]>(null);
  const [wish, setWish] = useState<Desk["wish"]>({ text: "", files: [] });
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");
  const [committed, setCommitted] = useState(false);
  const [heard, setHeard] = useState<Record<string, string>>({});
  const results = `floor-six-dev-tests:${project.path}`;
  const [tested, setTested] = useState<Tested | null>(() => (session.server ? null : readTested(kept(results))));
  useEffect(() => { if (tested && !session.server) keep(results, JSON.stringify({ ...tested, tests: tested.tests.slice(0, 500) })); }, [tested]);
  const [typed, setTyped] = useState<Desk["typed"]>(null);
  const runTests = useCallback(() => { const { test } = project; if (test) setTyped((old) => ({ text: test, turn: (old?.turn ?? 0) + 1 })); }, [project.test]);
  useEffect(() => { if (session.server && !played.has(session.server)) { played.add(session.server); runTests(); } }, [session, runTests]);
  const panes = usePanes();
  const crew = useCrew(session.link, tell);
  const makers = useMakers(session.link, crew.again);
  const [code] = useState(() => new CodeDesk(session.link, project.id));
  const known = useSyncExternalStore(code.subscribe, code.get);
  useEffect(() => { void code.load(); }, [code]);
  const told = useProblems(book, heard, (agent) => callOf(agent ?? "", book?.agents));
  const problems = useMemo(() => [...told, ...Object.entries(known.found).flatMap(([path, all]) => all.map(({ line, column, text, error }): Problem => ({ path, line, column, text, level: error ? "error" : "warning", from: code.languageOf(path)?.name ?? "" })))].sort((a, b) => Number(b.level === "error") - Number(a.level === "error")), [told, known.found, code]);
  const addresses = useMemo(() => addressesIn([...Object.values(heard), ...(book?.runs ?? []).map(({ text }) => text)]), [heard, book?.runs]);
  // Notes that were not sent survive a reload. The server may have been started again since, with other jobs under the same names.
  const pins = book && `floor-six-dev-notes:${session.store.get().data.run}:${book.job.id}`;
  const [allPinned, setAllPinned] = useState<Record<string, NewNote[]>>({});
  const pinned = useMemo((): NewNote[] => { if (!pins) return []; if (allPinned[pins]) return allPinned[pins]; try { return JSON.parse(kept(pins) ?? "[]"); } catch { return []; } }, [allPinned, pins]);
  const pinnedNow = useRef(pinned);
  pinnedNow.current = pinned;

  const ask = useCallback((asked: Question) => new Promise<string | null>((done) => setQuestion((old) => { old?.done(null); return { asked, done }; })), []);
  const show = useCallback<Desk["open"]>((tab, options) => { setLayout((old) => (options?.beside ? openBeside(old, tab) : openTab(old, tab, options))); if (!options?.quiet) { setPanel("code"); back.current(); } }, []);
  const goTo = useCallback((part: Part) => {
    back.current();
    setPanel(part === "git" ? "files" : part === "runs" || part === "problems" || part === "log" ? "terminal" : part);
    if (part === "runs" || part === "problems" || part === "log") setBelow(part);
    if (part === "files" || part === "git") setShelf(part);
    const side = part === "team" || part === "files" || part === "git" ? "left" : part === "you" ? "right" : part === "code" ? null : "below";
    if (side) hideSide(side, false);
    setTimeout(() => {
      const [found] = PLACES[part].split(", ").flatMap((place) => [...document.querySelectorAll<HTMLElement>(place)].filter((one) => one.offsetParent || one.closest(".xterm")));
      if (found && found.tabIndex < 0) found.tabIndex = -1;
      found?.focus();
      if (!settings().calm && !matchMedia("(prefers-reduced-motion: reduce)").matches) found?.closest("section")?.animate([{ boxShadow: "inset 0 0 0 2px #f5c93b" }, { boxShadow: "inset 0 0 0 2px transparent" }], 700);
    }, 30);
  }, []);
  const openFile = useCallback<Desk["openFile"]>((path, place) => { if (place) setTarget((old) => ({ path, place, turn: (old?.turn ?? 0) + 1 })); show(`file:${path}`); }, [show]);

  const where = async (wish: CodeWish) => {
    const about = words.code, at = code.spot?.();
    if (session.server) return say(words.brief.demo);
    if (!at) return;
    await code.load();
    const language = code.languageOf(at.path);
    if (!language) return say(about.unknown(nameOf(at.path)));
    if (!language.program) {
      if (await ask({ title: about.missing(language.name), text: about.missingText, code: language.install, answers: [{ id: "no", label: about.close }, { id: "copy", label: about.copy, look: "main" }] }) === "copy") void navigator.clipboard.writeText(language.install).then(() => say(about.copied), () => {});
      // It may be there the next time.
      return void code.load(true);
    }
    try {
      if (!code.get().help?.on) {
        if (await ask({ title: about.askTitle(project.name), text: about.what, answers: [{ id: "no", label: words.middle.cancel }, { id: "yes", label: about.yes, look: "main" }] }) !== "yes") return;
        await code.allow(true);
      }
      const name = wordAt(at.text.split("\n")[at.line - 1] ?? "", at.column);
      let { places, outside } = await code.where(at, wish);
      const [one] = places, itself = places.length === 1 && one.path === at.path && one.line === at.line;
      if (wish === "definition" && places.length === 1 && !itself) return openFile(one.path, { line: one.line, column: one.column });
      // It is defined right here, so what somebody wants to know is who uses it.
      if (wish === "definition" && itself) ({ places, outside } = await code.where(at, "uses"));
      if (!places.length) return say(outside ? about.onlyOutside(name) : about.nothing(name));
      code.show(name, places, outside);
      setBelow("places");
      setPanel("terminal");
      hideSide("below", false);
    } catch (error) { tell(error); }
  };

  const fix = (id: FixId) => {
    switch (id) {
      case "again": if (book && !wish.text.trim()) setWish({ text: book.job.text, files: [] }); goTo("you"); break;
      case "settings": show("settings"); break;
      case "init": session.link.call("POST", `/projects/${project.id}/git/init`).then(() => { tree.again(); goTo("git"); }, tell); break;
      case "files": tree.again(); goTo("files"); break;
      case "git": case "terminal": case "you": goTo(id); break;
      case "retry": session.store.retry(); break;
      case "reload": location.reload();
    }
  };
  // Each time anew: another project comes in before this one is gone.
  useEffect(() => { mend.current = fix; return () => { mend.current = null; }; });

  const desk: Desk = {
    demo: Boolean(session.server), fix, speakIn, lang, words, link: session.link, store: session.store, project, docs, tree, book, target, draft, setDraft, whose, diffAt, tell, say, ask, goTo, books, chooseJob, left, setLeft, message, setMessage, committed, onCommit: () => setCommitted(book?.job.state === "accepted"), wish, setWish, problems, code, where: (wish) => void where(wish), addresses, pinned, tested, typed, runTests, open: show, openFile, crew, makers, practise,
    setPinned(change) { if (!pins) return; const next = change(pinnedNow.current); pinnedNow.current = next; setAllPinned((old) => ({ ...old, [pins]: next })); try { if (next.length) localStorage.setItem(pins, JSON.stringify(next)); else localStorage.removeItem(pins); } catch { /* private window */ } },
    heard(terminal, text) {
      const tests = text === null || heard[terminal] === text ? [] : testsIn(text.slice(-400_000));
      if (tests.length) setTested({ at: Date.now(), tests });
      setHeard((old) => { if (text === null) { const { [terminal]: _, ...rest } = old; return rest; } return old[terminal] === text ? old : { ...old, [terminal]: text }; });
    },
    async openNamed(name, place) {
      const inside = name.replace(`${project.path.replaceAll("\\", "/").replace(/\/$/, "")}/`, "");
      try {
        const { paths } = await session.link.call<Found>("GET", `/projects/${project.id}/find?q=${encodeURIComponent(nameOf(inside))}`);
        // A program may stand in another folder than we do, so the end of the path decides.
        const path = paths.find((one) => one === inside) ?? paths.filter((one) => one.endsWith(`/${inside}`) || inside.endsWith(`/${one}`)).sort((a, b) => a.length - b.length)[0];
        if (path) openFile(path, place); else say(words.noFile(name));
      } catch (error) { tell(error); }
    },
    showDiff(agent, at) { setWhose(agent); if (at) setDiffAt((old) => ({ path: at.path, line: at.line ?? null, turn: (old?.turn ?? 0) + 1 })); show("diff"); },
    moved(from, to) { docs.moved(from, to); setLayout((old) => renameTabs(old, from, to)); },
    trashed(path) { const gone = (one: string | null) => Boolean(one && (one === path || one.startsWith(`${path}/`))); setLayout((old) => { for (const { tabs } of old.groups) for (const id of tabs) { const file = fileOf(id); if (file && gone(file)) queueMicrotask(() => docs.close(file)); } return dropTabs(old, (id) => gone(aboutOf(id))); }); },
  };

  /** Whatever somebody else did in the meantime. The server does not tell about every change. */
  useEffect(() => {
    if (session.server) return;
    const look = () => { tree.again(); docs.hear({ seq: 0, at: 0, job: null, agent: null, body: { kind: "disk", project: project.id, paths: [], all: true } }); };
    window.addEventListener("focus", look);
    return () => window.removeEventListener("focus", look);
  }, [session, tree, docs, project.id]);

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
    const was = before.current, first = was === null;
    before.current = state;
    setLeft(new Set());
    setCommitted(false);
    if (book?.job.state === "approval") { setDraft(null); show("plan", { quiet: first || docs.dirty().length > 0 }); setBelow("log"); }
    // The files are others now, and in the demo the tests cost nothing.
    if (session.server && !first && (book?.job.state === "accepted" || was?.endsWith(":accepted"))) runTests();
    if (book?.job.state === "ready") { setWhose(null); show("diff", { quiet: first || docs.dirty().length > 0 }); }
    if (book?.job.state === "approval" || book?.job.state === "ready" || (book?.job.state === "accepted" && !first)) setPanel("you");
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
  const about = here && aboutOf(here);
  const act = useRef({} as Record<KeyId, () => void>);
  const past = useRef<{ tab: TabId | null; problem: number }>({ tab: null, problem: -1 });
  act.current = {
    palette: () => setKeys(!keys),
    // There and back again.
    board() { if (here !== "board") { past.current.tab = here; show("board"); return; } const back = past.current.tab ?? layout.groups[layout.on].tabs.find((id) => id !== "board"); if (back) show(back); },
    problem() { const next = problems[(past.current.problem = (past.current.problem + 1) % Math.max(1, problems.length))]; if (next) desk.openNamed(next.path, { line: next.line, column: next.column ?? undefined }); else goTo("problems"); },
    mine() { const other = waitsFor(book) ? null : jobs.find((one) => waitsFor(one)); if (other) chooseJob(other.job.id); goTo("you"); },
    search() { show("search"); setTimeout(() => document.querySelector<HTMLInputElement>("[data-part=search]")?.select(), 30); },
    settings: () => show("settings"),
    definition: () => void where("definition"),
    uses: () => void where("uses"),
    terminal: () => (document.activeElement?.closest(".dev-terminal") ? goTo("code") : goTo("terminal")),
  };
  useEffect(() => {
    const save = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s") { event.preventDefault(); if (file) void docs.save(file).catch(tell); } };
    const key = (event: KeyboardEvent) => {
      const name = keyName(event), { keys: own } = settings();
      const id = (Object.keys(KEYS) as KeyId[]).find((id) => (own[id] ?? KEYS[id]) === name);
      if (!id || event.defaultPrevented || question) return;
      // A program in the terminal keeps its own keys; only a few are ours there as well.
      if (event.target instanceof Element && event.target.closest(".xterm") && !["palette", "search", "terminal", "settings"].includes(id)) return;
      event.preventDefault();
      act.current[id]();
    };
    const stay = (event: BeforeUnloadEvent) => { if (docs.dirty().length) event.preventDefault(); };
    window.addEventListener("keydown", save);
    window.addEventListener("keydown", key);
    window.addEventListener("beforeunload", stay);
    return () => { window.removeEventListener("keydown", save); window.removeEventListener("keydown", key); window.removeEventListener("beforeunload", stay); };
  }, [file, docs, tell, question]);

  const waiting = waitsFor(book);
  const only = (...names: Panel[]) => (names.includes(panel) ? "" : "max-lg:hidden");
  const names: Record<Below, string> = { runs: words.output.title, problems: words.problems.title, places: words.code.title, log: words.log.title };
  /** On a wide screen the log has a place of its own, and the other two share one. */
  const heads = (now: Below) => (
    <span role="group" aria-label={Object.values(names).join(", ")} className="mr-auto flex gap-3">{(["runs", "problems", ...(known.list ? ["places"] as const : []), "log"] as const).map((id) => <button key={id} type="button" aria-pressed={now === id} onClick={() => setBelow(id)} className={cn("flex h-[30px] items-center gap-1 border-b-2 pointer-coarse:h-11", now === id ? "border-[var(--sun)]" : "border-transparent font-normal text-[var(--dim)] hover:text-white", (id === "log") !== (now === "log") && "min-[106.25rem]:hidden", now === "log" && "min-[106.25rem]:border-transparent")}>{names[id]}{id === "problems" && problems.length ? <span className="text-[12px] font-medium text-[var(--red)]">{problems.length}</span> : null}</button>)}</span>
  );
  /** Both pages stay as you left them, with the line you were typing for a commit. The number is there on either one. */
  const shelves = (
    <span role="group" aria-label={`${words.tree.title}, ${words.git.title}`} className="mr-auto flex gap-3">{(["files", "git"] as const).map((id) => <button key={id} type="button" aria-pressed={shelf === id} onClick={() => setShelf(id)} className={cn("flex h-[30px] items-center gap-1 border-b-2 pointer-coarse:h-11", shelf === id ? "border-[var(--sun)]" : "border-transparent font-normal text-[var(--dim)] hover:text-white")}>{id === "files" ? words.tree.title : words.git.title}{id === "git" && project.git?.dirty ? <span className="text-[12px] font-medium text-[var(--sun)]">±{project.git.dirty}</span> : null}</button>)}</span>
  );
  const gone = (id: "left" | "right" | "below") => panes.hidden.includes(id) && "lg:hidden";
  const cell = "min-h-0 min-w-0 border-l max-lg:border-t max-lg:border-l-0";

  return (
    <DeskContext.Provider value={desk}>
      {team ? <DevTeam /> : null}
      <main hidden={team} style={paneStyle(panes)} className="dev-desk-work grid min-h-0 flex-1 max-lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[var(--pane-left)_minmax(0,1fr)_var(--pane-right)] lg:grid-rows-[minmax(0,1fr)_var(--pane-below)]">
        <aside aria-label={`${words.agents.title}, ${words.tree.title}, ${words.git.title}`} className={cn("dev-desk-left relative flex min-h-0 flex-col lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:border-r", only("team", "files"), gone("left"))}>
          <DevPanes id="left" words={words} />
          <div className={cn("dev-desk-team relative flex min-h-0 flex-none flex-col border-b lg:h-[var(--pane-team)] max-lg:flex-1 max-lg:border-b-0", only("team"))}>
            <DevPanes id="team" words={words} />
            {books.length > 1 ? <label className="flex items-center gap-2 px-3 py-2 text-[12px] text-[var(--dim)]">{words.agents.job}<select value={book?.job.id} onChange={(event) => chooseJob(event.target.value)} className="field min-w-0 flex-1">{[...books].reverse().map((one, n) => <option key={one.job.id} value={one.job.id}>{books.length - n}. {one.job.text}</option>)}</select></label> : null}
            <DevField />
          </div>
          <div className={cn("dev-desk-files flex min-h-0 flex-1 flex-col", only("files"))}>
            <div className={cn("dev-desk-tree flex min-h-0 flex-1 flex-col", shelf !== "files" && "hidden")}><DevTree at={about} head={shelves} /></div>
            <div className={cn("dev-desk-git flex min-h-0 flex-1 flex-col", shelf !== "git" && "hidden")}><DevGit head={shelves} /></div>
          </div>
        </aside>
        <div className={cn("dev-desk-middle min-h-0 min-w-0 lg:col-start-2 lg:row-start-1", only("code"))}><DevTabs layout={layout} onChoose={(group, id) => setLayout((old) => openTab(old, id, { group }))} onClose={(group, id) => void close(group, id)} onSplit={() => setLayout(split)} onEnter={(group) => setLayout((old) => (old.on === group ? old : { ...old, on: group }))} /></div>
        <aside aria-label={words.you.title} className={cn("dev-desk-right relative flex min-h-0 min-w-0 flex-col lg:col-start-3 lg:row-start-1 lg:border-l", only("you"), gone("right"))}><DevPanes id="right" words={words} /><DevYou /></aside>
        <div className={cn("dev-desk-below relative grid min-h-0 min-w-0 lg:col-span-2 lg:col-start-2 lg:row-start-2 lg:grid-cols-[var(--pane-terminal)_minmax(0,1fr)] lg:border-t min-[106.25rem]:grid-cols-[var(--pane-terminal)_minmax(0,1.1fr)_var(--pane-log)] lg:grid-rows-[minmax(0,1fr)] max-lg:grid-rows-2", only("terminal"), gone("below"))}>
          <DevPanes id="below" words={words} />
          <div className="dev-desk-terminal relative min-h-0 min-w-0"><Suspense fallback={<div className="dev-desk-wait h-full bg-[var(--t1)]" />}><DevTerminal shown /></Suspense><DevPanes id="terminal" words={words} /></div>
          <div className={cn("dev-desk-runs", cell, below === "log" && "max-[106.25rem]:hidden")}>{below === "places" && known.list ? <DevPlaces head={heads("places")} list={known.list} /> : below === "problems" ? <DevProblems head={heads("problems")} /> : <DevOutput head={heads("runs")} />}</div>
          <div className={cn("dev-desk-log relative", cell, below !== "log" && "max-[106.25rem]:hidden")}><DevPanes id="log" words={words} className="max-[106.25rem]:hidden" /><DevLog head={heads("log")} /></div>
        </div>
      </main>
      <DevStatus />
      <DevAlert jobs={jobs} />
      <nav aria-label={words.tabs.label} hidden={team} className="dev-desk-tabs grid flex-none grid-cols-5 border-t bg-[var(--t1)] lg:hidden">
        {PANELS.map(([id, Icon]) => <button key={id} type="button" aria-pressed={panel === id} onClick={() => setPanel(id)} className={cn("relative grid min-h-13 place-content-center justify-items-center gap-0.5 border-t-2 text-[11px]", panel === id ? "border-[var(--sun)] text-white" : "border-transparent")}><Icon size={17} aria-hidden />{words.tabs[id]}{id === "you" && waiting ? <b className="absolute top-1 left-[calc(50%+8px)] grid size-4 place-items-center rounded-full bg-[var(--sun)] text-[10px] text-[#14182f]">{waiting}</b> : null}</button>)}
      </nav>
      {keys ? <DevKeys onClose={() => setKeys(false)} /> : null}
      {question ? <DevAsk key={question.asked.title} question={question.asked} onAnswer={(id) => { question.done(id); setQuestion(null); }} /> : null}
    </DeskContext.Provider>
  );
}
