import { useState, type ReactNode } from "react";
import { RotateCcw, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk } from "@/dev/desk";
import { KEYS, freeKey, keyName, type KeyId } from "@/dev/keys";
import { usePanes, usualPanes } from "@/dev/panes";
import { USUAL, setSettings, useSettings, type Settings } from "@/dev/settings";
import { DevLimit } from "../DevLimit";
import { DevMakers } from "../DevMakers";
import { DevTrust } from "../DevTrust";

const flat = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase();

/** Everything that can be set, found by its name, each with a way back. */
export function DevSettings() {
  const { words, lang, say: speak, link, makers } = useDesk();
  const { settings: say } = words;
  const now = useSettings();
  const panes = usePanes();
  const [find, setFind] = useState("");
  const [taking, setTaking] = useState<KeyId | null>(null);
  const [wrong, setWrong] = useState("");
  const size = (name: "text" | "code", least: number, most: number) => {
    const value = now[name] ?? 13;
    return <span className="flex items-center gap-2"><input type="range" min={least} max={most} step={1} value={value} aria-label={say.names[name]} onChange={(event) => setSettings({ [name]: Number(event.target.value) })} className="w-40 accent-[var(--sun)]" /><output className="tabular-nums">{value} px</output></span>;
  };
  const choice = <T extends string>(name: string, all: [T, string][], value: T, onChange: (value: T) => void) => <span role="group" aria-label={name} className="inline-grid auto-cols-fr grid-flow-col border border-[var(--t2)]">{all.map(([id, label]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={cn("px-3 py-1", value === id ? "bg-[var(--sun)] font-semibold text-[#14182f]" : "hover:bg-[var(--t5)]")}>{label}</button>)}</span>;
  const yes = (name: string, value: boolean, onChange: (on: boolean) => void) => choice(name, [["off", say.off], ["on", say.on]], value ? "on" : "off", (value) => onChange(value === "on"));
  const notify = async (on: boolean) => {
    if (!on) return setSettings({ notify: false });
    if (typeof Notification === "undefined") return speak(say.noNotify);
    const answer = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
    if (answer === "granted") setSettings({ notify: true }); else speak(say.noNotify);
  };
  const take = (id: KeyId, name: string) => {
    const twin = (Object.keys(KEYS) as KeyId[]).find((other) => other !== id && (now.keys[other] ?? KEYS[other]) === name);
    if (!freeKey(name)) return setWrong(say.taken(name));
    if (twin) return setWrong(say.twice(name, say.keys[twin]));
    setWrong(""); setTaking(null);
    setSettings({ keys: { ...now.keys, [id]: name } });
  };
  const usual = <K extends keyof Settings>(name: K) => ({ changed: now[name] !== USUAL[name], back: () => setSettings({ [name]: USUAL[name] }) });
  type Item = { id: string; name: string; what?: string; control: ReactNode; changed: boolean; back: () => void; /** Needs the whole width. */ whole?: boolean };
  const items: Item[] = [
    { id: "makers", name: say.names.makers, what: "API, key, model, OpenAI, Claude", control: <DevMakers {...{ words, lang, link }} desk={makers} />, changed: false, back: () => {}, whole: true },
    { id: "text", name: say.names.text, control: size("text", 12, 17), ...usual("text") },
    { id: "code", name: say.names.code, control: size("code", 11, 20), ...usual("code") },
    { id: "tone", name: say.names.tone, control: choice(say.names.tone, [["night", say.tones.night], ["black", say.tones.black]], now.tone, (tone) => setSettings({ tone })), ...usual("tone") },
    { id: "trust", name: say.names.trust, what: say.next, control: <div className="dev-settings-trust w-full max-w-md"><DevTrust name="dev-settings-trust" value={now.trust} words={words} onChange={(trust) => setSettings({ trust })} /></div>, ...usual("trust") },
    { id: "budget", name: say.names.budget, what: say.next, control: <span className="flex items-center gap-1">$<input type="number" min={0.05} step={0.05} value={now.budget} aria-label={say.names.budget} onChange={(event) => { const budget = event.target.valueAsNumber; if (budget > 0) setSettings({ budget }); }} className="field w-24 text-right" /></span>, ...usual("budget") },
    // The recording on the web spends nothing.
    ...(link.demo ? [] : [{ id: "day", name: say.names.day, control: <DevLimit />, changed: false, back: () => {} }]),
    { id: "sound", name: say.names.sound, control: yes(say.names.sound, now.sound, (sound) => setSettings({ sound })), ...usual("sound") },
    { id: "notify", name: say.names.notify, what: say.notifyWhat, control: yes(say.names.notify, now.notify, (on) => void notify(on)), ...usual("notify") },
    { id: "panes", name: say.names.panes, what: words.panes.how, control: <span className="text-[var(--dim)]">{Object.keys(panes.sizes).length || panes.hidden.length ? say.moved : words.panes.usual}</span>, changed: Boolean(Object.keys(panes.sizes).length || panes.hidden.length), back: usualPanes },
    ...(Object.keys(KEYS) as KeyId[]).map((id): Item => ({
      id: `key ${id}`, name: `${say.key}: ${say.keys[id]}`, changed: Boolean(now.keys[id] && now.keys[id] !== KEYS[id]), back: () => { const { [id]: _, ...rest } = now.keys; setSettings({ keys: rest }); },
      control: <button type="button" aria-pressed={taking === id} onClick={() => { setTaking(taking === id ? null : id); setWrong(""); }} onBlur={() => setTaking((old) => (old === id ? null : old))} onKeyDown={(event) => { if (taking !== id || event.key === "Tab") return; event.preventDefault(); event.stopPropagation(); if (event.key === "Escape") return setTaking(null); const name = keyName(event.nativeEvent); if (name) take(id, name); }} className={cn("code min-w-32 border px-3 py-1 text-[12px]", taking === id ? "border-[var(--sun)] text-[var(--sun)]" : "border-[var(--t2)] text-white hover:bg-[var(--t5)]")}>{taking === id ? say.press : now.keys[id] ?? KEYS[id]}</button>,
    })),
  ];
  const wanted = flat(find).split(/\s+/).filter(Boolean);
  const shown = items.filter(({ name, what }) => wanted.every((word) => flat(`${name} ${what ?? ""}`).includes(word)));
  return (
    <div className="dev-settings flex h-full min-h-0 flex-col">
      <div className="dev-settings-find relative flex-none border-b px-3 py-2"><Search size={13} aria-hidden className="absolute top-1/2 left-5 -translate-y-1/2 text-[var(--dim)]" /><input value={find} onChange={(event) => setFind(event.target.value)} aria-label={say.find} placeholder={say.find} className="field w-full pl-7" /></div>
      {wrong ? <p role="alert" className="flex-none border-b bg-[#3b2f1d] px-4 py-1.5 text-[#ffe3a1]">{wrong}</p> : null}
      <ul className="min-h-0 flex-1 overflow-auto">
        {shown.map(({ id, name, what, control, changed, back, whole }) => whole ? (
          <li key={id} className="border-b px-4 pt-3 pb-4"><b className="mb-3 block font-semibold text-white">{name}</b>{control}</li>
        ) : (
          <li key={id} className="grid grid-cols-[minmax(9rem,17rem)_minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 border-b px-4 py-2 max-sm:grid-cols-[minmax(0,1fr)_auto]">
            <span className="self-start pt-1"><b className="font-semibold text-white">{name}</b>{what ? <span className="block text-[12px] text-[var(--dim)]">{what}</span> : null}</span>
            <span className="min-w-0 max-sm:col-span-2 max-sm:row-start-2">{control}</span>
            <button type="button" disabled={!changed} onClick={back} title={say.back} aria-label={`${say.back}: ${name}`} className="icon disabled:opacity-20!"><RotateCcw size={13} /></button>
          </li>
        ))}
        {shown.length ? null : <li className="p-4 text-[var(--dim)]">{say.none}</li>}
      </ul>
    </div>
  );
}
