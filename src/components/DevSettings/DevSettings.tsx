import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, Bot, Info, Keyboard, Palette, RotateCcw, Search, ShieldCheck, SquarePen, SquareTerminal, Users, type LucideIcon } from "lucide-react";
import { to } from "@/lib/address";
import { cn } from "@/lib/cn";
import { useDesk } from "@/dev/desk";
import { KEYS, freeKey, keyName, type KeyId } from "@/dev/keys";
import { usePanes, usualPanes } from "@/dev/panes";
import { CHOICES, NEWS, SIZES, USUAL, setSettings, useSettings, type News, type Settings } from "@/dev/settings";
import { SHELLS } from "@/dev/shells";
import type { Health } from "@/dev/wire";
import { DevAbout } from "../DevAbout";
import { DevCarry } from "../DevCarry";
import { DevCode } from "../DevCode";
import { DevLimit } from "../DevLimit";
import { DevMakers } from "../DevMakers";
import { DevPace } from "../DevPace";
import { DevOutside } from "../DevOutside";
import { DevRules } from "../DevRules";
import { DevTrust } from "../DevTrust";

const flat = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();
type Item = { id: string; name: string; what?: string; /** Other words somebody may look for. */ also?: string; control: ReactNode; changed?: boolean; back?: () => void; /** Needs the whole width. */ whole?: boolean };
type GroupId = "ai" | "rules" | "look" | "fun" | "editor" | "terminal" | "news" | "keys" | "about";
type Yes = "fun" | "sound" | "people" | "guide" | "calm" | "lines" | "blink" | "updates";

