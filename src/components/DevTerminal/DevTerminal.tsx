import { useEffect, useRef, useState } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal as Screen } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { ChevronDown, Plus, SquareTerminal, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, type Desk } from "@/dev/desk";
import { KEYS, keyName, type KeyId } from "@/dev/keys";
import { placesIn } from "@/dev/places";
import { setSettings, settings, useSettings } from "@/dev/settings";
import { SHELLS } from "@/dev/shells";
import type { Health, Terminal } from "@/dev/wire";
import { useZoom, zoomNow } from "@/dev/zoom";

const BACK = { night: "#0b0f22", black: "#070810" };
const THEME = {
  foreground: "#dfe5ff", cursor: "#f5c93b", cursorAccent: "#0b0f22", selectionBackground: "#3d4b94",
  black: "#232b55", red: "#ff938b", green: "#7fd08a", yellow: "#f5c93b", blue: "#8fb8ff", magenta: "#d79bff", cyan: "#7fdcc9", white: "#dfe5ff",
  brightBlack: "#8a95c8", brightRed: "#ffb3ad", brightGreen: "#a5dc86", brightYellow: "#ffdc6b", brightBlue: "#b3cfff", brightMagenta: "#e6bfff", brightCyan: "#a8ece0", brightWhite: "#ffffff",
};

/** Keys that go to the desk also while you are in a terminal. The rest belongs to the program in it. */
const OURS: KeyId[] = ["palette", "search", "terminal", "settings"];

