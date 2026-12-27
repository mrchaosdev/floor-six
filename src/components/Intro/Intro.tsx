import { ArrowDown } from "lucide-react";
import { workspace } from "@/content/workspace";
import type { Director } from "@/team/director";
import type { Look } from "@/content/looks";
import { LookPicker } from "../LookPicker";

/** What this is, in one breath, and the way to the work. Low enough that the work already shows below. */
export function Intro({ director, look }: { director: Director; look: Look }) {
  const { ui } = look;
  return (
    <div className="flex flex-wrap items-center gap-x-10 gap-y-3 px-5 py-4 sm:px-8">
      <h1 className="f6-big text-[clamp(2.8rem,4.4vw,4.6rem)]">{ui.title}</h1>
      <p className="max-w-[48ch] flex-1 basis-72 text-lg leading-snug">{ui.intro}</p>
      <a href="#floor" className="f6-key mb-1 flex min-h-11 items-center gap-2 px-5 py-2 text-lg">{workspace(look).go}<ArrowDown aria-hidden size={20} strokeWidth={3} /></a>
      <div className="sm:hidden"><LookPicker director={director} look={look} /></div>
    </div>
  );
}
