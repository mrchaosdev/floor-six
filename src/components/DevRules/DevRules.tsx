import { useEffect, useState } from "react";
import { Ban, Check, Eye, Hand, type LucideIcon } from "lucide-react";
import { errorOf, type DevError } from "@/dev/client";
import { useDesk, useOnce } from "@/dev/desk";
import { hearRules } from "@/dev/rules";
import type { ProjectRules, PutRules } from "@/dev/wire";

const KINDS = [["run", Check, "var(--green)"], ["ask", Hand, "var(--sun)"], ["never", Ban, "var(--red)"], ["show", Eye, "var(--blue)"]] as const satisfies readonly (readonly [keyof PutRules, LucideIcon, string])[];
type Kind = (typeof KINDS)[number][0];
type Written = { test: string } & Record<Kind, string>;
const NONE: Written = { test: "", run: "", ask: "", never: "", show: "" };
const written = ({ test, ...all }: ProjectRules): Written => ({ test: test ?? "", ...(Object.fromEntries(KINDS.map(([id]) => [id, all[id].join("\n")])) as Record<Kind, string>) });

/** What agents may run in this project, one beginning of a command on each line, and how its tests run. */
export function DevRules() {
  const { words: { settings: { rules: say }, errors }, link, project, tell, openFile } = useDesk();
  const [kept, setKept] = useState<ProjectRules | null>(null);
  const [now, setNow] = useState<Written>(NONE);
  const [wrong, setWrong] = useState<DevError | null>(null);
  const [done, setDone] = useState(false);
  const [busy, once] = useOnce();
  const take = (rules: ProjectRules) => { setKept(rules); setNow(written(rules)); };
  const at = `/projects/${project.id}/rules`;
  useEffect(() => {
    let here = true;
    link.call<ProjectRules>("GET", at).then((rules) => { if (here) take(rules); }, (error) => { if (here) setWrong(errorOf(error)); });
    return () => { here = false; };
  }, [link, at]);
  // A rule that is made on the card of a command joins what is being written here.
  useEffect(() => hearRules((id, kind, command) => {
    if (id !== project.id) return;
    setKept((old) => old && { ...old, [kind]: [...old[kind], command] });
    setNow((old) => ({ ...old, [kind]: old[kind] ? `${old[kind].replace(/\n$/, "")}\n${command}` : command }));
  }), [project.id]);
  const changed = kept && JSON.stringify(written(kept)) !== JSON.stringify(now);
  const keep = () => once(async () => {
    const lists = Object.fromEntries(KINDS.map(([id]) => [id, now[id].split("\n")])) as Record<Kind, string[]>;
    try { await link.call<void>("PUT", at, { test: now.test, ...lists } satisfies PutRules); take(await link.call<ProjectRules>("GET", at)); setDone(true); } catch (error) { tell(error); }
  });
  const write = (change: Partial<Written>) => { setNow({ ...now, ...change }); setDone(false); };
  // Rules that cannot be read may have forbidden something, so they are not written over with nothing.
  if (wrong) return <p role="alert" className="text-[#ffe3a1]">{say.broken} <span className="text-[var(--dim)]">{errors[wrong.code][0]}</span></p>;
  return (
    <form className="dev-rules @container grid gap-3" onSubmit={(event) => { event.preventDefault(); void keep(); }}>
      <p>{project.guide ? <button type="button" onClick={() => openFile(project.guide!)} className="text-left text-[var(--blue)] hover:underline">{say.guide(project.guide)}</button> : <span className="text-[var(--dim)]">{say.noGuide}</span>}</p>
      <label className="grid gap-1"><span>{say.test}</span><input value={now.test} disabled={!kept} onChange={(event) => write({ test: event.target.value })} placeholder={kept?.found ?? say.noTest} spellCheck={false} className="field code w-full max-w-xl" /></label>
      <div className="dev-rules-lists grid gap-3 @lg:grid-cols-2 @4xl:grid-cols-4">
        {KINDS.map(([id, Sign, color]) => (
          <label key={id} className="grid grid-rows-[auto_1fr_auto] gap-1">
            <span className="flex items-center gap-1.5 text-white"><Sign size={13} aria-hidden style={{ color }} />{say.kinds[id][0]}</span>
            <textarea value={now[id]} disabled={!kept} rows={4} onChange={(event) => write({ [id]: event.target.value })} placeholder={say.kinds[id][2]} spellCheck={false} wrap="off" className="field code w-full resize-y text-[12px]" />
            <span className="min-h-[2lh] text-[12px] text-[var(--dim)]">{say.kinds[id][1]}</span>
          </label>
        ))}
      </div>
      <div className="dev-rules-end flex flex-wrap items-center gap-3"><button type="submit" disabled={!changed || busy} className="key">{say.save}</button><span role="status" className="text-[12px] text-[var(--dim)]">{done && !changed ? say.saved : say.how}</span></div>
    </form>
  );
}
