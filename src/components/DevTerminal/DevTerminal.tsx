import { useEffect, useRef, useState } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { Terminal as Screen } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { Plus, SquareTerminal, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, type Desk } from "@/dev/desk";
import { placesIn } from "@/dev/places";
import type { Terminal } from "@/dev/wire";

const THEME = {
  background: "#0b0f22", foreground: "#dfe5ff", cursor: "#f5c93b", cursorAccent: "#0b0f22", selectionBackground: "#3d4b94",
  black: "#232b55", red: "#ff938b", green: "#7fd08a", yellow: "#f5c93b", blue: "#8fb8ff", magenta: "#d79bff", cyan: "#7fdcc9", white: "#dfe5ff",
  brightBlack: "#8a95c8", brightRed: "#ffb3ad", brightGreen: "#a5dc86", brightYellow: "#ffdc6b", brightBlue: "#b3cfff", brightMagenta: "#e6bfff", brightCyan: "#a8ece0", brightWhite: "#ffffff",
};

/** The terminals of this project. */
export default function DevTerminal({ shown }: { shown: boolean }) {
  const desk = useDesk();
  const { link, project, words, tell, store } = desk;
  const { terminal: say } = words;
  const [open, setOpen] = useState<Terminal[] | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const [ended, setEnded] = useState<Set<string>>(new Set());

  const add = async () => {
    try { const one = await link.call<Terminal>("POST", "/terminals", { project: project.id, shell: null, cols: 80, rows: 24 }); setOpen((all) => [...(all ?? []).filter(({ id }) => id !== one.id), one]); setAt(one.id); } catch (error) { tell(error); }
  };
  // The ones that were open before a reload are still there.
  const asked = useRef("");
  useEffect(() => {
    if (asked.current === project.id) return;
    asked.current = project.id;
    link.call<Terminal[]>("GET", "/terminals").then((all) => { const mine = all.filter((one) => one.project === project.id); if (!mine.length) return add(); setOpen(mine); setAt(mine[0].id); }, tell);
  }, [link, project.id]);
  useEffect(() => store.hear(({ body }) => { if (body.kind === "terminalClosed") setEnded((old) => new Set(old).add(body.id)); }), [store]);

  const close = async (id: string) => {
    const rest = (open ?? []).filter((one) => one.id !== id);
    setOpen(rest);
    if (at === id) setAt(rest.at(-1)?.id ?? null);
    if (!ended.has(id)) await link.call("DELETE", `/terminals/${id}`).catch(tell);
  };
  return (
    <section aria-label={say.title} className="dev-terminal flex h-full min-h-0 flex-col bg-[var(--t1)]">
      <div className="dev-terminal-head head">
        <h2 className="mr-2">{say.title}</h2>
        <div role="tablist" aria-label={say.label} className="dev-terminal-tabs flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
          {(open ?? []).map(({ id, shell }, n) => (
            <div key={id} role="presentation" className={cn("dev-terminal-tab group flex shrink-0 items-center font-normal", id === at ? "bg-[var(--t5)] text-white" : "text-[var(--dim)] hover:text-white")}>
              <button type="button" role="tab" aria-selected={id === at} onClick={() => setAt(id)} className="flex h-6 items-center gap-1.5 pl-2"><SquareTerminal size={12} aria-hidden />{shell}{n ? ` ${n + 1}` : ""}</button>
              <button type="button" onClick={() => void close(id)} title={say.close(shell)} aria-label={say.close(shell)} className="icon size-5!"><X size={11} /></button>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => void add()} title={say.add} aria-label={say.add} className="icon"><Plus size={14} /></button>
      </div>
      <div className="dev-terminal-body relative min-h-0 flex-1">
        {(open ?? []).map((one) => <One key={one.id} terminal={one} desk={desk} shown={shown && one.id === at} onEnd={() => setEnded((old) => new Set(old).add(one.id))} />)}
        {open && !open.length ? <p className="p-3 text-[var(--dim)]">{say.none}</p> : null}
        {at && ended.has(at) ? <p role="status" className="absolute inset-x-0 bottom-0 bg-[var(--t5)] px-3 py-1">{say.ended}</p> : null}
      </div>
    </section>
  );
}

function One({ terminal, desk, shown, onEnd }: { terminal: Terminal; desk: Desk; shown: boolean; onEnd: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const screen = useRef<{ term: Screen; fit: () => void } | null>(null);
  const now = useRef({ desk, onEnd });
  now.current = { desk, onEnd };
  useEffect(() => {
    if (!host.current) return;
    const { link, words } = now.current.desk;
    const term = new Screen({ fontFamily: '"JetBrains Mono","M PLUS 1 Code",ui-monospace,Consolas,monospace', fontSize: 12.5, lineHeight: 1.25, theme: THEME, cursorBlink: true, scrollback: 10_000, allowProposedApi: true, minimumContrastRatio: 4.5, linkHandler: null });
    const size = new FitAddon();
    term.loadAddon(size);
    term.loadAddon(new WebLinksAddon((event, address) => { event.preventDefault(); window.open(address, "_blank", "noopener,noreferrer"); }));
    term.open(host.current);
    term.textarea?.setAttribute("aria-label", words.terminal.label);
    if (link.demo) term.writeln(`\x1b[90m${words.terminal.demo}\x1b[0m`);
    const socket = link.socket(terminal, { print: (data) => term.write(data), closed: () => now.current.onEnd() });
    term.onData((text) => socket.send({ kind: "input", text }));
    term.onResize(({ cols, rows }) => socket.send({ kind: "resize", cols, rows }));
    // Ctrl+C copies when something is chosen, and stops the program when nothing is. Ctrl+V is left to the browser.
    term.attachCustomKeyEventHandler((event) => {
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
    const fit = () => { if (host.current?.clientWidth && host.current.clientHeight > 20) try { size.fit(); } catch { /* not on the screen yet */ } };
    screen.current = { term, fit };
    const watch = new ResizeObserver(fit);
    watch.observe(host.current);
    // Letters are measured once, so they have to be there first.
    void document.fonts.load('12.5px "M PLUS 1 Code"').then(() => { term.options.fontFamily = `${term.options.fontFamily} `; fit(); });
    return () => { watch.disconnect(); socket.close(); term.dispose(); screen.current = null; };
  }, [terminal]);
  useEffect(() => { if (shown) screen.current?.fit(); }, [shown]);
  return <div ref={host} hidden={!shown} className="dev-terminal-screen absolute inset-0 overflow-hidden pl-3 [&_.xterm]:h-full [&_.xterm-viewport]:bg-transparent!" />;
}
