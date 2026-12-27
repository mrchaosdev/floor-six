import { Suspense, lazy, useRef, useSyncExternalStore, type KeyboardEvent } from "react";
import { ClipboardList, Columns2, FileCode2, GitCompare, Square, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { useDesk } from "@/dev/desk";
import { comparedOf, fileOf, type Layout, type TabId } from "@/dev/tabs";
import { nameOf, parentOf } from "@/dev/tree";
import { DevPlan } from "../DevPlan";

const DevEditor = lazy(() => import("../DevEditor/DevEditor"));
const DevDiff = lazy(() => import("../DevDiff/DevDiff"));
const DevCompare = lazy(() => import("../DevDiff/DevDiff").then((all) => ({ default: all.DevCompare })));

type Props = { layout: Layout; onChoose: (group: number, id: TabId) => void; onClose: (group: number, id: TabId) => void; onSplit: () => void; onEnter: (group: number) => void };

/** The middle of the desk: files, the plan and the changes, in one half or in two. */
export function DevTabs({ layout, onChoose, onClose, onSplit, onEnter }: Props) {
  const { docs, words, book } = useDesk();
  const { middle: say } = words;
  // Which files are not saved changes without the tabs changing.
  const unsaved = useSyncExternalStore(docs.subscribe, () => docs.dirty().join("\n")).split("\n");
  const strips = useRef<(HTMLDivElement | null)[]>([]);
  const two = layout.groups.length > 1;

  const about = (id: TabId): [string, typeof X] => {
    const file = fileOf(id), compared = comparedOf(id);
    if (file) { const twins = layout.groups.some(({ tabs }) => tabs.some((other) => other !== id && nameOf(fileOf(other) ?? "") === nameOf(file))); return [twins && parentOf(file) ? `${nameOf(parentOf(file))}/${nameOf(file)}` : nameOf(file), FileCode2]; }
    return compared ? [say.compare(nameOf(compared)), GitCompare] : id === "plan" ? [say.plan, ClipboardList] : [say.diff, GitCompare];
  };
  const key = (event: KeyboardEvent, group: number, id: TabId) => {
    const { tabs } = layout.groups[group];
    const n = tabs.indexOf(id);
    const next = { ArrowRight: tabs[(n + 1) % tabs.length], ArrowLeft: tabs[(n - 1 + tabs.length) % tabs.length], Home: tabs[0], End: tabs.at(-1)! }[event.key];
    if (next) { event.preventDefault(); onChoose(group, next); requestAnimationFrame(() => strips.current[group]?.querySelector<HTMLElement>("[aria-selected=true]")?.focus()); }
    if (event.key === "Delete") { event.preventDefault(); onClose(group, id); }
  };
  const waiting = book?.job.state === "approval" ? "plan" : book?.job.state === "ready" ? "diff" : null;

  return (
    <div className={cn("dev-tabs grid h-full min-h-0", two && "grid-cols-2 max-lg:grid-cols-1 max-lg:grid-rows-2")}>
      {layout.groups.map((group, n) => {
        const { at, tabs } = group;
        const file = at && fileOf(at), compared = at && comparedOf(at);
        return (
          <section key={n} aria-label={say.label} onFocusCapture={() => onEnter(n)} onPointerDownCapture={() => onEnter(n)} className={cn("dev-tabs-half flex min-h-0 min-w-0 flex-col", n && "border-l max-lg:border-t max-lg:border-l-0")}>
            <div className="dev-tabs-strip flex h-[34px] flex-none items-stretch border-b bg-[var(--t1)] pointer-coarse:h-11">
              <div ref={(node) => { strips.current[n] = node; }} role="tablist" aria-label={say.label} className="dev-tabs-list flex min-w-0 flex-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
                {tabs.map((id) => {
                  const [label, Icon] = about(id);
                  const path = fileOf(id);
                  const dirty = Boolean(path && unsaved.includes(path));
                  return (
                    <div key={id} role="presentation" onAuxClick={(event) => { if (event.button === 1) { event.preventDefault(); onClose(n, id); } }} ref={(node) => { if (id === at) node?.scrollIntoView({ block: "nearest", inline: "nearest" }); }} className={cn("dev-tabs-one group flex shrink-0 items-center border-r border-b-2 pr-1", id === at ? "bg-[var(--t0)] text-white" : "hover:bg-[var(--t5)]", id === at && (layout.on === n || !two) ? "border-b-[var(--sun)]" : "border-b-transparent")}>
                      <button type="button" role="tab" aria-selected={id === at} tabIndex={id === at ? 0 : -1} title={path ?? undefined} onClick={() => onChoose(n, id)} onKeyDown={(event) => key(event, n, id)} className="flex h-full min-h-0! items-center gap-1.5 pr-1.5 pl-3">
                        <Icon size={13} aria-hidden className={cn("shrink-0", id === waiting ? "text-[var(--sun)]" : "text-[var(--dim)]")} /><span className={cn("max-w-56 truncate", dirty && "italic")}>{label}</span>{dirty ? <span className="sr-only">, {say.unsaved}</span> : null}
                      </button>
                      <button type="button" tabIndex={-1} onClick={() => onClose(n, id)} title={dirty ? `${label}: ${say.unsaved}` : say.close(label)} aria-label={say.close(label)} className="icon size-5! min-h-0! pointer-coarse:size-9!">
                        {dirty ? <i aria-hidden className="size-2.5 rounded-full bg-[var(--sun)] group-hover:hidden" /> : null}<X size={13} aria-hidden className={cn(dirty ? "hidden group-hover:block" : id !== at && "opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100")} />
                      </button>
                    </div>
                  );
                })}
              </div>
              {n === layout.groups.length - 1 && at ? <button type="button" onClick={onSplit} title={two ? say.join : say.split} aria-label={two ? say.join : say.split} className="icon m-1 pointer-coarse:m-0.5">{two ? <Square size={14} /> : <Columns2 size={14} />}</button> : null}
            </div>
            <div role="tabpanel" className="dev-tabs-body min-h-0 flex-1">
              <Suspense fallback={<p className="p-4 text-[var(--dim)]">{words.editor.loading}</p>}>
                {file ? <DevEditor key={file} path={file} active={layout.on === n} /> : compared ? <DevCompare key={compared} path={compared} /> : at === "plan" ? <DevPlan /> : at === "diff" ? <DevDiff /> : <p className="grid h-full place-items-center p-4 text-[var(--dim)]">{say.empty}</p>}
              </Suspense>
            </div>
          </section>
        );
      })}
    </div>
  );
}
