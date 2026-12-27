import { useState } from "react";
import { Menu, X } from "lucide-react";
import type { Director } from "@/team/director";
import type { Look } from "@/content/looks";
import { LookPicker } from "../LookPicker";

/** The bar at the top, with a menu on small screens. */
export function Header({ director, look }: { director: Director; look: Look }) {
  const [open, setOpen] = useState(false);
  const { ui } = look;
  return (
    <header className="header sticky top-0 z-40 border-b-[3px] border-[var(--ink)] bg-[var(--wall)] [@media(max-height:30rem)]:static">
      <div className="header-bar flex h-16 items-center gap-6 px-5 sm:px-8">
        <a href="#floor" className="f6-big mr-auto text-[2rem]" style={{ textWrap: "nowrap" }}>{look.brand}</a>
        <nav aria-label="Floor Six" className="header-links hidden items-center gap-5 text-[16px] whitespace-nowrap xl:flex">
          {ui.links.map(([id, label]) => <a key={id} href={`#${id}`} className="decoration-[3px] underline-offset-[6px] hover:underline">{label}</a>)}
        </nav>
        <div className="header-looks hidden text-[16px] font-normal sm:block [&_[role=group]]:border-2 [&_[role=group]]:bg-transparent">
          <LookPicker director={director} look={look} />
        </div>
        <a href="#plan" className="hidden border-2 border-[var(--ink)] px-3 py-1 text-[16px] whitespace-nowrap hover:bg-[var(--ink)] hover:text-[var(--soft)] md:block">{ui.hire}</a>
        <button type="button" aria-expanded={open} aria-controls="f6-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} className="-mr-2 -ml-3 grid size-11 place-items-center xl:hidden">{open ? <X /> : <Menu />}</button>
      </div>
      {open ? <nav id="f6-menu" aria-label="Pages" className="header-menu grid px-5 pb-5 xl:hidden">{[...ui.links, ["plan", ui.hire]].map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setOpen(false)} className="f6-big py-2.5 text-4xl">{label}</a>)}</nav> : null}
    </header>
  );
}