/** The terminals of this project. */
export default function DevTerminal({ shown }: { shown: boolean }) {
  const desk = useDesk();
  const { link, project, words, tell, store, typed } = desk;
  const { terminal: say } = words;
  const [open, setOpen] = useState<Terminal[] | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const [ended, setEnded] = useState<Set<string>>(new Set());

  const [shells, setShells] = useState<string[]>([]);
  useEffect(() => { link.call<Health>("GET", "/health").then(({ os }) => setShells(SHELLS[os] ?? []), () => {}); }, [link]);
  const menu = useRef<HTMLDetailsElement>(null);
  const add = async (wanted: string | null = null): Promise<string | null> => {
    if (menu.current) menu.current.open = false;
    const shell = wanted ?? settings().shell;
    try { const one = await link.call<Terminal>("POST", "/terminals", { project: project.id, shell, cols: 80, rows: 24 }); setOpen((all) => [...(all ?? []).filter(({ id }) => id !== one.id), one]); setAt(one.id); return one.id; } catch (error) {
      tell(error);
      if (wanted || !shell) return null;
      // The usual one of the person is not on this computer, or not any more.
      setSettings({ shell: null });
      return add();
    }
  };
  // The ones that were open before a reload are still there.
  const asked = useRef("");
  useEffect(() => {
    if (asked.current === project.id) return;
    asked.current = project.id;
    link.call<Terminal[]>("GET", "/terminals").then((all) => { const mine = all.filter((one) => one.project === project.id); if (!mine.length) return add(); setOpen(mine); setAt(mine[0].id); }, tell);
  }, [link, project.id]);
  useEffect(() => store.hear(({ body }) => { if (body.kind === "terminalClosed") setEnded((old) => new Set(old).add(body.id)); }), [store]);

  // What a button types. On a real computer it gets a terminal of its own with the shell in use, because in the others something may be running.
  const hands = useRef(new Map<string, (text: string) => void>());
  const late = useRef(new Map<string, string>());
  const own = useRef<string | null>(null);
  const did = useRef(0);
  useEffect(() => {
    if (!typed || !open || did.current === typed.turn) return;
    did.current = typed.turn;
    void (async () => {
      const there = link.demo ? at : own.current;
      const id = there && !ended.has(there) && open.some((one) => one.id === there) ? there : await add(open.find((one) => one.id === at)?.shell);
      if (!id) return;
      if (!link.demo) own.current = id;
      setAt(id);
      const type = hands.current.get(id);
      if (type) type(`${typed.text}\r`); else late.current.set(id, `${typed.text}\r`);
    })();
  }, [typed, open]);
  const onHand = (id: string, type: ((text: string) => void) | null) => {
    if (!type) { hands.current.delete(id); return; }
    hands.current.set(id, type);
    const text = late.current.get(id);
    if (text) { late.current.delete(id); type(text); }
  };

  const close = async (id: string) => {
    const rest = (open ?? []).filter((one) => one.id !== id);
    setOpen(rest);
    if (at === id) setAt(rest.at(-1)?.id ?? null);
    desk.heard(id, null);
    if (!ended.has(id)) await link.call("DELETE", `/terminals/${id}`).catch(tell);
  };
  return (
    <section aria-label={say.title} className="dev-terminal flex h-full min-h-0 flex-col bg-[var(--t1)]">
      <div className="dev-terminal-head head">
        <h2 className="mr-2 max-sm:sr-only">{say.title}</h2>
        <div role={open?.length ? "tablist" : undefined} aria-label={say.label} className="dev-terminal-tabs flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
          {(open ?? []).map(({ id, shell }, n) => (
            <div key={id} role="presentation" className={cn("dev-terminal-tab group flex shrink-0 items-center font-normal", id === at ? "bg-[var(--t5)] text-white" : "text-[var(--dim)] hover:text-white")}>
              <button type="button" role="tab" aria-keyshortcuts="Delete" aria-selected={id === at} onClick={() => setAt(id)} onKeyDown={(event) => { if (event.key === "Delete") { event.preventDefault(); void close(id); } }} className="flex h-6 items-center gap-1.5 pl-2"><SquareTerminal size={12} aria-hidden />{shell}{n ? ` ${n + 1}` : ""}</button>
              <button type="button" tabIndex={-1} aria-hidden onClick={() => void close(id)} title={say.close(shell)} className="icon size-5!"><X size={11} /></button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => void add()} title={say.add} aria-label={say.add} className="icon"><Plus size={14} /></button>
        {shells.length ? (
          <details ref={menu} className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}>
            <summary aria-label={say.which} title={say.which} className="icon cursor-pointer list-none"><ChevronDown size={13} aria-hidden /></summary>
            <div className="dev-terminal-shells absolute top-full right-0 z-30 grid min-w-40 border border-[var(--t3)] bg-[var(--t0)] py-1 font-normal shadow-xl">{shells.map((shell) => <button key={shell} type="button" onClick={() => void add(shell)} className="px-3 py-1 text-left hover:bg-[var(--t5)] hover:text-white">{shell}</button>)}</div>
          </details>
        ) : null}
      </div>
      <div className="dev-terminal-body relative min-h-0 flex-1">
        {(open ?? []).map((one) => <One key={one.id} terminal={one} desk={desk} shown={shown && one.id === at} onEnd={() => setEnded((old) => new Set(old).add(one.id))} onHand={(type) => onHand(one.id, type)} />)}
        {open && !open.length ? <p className="p-3 text-[var(--dim)]">{say.none}</p> : null}
        {at && ended.has(at) ? <p role="status" className="absolute inset-x-0 bottom-0 bg-[var(--t5)] px-3 py-1">{say.ended}</p> : null}
      </div>
    </section>
  );
}

function One({ terminal, desk, shown, onEnd, onHand }: { terminal: Terminal; desk: Desk; shown: boolean; onEnd: () => void; onHand: (type: ((text: string) => void) | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const screen = useRef<{ term: Screen; fit: () => void } | null>(null);
  const { code, tone, history, blink } = useSettings();
  // The letters are measured in pixels of the screen, so they grow by their own size and not with the rest.
  const zoom = useZoom(), size = (code - 0.5) * zoom;
  const now = useRef({ desk, onEnd, onHand });
  now.current = { desk, onEnd, onHand };
  useEffect(() => {
    if (!host.current) return;
    const { link, words } = now.current.desk;
    const term = new Screen({ fontFamily: '"JetBrains Mono","M PLUS 1 Code",ui-monospace,Consolas,monospace', fontSize: (settings().code - 0.5) * zoomNow(), lineHeight: 1.25, theme: { ...THEME, background: BACK[settings().tone] }, cursorBlink: settings().blink, scrollback: settings().history, allowProposedApi: true, minimumContrastRatio: 4.5, linkHandler: null });
    const room = new FitAddon();
    term.loadAddon(room);
    term.loadAddon(new WebLinksAddon((event, address) => { event.preventDefault(); window.open(address, "_blank", "noopener,noreferrer"); }));
    term.open(host.current);
    term.textarea?.setAttribute("aria-label", words.terminal.label);
    if (link.demo) term.writeln(`\x1b[90m${words.terminal.demo}\x1b[0m`);
    // Once a command has been quiet for a moment, what it printed is read for errors and addresses.
    let since = term.registerMarker(0), timer: ReturnType<typeof setTimeout> | undefined;
    const quiet = () => { clearTimeout(timer); timer = setTimeout(listen, 600); };
    const listen = () => {
      const { active } = term.buffer;
      if (active.type !== "normal") return;
      let text = "";
      for (let y = Math.max(0, since?.line ?? 0); y < active.length; y++) { const line = active.getLine(y); if (line) text += `${line.isWrapped || !text ? "" : "\n"}${line.translateToString(!active.getLine(y + 1)?.isWrapped)}`; }
      now.current.desk.heard(terminal.id, text);
    };
    const socket = link.socket(terminal, { print: (data) => term.write(data, quiet), closed: () => now.current.onEnd() });
    term.onData((text) => { if (text.includes("\r") && term.buffer.active.type === "normal") { since?.dispose(); since = term.registerMarker(0); } socket.send({ kind: "input", text }); });
    term.onResize(({ cols, rows }) => socket.send({ kind: "resize", cols, rows }));
    // Ctrl+C copies when something is chosen, and stops the program when nothing is. Ctrl+V is left to the browser.
    term.attachCustomKeyEventHandler((event) => {
      const pressed = keyName(event);
      if (OURS.some((id) => (settings().keys[id] ?? KEYS[id]) === pressed)) return false;
      if (event.type !== "keydown" || !(event.ctrlKey || event.metaKey) || event.altKey) return true;
      const letter = event.key.toLowerCase();
      if (letter === "c" && term.hasSelection()) { event.preventDefault(); void navigator.clipboard.writeText(term.getSelection()).catch(() => {}); term.clearSelection(); return false; }
      return letter !== "v" && letter !== "s";
    });
    term.registerLinkProvider({
      provideLinks(y, give) {
        const line = term.buffer.active.getLine(y - 1);
        if (!line) return give(undefined);
        // Wide letters take two cells, so the place in the text is not the place on the screen.
        let text = "";
        const cells: number[] = [];
        for (let x = 0; x < line.length; x++) { const letters = line.getCell(x)?.getChars() || (line.getCell(x)?.getWidth() ? " " : ""); for (let i = 0; i < letters.length; i++) cells.push(x + 1); text += letters; }
        give(placesIn(text).map(({ from, to, path, place }) => ({ range: { start: { x: cells[from], y }, end: { x: cells[to - 1], y } }, text: path, activate: () => now.current.desk.openNamed(path, place) })));
      },
    });
    now.current.onHand((text) => term.input(text));
    const fit = () => { if (host.current?.clientWidth && host.current.clientHeight > 20) try { room.fit(); } catch { /* not on the screen yet */ } };
    screen.current = { term, fit };
    const watch = new ResizeObserver(fit);
    watch.observe(host.current);
    // Letters are measured once, so they have to be there first.
    void document.fonts.load('12.5px "M PLUS 1 Code"').then(() => { term.options.fontFamily = `${term.options.fontFamily} `; fit(); });
    return () => { now.current.onHand(null); clearTimeout(timer); watch.disconnect(); socket.close(); term.dispose(); screen.current = null; };
  }, [terminal]);
  useEffect(() => { if (shown) screen.current?.fit(); }, [shown]);
  useEffect(() => { const one = screen.current; if (one) { one.term.options.fontSize = size; one.fit(); } }, [size]);
  useEffect(() => { if (screen.current) { screen.current.term.options.scrollback = history; screen.current.term.options.cursorBlink = blink; } }, [history, blink]);
  useEffect(() => { if (screen.current) screen.current.term.options.theme = { ...THEME, background: BACK[tone] }; }, [tone]);
  return <div ref={host} hidden={!shown} style={{ zoom: 1 / zoom }} className="dev-terminal-screen absolute inset-0 overflow-hidden pl-3 [&_.xterm]:h-full [&_.xterm-viewport]:bg-transparent!" />;
}
