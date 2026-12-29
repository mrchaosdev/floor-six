import { useEffect, useRef, useState } from "react";
import { FileCode2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk } from "@/dev/desk";
import { errorOf } from "@/dev/client";
import type { Diff, FileDiff, GitStatus, Hunk } from "@/dev/wire";
import { DevLines } from "../DevDiff/DevLines";
import { wantsSide } from "../DevDiff/side";

/** What changed in one file since the last commit. */
export function DevChange({ path }: { path: string }) {
  const { link, project, store, words, tell, openFile } = useDesk();
  const { git: say } = words;
  const [both, setBoth] = useState<{ staged: FileDiff | null; rest: FileDiff | null } | null>(null);
  const [staged, setStaged] = useState(false);
  const box = useRef<HTMLDivElement>(null), busy = useRef(false);
  useEffect(() => {
    let live = true, timer: ReturnType<typeof setTimeout> | undefined;
    const one = (staged: boolean) => link.call<Diff>("POST", `/projects/${project.id}/git/diff`, { path, staged }).then(({ files }) => files[0] ?? null, (error) => { if (errorOf(error).code === "notFound") return null; throw error; });
    const read = () => Promise.all([one(true), one(false)]).then(([staged, rest]) => { if (live) setBoth({ staged, rest }); }, tell);
    void read();
    const stop = store.hear(({ body }) => { if (body.kind === "project" || (body.kind === "disk" && (body.all || body.paths.includes(path)))) { clearTimeout(timer); timer = setTimeout(() => void read(), 200); } });
    return () => { live = false; stop(); clearTimeout(timer); };
  }, [link, project.id, path, store, tell]);
  if (!both) return null;
  const file = (staged && both.staged) || both.rest || both.staged;
  if (!file) return <p className="grid h-full place-items-center p-4 text-[var(--dim)]">{say.same}</p>;
  const two = both.staged && both.rest, taken = file === both.staged;
  // The project says that it changed, and then both sides are read again.
  const move = (hunk: Hunk) => { if (busy.current) return; busy.current = true; void link.call<GitStatus>("POST", `/projects/${project.id}/git/part`, { path, staged: taken, hunk }).catch(tell).finally(() => { busy.current = false; }); };
  return (
    <div className="dev-change flex h-full min-h-0 flex-col">
      <div className="dev-change-top flex flex-none items-center gap-3 border-b px-3 py-1">
        <span className="code truncate text-[12px]">{path}</span><span className="code text-[12px] whitespace-nowrap"><span className="text-[var(--green)]">+{file.added}</span> <span className="text-[var(--red)]">−{file.removed}</span></span>
        {two ? <span role="group" className="ml-auto flex gap-3">{[false, true].map((one) => <button key={String(one)} type="button" aria-pressed={staged === one} onClick={() => setStaged(one)} className={cn("border-b-2", staged === one ? "border-[var(--sun)] text-white" : "border-transparent hover:text-white")}>{one ? say.staged : say.unstaged}</button>)}</span> : <span className="ml-auto text-[var(--dim)]">{both.staged ? say.staged : say.unstaged}</span>}
        {file.mark === "deleted" ? null : <button type="button" onClick={() => openFile(path)} title={words.diff.open} aria-label={words.diff.open} className="icon"><FileCode2 size={14} /></button>}
      </div>
      {file.binary ? <p className="p-4">{words.diff.binary}</p> : <DevLines file={file} side={wantsSide()} label={words.diff.lines(path)} box={box} part={file.mark === "changed" ? { label: taken ? say.partOut : say.partIn, onPress: move } : undefined} />}
    </div>
  );
}
