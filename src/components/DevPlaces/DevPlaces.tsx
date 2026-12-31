import type { ReactNode } from "react";
import { X } from "lucide-react";
import type { CodeDesk } from "@/dev/code";
import { useDesk } from "@/dev/desk";
import { nameOf, parentOf } from "@/dev/tree";
import { DevIcon } from "../DevIcon";

/** Every place where a name is used, by file. It stays while you go from one to the next. */
export function DevPlaces({ head, list }: { head: ReactNode; list: NonNullable<ReturnType<CodeDesk["get"]>["list"]> }) {
  const { words: { code: say }, openFile, code } = useDesk();
  const files = [...new Set(list.places.map(({ path }) => path))];
  return (
    <section aria-label={say.title} className="dev-places flex h-full min-h-0 flex-col">
      <div className="dev-places-head head">{head}<button type="button" onClick={() => code.hide()} title={say.close} aria-label={say.close} className="icon"><X size={13} /></button></div>
      <p className="px-3 pb-1 text-[12px] text-[var(--dim)]">{say.found(list.name, list.places.length, files.length)}{list.outside ? ` ${say.outside(list.outside)}` : ""}</p>
      <ul className="min-h-0 flex-1 overflow-auto pb-2">
        {files.map((path) => (
          <li key={path}>
            <p title={path} className="flex items-center gap-1.5 px-3 py-0.5"><DevIcon path={path} /><span className="text-white">{nameOf(path)}</span><span className="truncate text-[12px] text-[var(--dim)]">{parentOf(path)}</span></p>
            {list.places.filter((one) => one.path === path).map(({ line, column, text }) => (
              <button key={`${line}:${column}`} type="button" onClick={() => openFile(path, { line, column })} className="flex w-full items-baseline gap-2 py-0.5 pr-2 pl-9 text-left hover:bg-[var(--t5)] hover:text-white"><span className="w-8 shrink-0 text-right text-[12px] text-[var(--dim)] tabular-nums">{line}</span><span className="code truncate text-[12px]">{text}</span></button>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
