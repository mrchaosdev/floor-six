import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FastForward, Gift, Maximize, Minimize, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/cn";
import { workspace } from "@/content/workspace";
import type { Director, View } from "@/team/director";
import type { Server } from "@/team/live";
import { STAFF, type Role } from "@/team/staff";
import { partOf } from "../Flow";
import { Guide } from "../Guide";
import { Office } from "../Office";
import { Ask } from "./Ask";
import { Talk } from "./Talk";
import { Team } from "./Team";
import { Views, type Tab } from "./Views";
import { useFullScreen } from "./useFullScreen";
import { usePanel } from "./usePanel";
import { useWide } from "./useWide";

const SPIN = ["|", "/", "-", "\\"];

/** The place where a job is done: what you ask on one side, the room in the middle, everybody’s progress under it. On a phone, one under the other. */
export function Workspace({ director, view, server, held }: { director: Director; view: View; server: Server | null | undefined; held: boolean }) {
  const [beat, setBeat] = useState(0);
  const [fast, setFast] = useState(false);
  const [sound, setSound] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Tab | null>(null);
  const follow = useRef<Role | null>(null);
  const [followed, setFollowed] = useState<Role | null>(null);
  const box = useRef<HTMLElement>(null);
  const [full, toggleFull, leaveFull] = useFullScreen(box);
  const wide = useWide();
  const job = view.plan?.job;
  const { ui, id, lang } = view.look;
  const words = workspace(view.look);
  const done = view.phase === "done";
  const asking = view.phase === "asking";
  // The room while they work, the result once there is one. A new job or a new question brings that back.
  const tab = chosen ?? (done ? "papers" : "office");
  useEffect(() => setChosen(null), [done, asking, job]);
  // Drafts and progress live in the director; look at them eight times a second.
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setBeat((n) => n + 1); }, 125);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { director.rate = 1; setFast(false); }, [director, id]);
  const spin = director.still ? "*" : SPIN[beat % SPIN.length];
  const watch = (who: Role | null) => { follow.current = who; setFollowed(who); };
  // Whoever was picked or followed belongs to the job before.
  useEffect(() => { setPicked(null); follow.current = null; setFollowed(null); }, [job, view.job]);
  const toPanel = usePanel(director, wide, done);
  const show = (next: Tab) => { setChosen(next); if (next !== "office") toPanel(); };
  /** Someone picked, in the room or in the row under it: what they were given, on the map. */
  const open = (who: Role) => { if (!view.plan) return; setPicked(partOf(view.plan, who)); show("flow"); };
  const over = "absolute top-2 bg-[var(--t0)] hover:text-white";

  const guide = (
    <Guide key={`guide ${id} ${lang}`} director={director} view={view}>
      <button type="button" aria-pressed={full} aria-label={full ? words.leave : words.full} title={full ? words.leave : words.full} onClick={toggleFull} className="f6-key plain mb-1 grid size-11 shrink-0 place-items-center">{full ? <Minimize size={19} /> : <Maximize size={19} />}</button>
    </Guide>
  );
  const talk = <Talk key="talk" director={director} view={view} />;
  const askColumn = (
    <div key="ask" className="flex min-h-0 min-w-0 flex-col border-[var(--ink)] [grid-area:ask] lg:border-r-[3px]">
      <Ask director={director} view={view} server={server} held={held} onSee={() => show("papers")} seen={tab === "papers"} />
      {wide ? talk : null}
    </div>
  );
  const views = <Views key="views" director={director} view={view} spin={spin} tab={tab} onTab={show} picked={picked} onPick={setPicked} followed={followed} onWatch={watch} />;
  // The room stays where it is, because it is also what keeps the office day going.
  const office = (
    <div key="office" className={cn("f6-dark relative isolate z-0 h-[18rem] min-w-0 [grid-area:stage] lg:h-auto lg:min-h-0", tab !== "office" && "lg:invisible")}>
      <Office director={director} follow={follow} className="h-full" label={ui.room} onPick={open} />
      {id === "night" ? (
        <button type="button" aria-pressed={!sound} aria-label="Tắt tiếng" title="Tắt tiếng" onClick={() => { director.sound = !sound; setSound(!sound); }} className={cn(over, "right-2 grid size-11 place-items-center text-white/80")}>{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
      ) : id === "farm" ? (
        <div className="absolute top-2 left-2 flex gap-2">
          <button type="button" disabled={view.striking} onClick={() => director.hurry()} className="flex min-h-11 items-center gap-1.5 bg-[var(--t0)] px-3 font-semibold text-white enabled:hover:bg-[var(--hot)] disabled:opacity-60"><FastForward size={17} />{ui.hurry}</button>
          <button type="button" onClick={() => director.treat()} className={cn("flex min-h-11 items-center gap-1.5 px-3 font-semibold", view.striking ? "bg-[#f2c94c] text-[#2a1a12]" : "bg-[var(--t0)] text-white hover:bg-[#f2c94c] hover:text-[#2a1a12]")}><Gift size={17} />{ui.treat}</button>
        </div>
      ) : <button type="button" aria-pressed={fast} aria-label={ui.hurry} title={ui.hurry} onClick={() => { director.rate = fast ? 1 : 3; setFast(!fast); }} className={cn(over, "right-2 grid size-11 place-items-center text-white aria-pressed:bg-[var(--cool)] aria-pressed:text-[#1c1e2c]")}><FastForward size={18} /></button>}
    </div>
  );
  const team = <Team key="team" director={director} view={view} followed={followed} onPick={(who) => { const off = followed === who; watch(off ? null : who); if (off) setChosen(null); else open(who); }} />;

  return (
    <section ref={box} id="floor" aria-label={words.section} onClick={(event) => { if ((event.target as Element).closest('a[href^="#"]')) leaveFull(); }}
      className={cn("grid scroll-mt-[67px] grid-cols-1 content-start border-y-[3px] border-[var(--ink)] bg-[var(--t0)] [grid-template-areas:'guide'_'ask'_'stage'_'team'_'talk'_'tabs'_'panel']",
        "lg:grid-cols-[21rem_minmax(0,1fr)] lg:grid-rows-[auto_auto_minmax(0,1fr)_auto] lg:[grid-template-areas:'guide_guide'_'ask_tabs'_'ask_stage'_'ask_team'] xl:grid-cols-[22rem_minmax(0,1fr)]",
        full ? "fixed inset-0 z-50 overflow-y-auto border-y-0" : "lg:h-[calc(100svh-4rem-3px)] lg:min-h-[40rem]")}
      style={{ "--who": `${Math.max(7, ...STAFF.map(({ name }) => name.length)) + 0.5}ch` } as CSSProperties}>
      {wide ? [guide, askColumn, views, office, team] : [guide, askColumn, office, team, talk, views]}
    </section>
  );
}