/** Everything that can be set, by what it is about, each with a way back. */
export function DevSettings() {
  const { words, lang, speakIn, say: speak, link, makers, project } = useDesk();
  const { settings: say } = words;
  const now = useSettings();
  const panes = usePanes();
  const [find, setFind] = useState("");
  const [taking, setTaking] = useState<KeyId | null>(null);
  const [wrong, setWrong] = useState("");
  const [shells, setShells] = useState<string[]>([]);
  useEffect(() => { link.call<Health>("GET", "/health").then(({ os }) => setShells(SHELLS[os] ?? []), () => {}); }, [link]);

  const usual = <K extends keyof Settings>(name: K) => ({ changed: JSON.stringify(now[name]) !== JSON.stringify(USUAL[name]), back: () => setSettings({ [name]: USUAL[name] }) });
  const choice = <T extends string | number>(name: string, all: readonly (readonly [T, string])[], value: T, onChange: (value: T) => void) => <span role="group" aria-label={name} className="inline-flex flex-wrap border border-[var(--t2)]">{all.map(([id, label]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={cn("flex-auto px-3 py-1 pointer-coarse:min-h-11", value === id ? "bg-[var(--sun)] font-semibold text-[#14182f]" : "hover:bg-[var(--t5)]")}>{label}</button>)}</span>;
  const switched = (name: string, on: boolean, onChange: (on: boolean) => void) => choice(name, [["off", say.off], ["on", say.on]], on ? "on" : "off", (value) => onChange(value === "on"));
  const size = (name: "text" | "code"): Item => {
    const value = now[name] ?? 13, [least, most] = SIZES[name];
    return { id: name, name: say.names[name], control: <span className="flex items-center gap-2"><input type="range" min={least} max={most} step={1} value={value} aria-label={say.names[name]} onChange={(event) => setSettings({ [name]: Number(event.target.value) })} className="w-40 accent-[var(--sun)]" /><output className="tabular-nums">{value} px</output></span>, ...usual(name) };
  };
  const yes = (name: Yes, what?: string): Item => ({ id: name, name: say.names[name], what, control: switched(say.names[name], now[name], (on) => setSettings({ [name]: on })), ...usual(name) });
  const pick = <K extends "tone" | "wrap" | "tab" | "saves" | "history" | "whip">(name: K, labels: (value: Settings[K]) => string, what?: string): Item => ({ id: name, name: say.names[name], what, control: choice(say.names[name], (CHOICES[name] as readonly unknown[] as readonly Settings[K][]).map((id) => [id, labels(id)] as const), now[name], (value) => setSettings({ [name]: value })), ...usual(name) });

  const notify = async (on: boolean) => {
    if (!on) return setSettings({ notify: false });
    if (typeof Notification === "undefined") return speak(say.noNotify);
    const answer = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (answer === "granted") setSettings({ notify: true }); else speak(say.noNotify);
  };
  const wants = (id: News, on: boolean) => setSettings({ news: NEWS.filter((one) => (one === id ? on : now.news.includes(one))) });
  const take = (id: KeyId, name: string) => {
    const twin = (Object.keys(KEYS) as KeyId[]).find((other) => other !== id && (now.keys[other] ?? KEYS[other]) === name);
    if (!freeKey(name)) return setWrong(say.taken(name));
    if (twin) return setWrong(say.twice(name, say.keys[twin]));
    setWrong(""); setTaking(null);
    setSettings({ keys: { ...now.keys, [id]: name } });
  };
  const moved = Boolean(Object.keys(panes.sizes).length || panes.hidden.length);
  // The recording on the web spends nothing, runs nothing and keeps nothing on a computer.
  const real = (...items: Item[]) => (link.demo ? [] : items);

  const groups: { id: GroupId; sign: LucideIcon; items: Item[] }[] = [
    { id: "ai", sign: Bot, items: [
      { id: "makers", name: say.names.makers, also: "API key model OpenAI Claude token", control: <DevMakers {...{ words, lang, link }} desk={makers} />, whole: true },
      { id: "crew", name: say.names.crew, what: say.crewWhat, also: "model skill agent", control: <a href={to("team")} className="soft"><Users size={13} aria-hidden />{say.crewGo}</a> },
      { id: "budget", name: say.names.budget, what: say.next, control: <span className="flex items-center gap-1">$<input type="number" min={0.05} step={0.05} value={now.budget ?? ""} placeholder={say.noLimit} aria-label={say.names.budget} onChange={(event) => { const budget = event.target.valueAsNumber; if (event.target.value === "" && !event.target.validity.badInput) setSettings({ budget: null }); else if (budget > 0) setSettings({ budget }); }} className="field w-32 text-right" /></span>, ...usual("budget") },
      ...real({ id: "day", name: say.names.day, control: <DevLimit /> }, { id: "pace", name: say.names.pace, what: say.paceWhat, control: <DevPace /> }),
    ] },
    { id: "rules", sign: ShieldCheck, items: [
      { id: "trust", name: say.names.trust, what: say.next, control: <div className="dev-settings-trust w-full max-w-md"><DevTrust name="dev-settings-trust" value={now.trust} words={words} onChange={(trust) => setSettings({ trust })} /></div>, ...usual("trust") },
      ...real({ id: "commands", name: say.names.commands(project.name), also: Object.values(say.rules.kinds).flat().join(" ") + say.rules.test, control: <DevRules key={project.id} />, whole: true }, { id: "outside", name: words.outside.title(project.name), also: "MCP Model Context Protocol tool server", control: <DevOutside key={project.id} />, whole: true }),
    ] },
    { id: "look", sign: Palette, items: [
      { id: "lang", name: say.names.lang, also: "language tiếng Việt English", control: choice(say.names.lang, [["vi", "Tiếng Việt"], ["en", "English"]], lang, speakIn) },
      pick("tone", (tone) => say.tones[tone]), size("text"),
      { id: "panes", name: say.names.panes, what: words.panes.how, control: <span className="text-[var(--dim)]">{moved ? say.moved : words.panes.usual}</span>, changed: moved, back: usualPanes },
      yes("calm", say.calmWhat), yes("guide"),
    ] },
    { id: "fun", sign: Users, items: [yes("fun", say.funWhat), ...(now.fun ? [yes("people"), pick("whip", (seconds) => (seconds ? say.every(seconds) : say.never), say.whipWhat), yes("sound")] : [])] },
    { id: "editor", sign: SquarePen, items: [size("code"), pick("saves", (how) => say.saves[how], say.savesWhat), pick("wrap", (how) => say.wraps[how]), pick("tab", (how) => say.tabs[how] ?? how), yes("lines"), ...real({ id: "code", name: words.code.name(project.name), also: "language server TypeScript Rust Python rust-analyzer pyright", control: <DevCode />, whole: true })] },
    { id: "terminal", sign: SquareTerminal, items: [
      ...(shells.length ? [{ id: "shell", name: say.names.shell, what: say.shellWhat, also: shells.join(" "), control: choice(say.names.shell, [["", say.shellAuto], ...shells.map((one) => [one, one] as const)], now.shell ?? "", (shell) => setSettings({ shell: shell || null })), ...usual("shell") }] : []),
      pick("history", (lines) => new Intl.NumberFormat(lang).format(lines), say.historyWhat), yes("blink"),
    ] },
    { id: "news", sign: Bell, items: [
      { id: "notify", name: say.names.notify, what: say.notifyWhat, control: switched(say.names.notify, now.notify, (on) => void notify(on)), ...usual("notify") },
      { id: "kinds", name: say.names.kinds, control: <span className="flex flex-wrap gap-x-5 gap-y-1.5">{NEWS.map((id) => <label key={id} className={cn("flex items-center gap-1.5", !now.notify && "opacity-50")}><input type="checkbox" disabled={!now.notify} checked={now.news.includes(id)} onChange={(event) => wants(id, event.target.checked)} className="accent-[var(--sun)]" />{say.news[id]}</label>)}</span>, ...usual("news") },
    ] },
    { id: "keys", sign: Keyboard, items: (Object.keys(KEYS) as KeyId[]).map((id): Item => ({
      id: `key ${id}`, name: say.keys[id].charAt(0).toUpperCase() + say.keys[id].slice(1), also: `${say.key} ${now.keys[id] ?? KEYS[id]}`, changed: Boolean(now.keys[id] && now.keys[id] !== KEYS[id]), back: () => { const { [id]: _, ...rest } = now.keys; setSettings({ keys: rest }); },
      control: <button type="button" aria-pressed={taking === id} aria-label={`${say.key}: ${say.keys[id]}, ${now.keys[id] ?? KEYS[id]}`} onClick={() => { setTaking(taking === id ? null : id); setWrong(""); }} onBlur={() => setTaking((old) => (old === id ? null : old))} onKeyDown={(event) => { if (taking !== id || event.key === "Tab") return; event.preventDefault(); event.stopPropagation(); if (event.key === "Escape") return setTaking(null); const name = keyName(event.nativeEvent); if (name) take(id, name); }} className={cn("code min-w-32 border px-3 py-1 text-[12px]", taking === id ? "border-[var(--sun)] text-[var(--sun)]" : "border-[var(--t2)] text-white hover:bg-[var(--t5)]")}>{taking === id ? say.press : now.keys[id] ?? KEYS[id]}</button>,
    })) },
    { id: "about", sign: Info, items: [
      { id: "carry", name: say.names.carry, what: say.carryWhat, also: `${say.about.save} ${say.about.load} ${say.about.reset}`, control: <DevCarry /> },
      ...real(yes("updates", say.updatesWhat), { id: "about", name: say.names.about, also: "Git Node.js version", control: <DevAbout />, whole: true }),
    ] },
  ];
  const wanted = flat(find).split(/\s+/).filter(Boolean);
  const shown = groups.map((group) => ({ ...group, items: group.items.filter(({ name, what, also }) => wanted.every((word) => flat(`${say.groups[group.id]} ${name} ${what ?? ""} ${also ?? ""}`).includes(word))) })).filter(({ items }) => items.length);

  const list = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<GroupId>("ai");
  const parts = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-group]") ?? [])];
  /** The one that begins at the top, or the last one when there is nothing left to scroll. */
  const look = () => {
    const host = list.current;
    if (!host) return;
    const all = parts(), top = host.getBoundingClientRect().top + 40, ended = host.scrollTop > 0 && host.scrollTop + host.clientHeight >= host.scrollHeight - 2;
    const here = ended ? all.at(-1) : all.filter((one) => one.getBoundingClientRect().top <= top).at(-1) ?? all[0];
    if (here) setAt(here.dataset.group as GroupId);
  };
  const go = (id: GroupId) => { parts().find((one) => one.dataset.group === id)?.scrollIntoView(); setAt(id); };
  return (
    <div className="dev-settings @container flex h-full min-h-0 flex-col">
      <div className="dev-settings-find relative flex-none border-b px-3 py-2"><Search size={13} aria-hidden className="absolute top-1/2 left-5 -translate-y-1/2 text-[var(--dim)]" /><input value={find} onChange={(event) => setFind(event.target.value)} aria-label={say.find} placeholder={say.find} className="field w-full pl-7" /></div>
      {wrong ? <p role="alert" className="flex-none border-b bg-[#3b2f1d] px-4 py-1.5 text-[#ffe3a1]">{wrong}</p> : null}
      <div className="dev-settings-body grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] @2xl:grid-cols-[10.5rem_minmax(0,1fr)] @2xl:grid-rows-[minmax(0,1fr)]">
        <nav aria-label={say.title} className="dev-settings-nav flex overflow-auto border-b [scrollbar-width:none] @2xl:flex-col @2xl:border-r @2xl:border-b-0 @2xl:py-2">
          {shown.map(({ id, sign: Sign }) => <button key={id} type="button" aria-current={at === id || undefined} onClick={() => go(id)} className={cn("flex flex-none items-center gap-2 px-3 py-1.5 text-left whitespace-nowrap pointer-coarse:min-h-11", at === id ? "bg-[var(--t5)] text-white shadow-[inset_0_-2px_0_var(--sun)] @2xl:shadow-[inset_2px_0_0_var(--sun)]" : "text-[var(--dim)] hover:text-white")}><Sign size={14} aria-hidden />{say.groups[id]}</button>)}
        </nav>
        <div ref={list} onScroll={look} className="dev-settings-list overflow-auto">
          {shown.map(({ id, items }) => (
            <section key={id} data-group={id} aria-labelledby={`dev-settings-${id}`} className="dev-settings-group">
              <h3 id={`dev-settings-${id}`} className="sticky top-0 z-10 border-b bg-[var(--t1)] px-4 py-1.5 font-semibold text-[var(--sun)]">{say.groups[id]}</h3>
              <ul>
                {items.map(({ id, name, what, control, changed, back, whole }) => whole ? (
                  <li key={id} className="border-b px-4 pt-3 pb-4"><b className="mb-3 block font-semibold text-white">{name}</b>{control}</li>
                ) : (
                  <li key={id} className="grid grid-cols-[minmax(0,1fr)_1.5rem] items-center gap-x-6 gap-y-2 border-b px-4 py-2 @xl:grid-cols-[minmax(9rem,17rem)_minmax(0,1fr)_1.5rem]">
                    <span><b className="font-semibold text-white">{name}</b>{what ? <span className="block text-[12px] text-[var(--dim)]">{what}</span> : null}</span>
                    <span className="col-span-2 row-start-2 min-w-0 @xl:col-span-1 @xl:row-start-auto">{control}</span>
                    {back ? <button type="button" disabled={!changed} onClick={back} title={say.back} aria-label={`${say.back}: ${name}`} className="icon col-start-2 row-start-1 disabled:opacity-20! @xl:col-start-3"><RotateCcw size={13} /></button> : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {shown.length ? null : <p className="p-4 text-[var(--dim)]">{say.none}</p>}
        </div>
      </div>
    </div>
  );
}
