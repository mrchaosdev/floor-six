import { useSyncExternalStore } from "react";
import { ChevronDown, GitBranch, Menu, RotateCw, Search, Unplug } from "lucide-react";
import type { DevWords } from "@/content/dev";
import type { Look } from "@/content/looks";
import { cn } from "@/lib/cn";
import { to } from "@/lib/address";
import type { Director } from "@/team/director";
import type { Lang } from "@/team/jobs";
import { spentOn, type Book, type DevStore } from "@/dev/store";
import type { Project } from "@/dev/wire";
import { money, short } from "@/dev/desk";
import { KEYS } from "@/dev/keys";
import { useSettings } from "@/dev/settings";
import { LookPicker } from "../LookPicker";

type Props = { /** The page of the team is open. */ team: boolean; director: Director; look: Look; lang: Lang; words: DevWords; store: DevStore; project: Project | null; book: Book | null; onLang: () => void; /** Opens the list of everything that can be done. */ onKeys?: () => void; /** Goes to another project. */ onChange?: () => void };

/** Where you are, what it costs so far, and the way to the rest of Floor Six. */
export function DevTop({ team, director, look, lang, words, store, project, book, onLang, onKeys, onChange }: Props) {
  const { line } = useSyncExternalStore(store.subscribe, store.get);
  const { top } = words;
  const { keys } = useSettings();
  // In your own project the other pages of Floor Six step back behind the menu.
  const plain = Boolean(project) && !store.link.demo && !team;
  const git = project?.git;
  const spend = book ? spentOn(book) : null;
  const share = book?.job.budget && spend?.usd ? Math.min(1, spend.usd / book.job.budget) : 0;
  return (
    <header className="dev-top flex h-11 flex-none items-center gap-3 border-b bg-[var(--t1)] px-3 whitespace-nowrap">
      <a href={to("work")} className="f6-big text-[1.6rem] text-[var(--sun)]" style={{ textWrap: "nowrap" }}>Floor Six</a>
      {project ? (
        <div className="dev-top-project flex min-w-0 items-center gap-2">
          <h1 tabIndex={-1} title={project.path} className="min-w-0 font-semibold text-white">{onChange ? <button type="button" onClick={onChange} title={`${top.change}\n${project.path}`} className="flex max-w-full items-center gap-1 hover:text-[var(--sun)]"><span className="truncate">{project.name}</span><ChevronDown size={13} aria-hidden className="shrink-0 text-[var(--dim)]" /></button> : <span className="block truncate max-sm:sr-only">{project.name}</span>}</h1>
          <span title={git?.dirty ? top.dirty(git.dirty) : undefined} className="flex min-w-0 items-center gap-1 text-[var(--dim)] max-sm:hidden"><GitBranch size={13} aria-hidden className="shrink-0" /><span className="truncate">{git ? git.branch ?? top.noBranch : top.noGit}</span>{git?.dirty ? <b className="font-semibold text-[var(--sun)]">±{git.dirty}<span className="sr-only"> {top.dirty(git.dirty)}</span></b> : null}</span>
        </div>
      ) : null}
      {store.link.demo ? <span title={top.demoWhy} className="border border-[var(--t3)] px-2 py-px font-semibold text-[var(--sun)]">{top.demo}</span> : null}
      {store.link.demo && book ? <span className="min-w-0 truncate text-[var(--dim)] max-[94rem]:hidden">{top.demoWhy}</span> : null}
      {line.state === "off" ? <p role="status" className="flex min-w-0 items-center gap-2 text-[var(--red)]"><Unplug size={14} aria-hidden className="shrink-0" /><span className="truncate max-sm:hidden">{top.off}</span><button type="button" onClick={() => store.retry()} className="soft"><RotateCw size={13} aria-hidden />{top.retry}</button></p> : null}
      <div className="dev-top-end ml-auto flex items-center gap-3">
        {spend ? <span title={top.spend} className="flex items-center gap-2 max-sm:hidden"><b className="font-semibold text-white">{money(spend.usd, lang)}</b>{book?.job.budget ? <><i aria-hidden className="h-1.5 w-14 bg-[var(--t5)]"><i className="block h-full bg-[var(--sun)]" style={{ width: `${share * 100}%` }} /></i><span className="text-[var(--dim)]">/ {money(book.job.budget, lang)}</span></> : null}<span className="text-[var(--dim)] max-xl:hidden">{short(spend.input + spend.output, lang)} {top.tokens}</span></span> : null}
        <nav aria-label="Floor Six" className={cn("dev-top-links flex max-[106.25rem]:hidden", plain && "hidden")}>{top.links.map(([id, label]) => <a key={id} href={to(id)} aria-current={id === (team ? "team" : "work") ? "page" : undefined} className={cn("px-2 py-1 hover:text-white", id === (team ? "team" : "work") && "text-white")}>{label}</a>)}</nav>
        <div className="dev-top-looks max-md:hidden [--cool:var(--t5)] [--ink:var(--t2)] [&_[role=group]]:border [&_[role=group]]:border-[var(--t2)] [&_[role=group]]:bg-transparent [&_[role=group]]:font-medium [&_button]:px-2 [&_button]:py-0.5"><LookPicker director={director} look={{ ...look, lang }} /></div>
        {onKeys ? <button type="button" onClick={onKeys} title={top.keys} className="soft text-[12px]"><Search size={12} aria-hidden /><span className="sr-only">{top.keys} </span><kbd className="code max-md:hidden">{keys.palette ?? KEYS.palette}</kbd></button> : null}
        <button type="button" lang={lang === "vi" ? "en" : "vi"} title={top.language} onClick={onLang} className="soft">{lang === "vi" ? "EN" : "VI"}<span className="sr-only">, {top.language}</span></button>
        <details className={cn("relative", !plain && "min-[106.25rem]:hidden")} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}>
          <summary aria-label={top.menu} className="icon cursor-pointer list-none"><Menu size={16} aria-hidden /></summary>
          <div className="dev-top-menu absolute top-full right-0 z-50 mt-1 grid min-w-44 border border-[var(--t3)] bg-[var(--t0)] py-1 shadow-xl">
            {top.links.map(([id, label]) => <a key={id} href={to(id)} className="px-4 py-1.5 hover:bg-[var(--t5)] hover:text-white">{label}</a>)}
            <div className="dev-top-small border-t p-2 md:hidden [--cool:var(--t5)] [--ink:var(--t2)] [&_[role=group]]:border [&_[role=group]]:bg-transparent"><LookPicker director={director} look={{ ...look, lang }} /></div>
          </div>
        </details>
      </div>
    </header>
  );
}
