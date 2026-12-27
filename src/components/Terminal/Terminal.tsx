import { useEffect, useState, type RefObject, type CSSProperties } from "react";
import { FastForward, Gift, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Director, View } from "@/team/director";
import type { Server } from "@/team/live";
import { STAFF, type Role } from "@/team/staff";
import { partOf } from "../Flow";
import { Office } from "../Office";
import { Chat } from "./Chat";
import { Shell } from "./Shell";
import { Work } from "./Work";

const SPIN = ["|", "/", "-", "\\"];

/** You and the lead on the left, the room and its terminal on the right, the work itself underneath. */
export function Terminal({ director, view, server, followed, follow, onWatch, held }: { director: Director; view: View; server: Server | null | undefined; followed: Role | null; follow: RefObject<Role | null>; onWatch: (id: Role | null) => void; held: boolean }) {
  const [beat, setBeat] = useState(0);
  const [fast, setFast] = useState(false);
  const [sound, setSound] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const job = view.plan?.job;
  useEffect(() => setPicked(null), [job]);
  const { ui, id } = view.look;
  // Drafts and progress live in the director; look at them eight times a second.
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setBeat((n) => n + 1); }, 125);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { director.rate = 1; setFast(false); }, [director, id]);
  const spin = director.still ? "*" : SPIN[beat % SPIN.length];
  const over = "absolute top-2 bg-[var(--t0)] hover:text-white";

  return (
    <div className={cn("f6-term grid border-y-[3px] border-[var(--ink)] xl:grid-cols-[25rem_minmax(0,1fr)] min-[112rem]:h-[55rem] min-[112rem]:grid-cols-[28rem_minmax(0,1fr)]", id === "night" ? "xl:h-[54rem]" : "xl:h-[47rem]")} style={{ "--who": `${Math.max(7, ...STAFF.map(({ name }) => name.length)) + 0.5}ch` } as CSSProperties}>
      <Chat director={director} view={view} server={server} spin={spin} held={held} />
      <div className="flex min-h-0 min-w-0 flex-col border-t-2 border-[var(--t2)] xl:border-t-0">
        <div className={cn("flex shrink-0 flex-col md:flex-row min-[112rem]:h-[27rem]", id === "night" ? "md:h-[27rem]" : "md:h-[18rem]")}>
          <div className={cn("relative shrink-0 min-[112rem]:w-[54rem]", id === "night" ? "md:w-[64%]" : "md:w-[min(36rem,60%)]")}>
            <Office director={director} follow={follow} className={id === "night" ? "h-[27rem] md:h-full" : "h-[18rem] md:h-full"} label={ui.room} onPick={(who) => { if (view.plan) setPicked(partOf(view.plan, who)); }} />
            {id === "night" ? (
              <button type="button" aria-pressed={!sound} aria-label="Tắt tiếng" title="Tắt tiếng" onClick={() => { director.sound = !sound; setSound(!sound); }} className={cn(over, "right-2 grid size-9 place-items-center text-white/80")}>{sound ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
            ) : id === "farm" ? (
              <div className="absolute top-2 left-2 flex gap-2">
                <button type="button" disabled={view.striking} onClick={() => director.hurry()} className="flex items-center gap-1.5 bg-[var(--t0)] px-3 py-1.5 font-semibold text-white enabled:hover:bg-[var(--hot)] disabled:opacity-60"><FastForward size={17} />{ui.hurry}</button>
                <button type="button" onClick={() => director.treat()} className={cn("flex items-center gap-1.5 px-3 py-1.5 font-semibold", view.striking ? "bg-[#f2c94c] text-[#2a1a12]" : "bg-[var(--t0)] text-white hover:bg-[#f2c94c] hover:text-[#2a1a12]")}><Gift size={17} />{ui.treat}</button>
              </div>
            ) : <button type="button" aria-pressed={fast} aria-label={ui.hurry} title={ui.hurry} onClick={() => { director.rate = fast ? 1 : 3; setFast(!fast); }} className={cn(over, "right-2 grid size-10 place-items-center aria-pressed:bg-[var(--cool)] aria-pressed:text-[#1c1e2c]")}><FastForward size={18} /></button>}
          </div>
          <Shell director={director} view={view} followed={followed} onWatch={onWatch} spin={spin} />
        </div>
        <Work director={director} view={view} spin={spin} picked={picked} onPick={setPicked} />
      </div>
    </div>
  );
}
