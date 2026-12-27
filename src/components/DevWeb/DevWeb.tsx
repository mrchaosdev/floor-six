import { useMemo, useState } from "react";
import { RotateCw } from "lucide-react";
import { useDesk } from "@/dev/desk";

const LOCAL = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?(?:\/|$)/i;

/** The website you are making, from its own server on this computer. */
export function DevWeb() {
  const { addresses, words, link } = useDesk();
  const { preview: say } = words;
  const [typed, setTyped] = useState("");
  const [at, setAt] = useState<{ address: string; turn: number } | null>(null);
  const [wrong, setWrong] = useState("");
  const known = useMemo(() => addresses.filter((one) => new URL(one).port !== location.port), [addresses]);
  const go = (text: string) => {
    const address = /^\d+$/.test(text.trim()) ? `http://localhost:${text.trim()}/` : /^https?:/i.test(text.trim()) ? text.trim() : `http://${text.trim()}`;
    setTyped(address);
    const port = address.match(LOCAL)?.[1] ?? (LOCAL.test(address) ? "80" : null);
    if (!port) return setWrong(say.onlyLocal);
    if (port === (location.port || "80")) return setWrong(say.notUs);
    setWrong("");
    setAt((old) => ({ address, turn: (old?.turn ?? 0) + 1 }));
  };
  return (
    <div className="dev-web flex h-full min-h-0 flex-col">
      <form onSubmit={(event) => { event.preventDefault(); if (typed.trim()) go(typed); }} className="dev-web-top flex flex-none flex-wrap items-center gap-1.5 border-b px-3 py-1.5">
        <input value={typed} onChange={(event) => setTyped(event.target.value)} aria-label={say.address} placeholder={say.address} spellCheck={false} className="field code min-w-0 flex-1" />
        <button type="submit" disabled={!typed.trim() || link.demo} title={at ? say.reload : say.go} aria-label={at ? say.reload : say.go} className="icon"><RotateCw size={14} /></button>
        {known.filter((one) => one !== at?.address).map((one) => <button key={one} type="button" onClick={() => go(one)} className="soft code text-[12px]">{one.replace(/^https?:\/\//, "").replace(/\/$/, "")}</button>)}
      </form>
      {wrong ? <p role="alert" className="flex-none border-b bg-[#3b2f1d] px-3 py-1 text-[#ffe3a1]">{wrong}</p> : null}
      {at ? <iframe key={at.turn} title={say.web} src={at.address} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" className="min-h-0 w-full flex-1 border-0 bg-white" /> : <p className="max-w-[60ch] p-4 text-[var(--dim)]">{link.demo ? say.demo : say.how}</p>}
    </div>
  );
}
