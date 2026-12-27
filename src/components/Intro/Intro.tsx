import { ArrowDown } from "lucide-react";
import { workspace } from "@/content/workspace";
import type { Director } from "@/team/director";
import type { Look } from "@/content/looks";
import { LookPicker } from "../LookPicker";

/** What this is, in one breath. Low enough that the work already shows below, and quiet so the question there is what stands out. */
export function Intro({ director, look }: { director: Director; look: Look }) {
  const words = workspace(look);
  return (
    <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 px-5 pt-4 pb-1 sm:px-8">
      <h1 className="f6-big text-[clamp(2.4rem,3.6vw,3.6rem)]">{words.title}</h1>
      <p className="max-w-[52ch] flex-1 basis-72 text-lg leading-snug">{words.intro}</p>
      <a href="#floor" className="hidden min-h-11 items-center gap-1.5 self-center underline decoration-2 underline-offset-4 hover:no-underline sm:flex">{words.go}<ArrowDown aria-hidden size={18} /></a>
      <div className="text-[16px] sm:hidden"><LookPicker director={director} look={look} /></div>
    </div>
  );
}
