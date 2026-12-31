import { useEffect, useSyncExternalStore } from "react";
import { Copy } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk, useOnce } from "@/dev/desk";

/** Whether a language server may run in this project, and what is on this computer. */
export function DevCode() {
  const { words: { code: say, settings: { on, off } }, code, project, tell, say: speak } = useDesk();
  const { help, broken } = useSyncExternalStore(code.subscribe, code.get);
  const [busy, once] = useOnce();
  // Something may have been installed since.
  useEffect(() => { void code.load(true); }, [code]);
  if (!help) return null;
  const turn = (to: boolean) => void once(() => code.allow(to).catch(tell));
  return (
    <div className="dev-code grid gap-3">
      <div className="dev-code-turn flex flex-wrap items-center gap-x-4 gap-y-2">
        <span role="group" aria-label={say.name(project.name)} className="inline-flex border border-[var(--t2)]">{([false, true] as const).map((to) => <button key={String(to)} type="button" disabled={busy} aria-pressed={help.on === to} onClick={() => turn(to)} className={cn("px-3 py-1 pointer-coarse:min-h-11", help.on === to ? "bg-[var(--sun)] font-semibold text-[#14182f]" : "hover:bg-[var(--t5)]")}>{to ? on : off}</button>)}</span>
        <span className="min-w-0 flex-1 basis-80 text-[12px] text-[var(--dim)]">{say.what}</span>
      </div>
      {broken ? <p role="alert" className="flex flex-wrap items-center gap-2 text-[#ffe3a1]">{say.broken}<button type="button" onClick={() => turn(true)} className="soft">{say.again}</button><code className="code w-full text-[12px] break-words text-[var(--dim)]">{broken}</code></p> : null}
      <ul className="grid gap-1.5">
        {help.languages.map(({ name, program, install }) => (
          <li key={name} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="w-44 text-white">{name}</span>
            {program ? <span className="text-[var(--green)]">{say.here(program)}</span> : <><span className="text-[var(--dim)]">{say.get}</span><code className="code text-[12px]">{install}</code><button type="button" onClick={() => void navigator.clipboard.writeText(install).then(() => speak(say.copied), () => {})} title={say.copy} aria-label={`${say.copy}: ${install}`} className="icon"><Copy size={13} /></button></>}
          </li>
        ))}
      </ul>
    </div>
  );
}
