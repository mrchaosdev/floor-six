import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { openSearchPanel } from "@codemirror/search";
import { Eye, Save, Search, WandSparkles } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, useDoc } from "@/dev/desk";
import { languageOf } from "@/dev/paint";
import { isOver } from "@/dev/store";
import { nameOf } from "@/dev/tree";
import { settings, useSettings } from "@/dev/settings";
import type { Lines } from "@/dev/inline";
import { KEYS } from "@/dev/keys";
import type { CodeWish } from "@/dev/wire";
import { DevInline } from "../DevInline";
import { DevPicture } from "../DevPicture";
import { canPreview } from "../DevPreview";
import { showFile, type Looks, type Spot } from "./view";

type Shown = ReturnType<typeof showFile>;
/** Long enough to finish a word, short enough to forget about saving. */
const SOON = 1000;

/** One file to write in. */
export default function DevEditor({ path, active }: { path: string; active: boolean }) {
  const { docs, words, target, tell, open, ask, problems, tested, book, link, project, wish, setWish, goTo, code: helper, where } = useDesk();
  const { editor: say } = words;
  const doc = useDoc(docs, path);
  const host = useRef<HTMLDivElement>(null);
  const shown = useRef<Shown | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [name, setName] = useState("");
  const [inline, setInline] = useState<Lines | null>(null);
  const startInline = () => { if (!shown.current) return false; setInline(shown.current.lines()); return true; };
  const inlined = useRef(startInline);
  inlined.current = startInline;
  const hands = useRef(() => {});
  const ready = doc?.state === "text";
  const { code, wrap, lines, tab, saves } = useSettings();
  // By itself only text is wrapped: in code the lines mean something, unless there is no room for them.
  const looks: Looks = { lines, tab, wrap: wrap === "auto" ? /\.(md|txt)$/i.test(path) || matchMedia("(max-width: 40rem)").matches : wrap === "on" };
  // It goes on after the file left the screen, or what you wrote last would stay behind.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const soon = () => {
    clearTimeout(timer.current);
    if (settings().saves !== "soon") return;
    timer.current = setTimeout(() => { const now = docs.get(path); if (now?.saving) soon(); else if (now?.dirty && !now.clash) void docs.save(path).catch(tell); }, SOON);
  };
  const { help, busy, broken } = useSyncExternalStore(helper.subscribe, helper.get);
  const speaks = helper.speaks(path);
  const look = (wait?: number) => helper.check(path, () => shown.current?.view.state.doc.toString() ?? docs.now(path), wait);
  const written = useRef(soon);
  written.current = () => { soon(); look(); };
  // What is wrong is only known of files that are open.
  useEffect(() => { if (!ready || !speaks) return; look(0); return () => helper.forget(path); }, [helper, path, ready, speaks, help, broken]);
  useEffect(() => { if (ready && doc?.turn) look(); }, [doc?.turn]);
  /** Asked for with a key or with Ctrl and the mouse, from the half of the screen that was used last. */
  const going = useRef(where);
  going.current = where;
  useEffect(() => {
    const box = host.current;
    if (!ready || !box) return;
    const spot = () => ({ path, text: shown.current?.view.state.doc.toString() ?? "", ...(shown.current?.spot() ?? { line: 1, column: 1 }) });
    const take = () => { helper.spot = spot; };
    if (active || !helper.spot) take();
    box.addEventListener("focusin", take);
    return () => { box.removeEventListener("focusin", take); if (helper.spot === spot) helper.spot = null; };
  }, [helper, path, ready, active]);
  useEffect(() => { shown.current?.look(looks); }, [wrap, lines, tab]);
  // What was written before it was turned on goes along.
  useEffect(() => { if (saves === "soon") written.current(); }, [saves]);
  useEffect(() => { shown.current?.view.requestMeasure(); }, [code]);

  useEffect(() => { void docs.open(path); }, [docs, path]);

  useEffect(() => {
    if (!ready || !host.current) return;
    let live = true;
    const asked = link.demo || !helper.languageOf(path) ? null : (wish: CodeWish) => going.current(wish);
    const one = showFile(host.current, { onFollow: asked && (() => asked("definition")), docs, path, label: say.label(nameOf(path)), phrases: say.phrases, looks, onSpot: setSpot, onWrite: () => written.current(), onInline: () => inlined.current(), picks: [...(asked ? [{ id: "definition", label: words.code.definition, key: settings().keys.definition ?? KEYS.definition, run: () => asked("definition") }, { id: "uses", label: words.code.uses, key: settings().keys.uses ?? KEYS.uses, run: () => asked("uses") }] : []), ...(!project.team ? [] : [{ id: "inline", label: say.inline, key: "Ctrl+I", run: () => inlined.current() }, ...(link.demo ? [] : [{ id: "hand", label: say.hand, run: () => hands.current() }])])] });
    shown.current = one;
    void languageOf(path).then((found) => { if (live) { setName(found?.name ?? ""); one.speak(found?.support ?? []); } });
    return () => { live = false; one.close(); shown.current = null; };
  }, [docs, path, ready, say, Boolean(help)]);

  useEffect(() => { shown.current?.follow(); }, [doc?.turn]);
  // Only what the terminal of the person said: the team works on copies, where the lines may be others.
  const wrong = JSON.stringify(problems.filter((one) => (one.from === "terminal" && (one.path === path || one.path.endsWith(`/${path}`))) || (one.path === path && one.from === helper.languageOf(path)?.name)).map(({ line, text }) => { const got = tested?.tests.find(({ name }) => name === text)?.got; return { line, text: got ? words.output.got(...got) : text }; }));
  useEffect(() => { if (ready) shown.current?.mark(JSON.parse(wrong)); }, [wrong, ready, say]);
  // Only where the person asked to go, and only once.
  const went = useRef(0);
  useEffect(() => { if (active && ready && target?.path === path && went.current !== target.turn) { went.current = target.turn; shown.current?.go(target.place.line, target.place.column); } }, [target, path, ready, active]);

  if (!doc || doc.state === "loading") return <p className="p-4 text-[var(--dim)]">{say.loading}</p>;
  if (doc.state !== "text") {
    const [what, how] = doc.state === "failed" ? words.errors[doc.error?.code ?? "internal"] : [doc.state === "binary" ? say.binary : say.tooLarge, ""];
    const not = (
      <div className="dev-editor-not p-4">
        <p className="text-white">{what}</p><p className="mt-1 text-[var(--dim)]">{how}</p>
        {doc.state === "failed" ? <button type="button" onClick={() => void docs.again(path)} className="soft mt-3">{say.again}</button> : null}
      </div>
    );
    return doc.state === "binary" ? <DevPicture path={path} none={not} /> : not;
  }
  const { clash } = doc;
  /** The lines that are chosen go into the box for the next job, by their numbers: the team reads the file itself. */
  const handOver = async () => {
    const lines = shown.current?.lines();
    if (!lines) return;
    // The copies of the team are made of what is on disk, where the lines may be others.
    if (doc.dirty && !await docs.save(path).catch((error) => { tell(error); return false; })) return;
    const line = say.lines(path, lines.from, lines.to);
    setWish({ text: wish.text.trim() ? `${wish.text.trimEnd()}\n${line} ` : `${line} `, files: [...new Set([...wish.files, path])] });
    goTo("you");
  };
  hands.current = () => void handOver();
  const mine = async () => {
    const yes = clash?.text === null || await ask({ title: say.mineAsk, text: say.mineText, answers: [{ id: "no", label: words.middle.cancel }, { id: "yes", label: say.mine, look: "danger" }] }) === "yes";
    if (yes) await docs.keepMine(path).catch(tell);
  };
  return (
    <div className={cn("dev-editor flex h-full min-h-0 flex-col", inline && "[&_.cm-pick]:hidden!", book && !isOver(book) && "[&_[data-pick=hand]]:hidden")}>
      {clash ? (
        <div role="alert" className="dev-editor-clash flex flex-wrap items-center gap-2 border-b bg-[#3b2f1d] px-3 py-1.5 text-[#ffe3a1]">
          <span className="mr-auto">{clash.text === null ? say.gone : say.changed}</span>
          {clash.text === null ? null : <><button type="button" onClick={() => open(`compare:${path}`)} className="soft">{say.compare}</button><button type="button" onClick={() => docs.takeTheirs(path)} className="soft">{say.theirs}</button></>}
          <button type="button" onClick={() => void mine()} className="soft">{clash.text === null ? say.back : say.mine}</button>
        </div>
      ) : null}
      <div ref={host} className="dev-editor-text min-h-0 flex-1 overflow-hidden" />
      {inline ? <DevInline key={`${inline.from}:${inline.to}:${inline.text}`} path={path} lines={inline} now={() => shown.current?.view.state.doc.toString() ?? ""} onTake={(next) => { const done = shown.current?.replace(inline, next) ?? false; if (done) setInline(null); return done; }} onClose={() => { setInline(null); shown.current?.view.focus(); }} /> : null}
      <div className="dev-editor-foot flex h-6 flex-none items-center gap-4 border-t px-3 text-[12px] whitespace-nowrap text-[var(--dim)] pointer-coarse:h-11">
        <span className="code truncate text-[11px]">{path}</span>
        {canPreview(path) ? <button type="button" onClick={() => open(`preview:${path}`, { beside: true })} className="ml-auto flex items-center gap-1 hover:text-white"><Eye size={12} aria-hidden />{words.preview.show}</button> : <span className="ml-auto" />}
        {spot?.cursors === 1 ? <button type="button" onClick={startInline} title={say.inlineWhat} className="flex items-center gap-1 text-[var(--sun)] hover:text-white"><WandSparkles size={12} aria-hidden />{say.inline}</button> : null}
        <button type="button" onClick={() => { const view = shown.current?.view; if (view) openSearchPanel(view); }} className="flex items-center gap-1 hover:text-white"><Search size={12} aria-hidden />{say.find}</button>
        {doc.dirty ? <button type="button" disabled={doc.saving} onClick={() => void docs.save(path).catch(tell)} className="flex items-center gap-1 text-[var(--sun)] hover:text-white"><Save size={12} aria-hidden />{doc.saving ? say.saving : say.save}</button> : null}
        {busy ? <span role="status">{words.code.busy}</span> : null}
        {spot ? <span className="tabular-nums max-sm:hidden">{spot.cursors > 1 ? say.cursors(spot.cursors) : spot.chosen ? say.chosen(spot.chosen) : say.place(spot.line, spot.column)}</span> : null}
        <span className="uppercase max-sm:hidden">{doc.eol}</span>
        {name ? <span className="max-sm:hidden">{name}</span> : null}
      </div>
    </div>
  );
}
