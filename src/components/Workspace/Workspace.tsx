import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FastForward, Gift, Maximize, Minimize, Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/cn";
import { lesson } from "@/content/lesson";
import { workspace } from "@/content/workspace";
import type { Director, View } from "@/team/director";
import type { Server } from "@/team/live";
import { STAFF, type Role } from "@/team/staff";
import { partOf } from "../Flow";
import { Guide, useSentence } from "../Guide";
import { Office } from "../Office";
import { Approve } from "./Approve";
import { Ask } from "./Ask";
import { Bar } from "./Bar";
import { Details, type Tab } from "./Details";
import { Papers } from "./Papers";
import { StuckBox } from "./StuckBox";
import { Team } from "./Team";
import { useDemo } from "./useDemo";
import { useFullScreen } from "./useFullScreen";
import { usePanel } from "./usePanel";
import { useFinished } from "./result";
import { useWide } from "./useWide";

const SPIN = ["|", "/", "-", "\\"];

/**
 * The place where a job is done, one thing at a time: a question, then the split to say yes to, then the room at work,
 * then the result. The rest waits behind one button.
 */
export function Workspace({ director, view, server, held }: { director: Director; view: View; server: Server | null | undefined; held: boolean }) {
  const [beat, setBeat] = useState(0);
  const [fast, setFast] = useState(false);
  const [sound, setSound] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("chat");
  const [wanted, setWanted] = useState(false);
  const [hushed, setHushed] = useState(false);
  const [peek, setPeek] = useState(false);
  /** The last thing said about the job you put away, so it is not repeated under the question. */
  const [cleared, setCleared] = useState<number | null>(null);
  const follow = useRef<Role | null>(null);
  const [followed, setFollowed] = useState<Role | null>(null);
  const outer = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  const [full, toggleFull, leaveFull] = useFullScreen(outer);
  const wide = useWide();
  const { typed, type, touch, playing } = useDemo(director, view, server, held, frame);
  const sentence = useSentence(view);
  const job = useFinished(director, view);
  const { phase, plan, chat } = view;
  const { ui, id } = view.look;
  const words = workspace(view.look);
  const before = phase === "idle";
  const done = phase === "done";
  const asking = phase === "asking";
  const stuck = view.stuck.length > 0;
  const running = phase === "planning" || phase === "working" || phase === "merging";
  // The split to approve, the result and a part that is stuck go on top. What you had open comes back after.
  useEffect(() => setHushed(asking || done || stuck), [asking, done, stuck]);
  useEffect(() => setPeek(false), [done]);
  const details = wanted && !hushed && !before;
  const result = done && !details && !peek;
  // Drafts and progress live in the director; look at them eight times a second.
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setBeat((n) => n + 1); }, 125);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { director.rate = 1; setFast(false); }, [director, id]);
  const spin = director.still ? "*" : SPIN[beat % SPIN.length];
  const watch = (who: Role | null) => { follow.current = who; setFollowed(who); };
  // Whoever was picked or followed belongs to the job before.
  useEffect(() => { setPicked(null); follow.current = null; setFollowed(null); }, [plan?.job, view.job]);
  const toPanel = usePanel(director, wide, done);
  const behave = () => (director.still ? "auto" : "smooth");

  const send = (text: string) => {
    if (!text.trim()) return;
    touch();
    const first = director.view.phase === "idle";
    type("");
    void director.listen(text.trim());
    // A new job brings the whole frame into view.
    if (first) requestAnimationFrame(() => outer.current?.scrollIntoView({ behavior: behave() }));
  };
  const show = (next: Tab) => { setTab(next); setWanted(true); setHushed(false); toPanel(); };
  /** Someone picked, in the room or in the row under it: what they were given, on the map. */
  const open = (who: Role) => { if (!plan) return; setPicked(partOf(plan, who)); watch(who); show("map"); };
  const another = () => {
    touch();
    setCleared(director.view.chat.at(-1)?.id ?? null);
    director.setCrew(director.crew);
    requestAnimationFrame(() => document.getElementById("f6-ask")?.focus());
  };
  const last = chat.at(-1);
  const note = before && chat.length > 1 && last?.from === "lead" && last.id !== cleared ? last.text : "";
  const small = "f6-key plain mb-1 flex min-h-11 min-w-11 items-center justify-center gap-2 px-2.5";
  const fill = <button type="button" aria-pressed={full} aria-label={full ? words.leave : words.full} title={full ? words.leave : words.full} onClick={toggleFull} className={small}>{full ? <Minimize size={19} /> : <Maximize size={19} />}</button>;
  const over = "absolute top-2 bg-[var(--t0)] hover:text-white";
  /** Cards in the middle of the room on a wide screen, above it on a narrow one. */
  const top = "lg:absolute lg:inset-0 lg:z-10";

  const header = before ? null : (
    <Guide key="steps" view={view}>
      {running || view.paused ? <button type="button" onClick={() => director.pause(!view.paused)} className={small}>{view.paused ? <Play size={17} /> : <Pause size={17} />}{view.paused ? lesson(view.look.lang).go : lesson(view.look.lang).pause}</button> : null}
      {done ? null : <button type="button" onClick={() => send(view.look.lang === "vi" ? "Dừng" : "Stop")} className={small}><Square size={15} fill="currentColor" />{words.stop}</button>}
      {done && !wide ? null : fill}
    </Guide>
  );
  const body = (
    <div key="body" className={cn("flex min-h-0 flex-1 flex-col", before && "lg:flex-row")}>
      {before ? <Ask director={director} view={view} server={server} typed={typed} onType={type} onSend={send} note={note} /> : null}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--t0)]">
        {asking && plan ? <div className={cn(top, "flex justify-center bg-[var(--t1)]/70 p-2 lg:items-center lg:p-3")}><Approve director={director} view={view} plan={plan} typed={typed} onType={type} onSend={send} /></div> : null}
        {stuck && !asking ? <div className={cn(top, "flex min-h-0 justify-center p-2 lg:items-center lg:p-3")}><div className="f6-term flex max-h-full min-h-0 w-full flex-col p-1.5 lg:w-[34rem]"><StuckBox director={director} view={view} /></div></div> : null}
        {result && plan ? (
          <section id="papers" aria-label={words.ready} className={cn(top, "f6-term flex h-[34rem] min-h-0 scroll-mt-20 flex-col lg:h-auto")}><Papers director={director} view={view} plan={plan} job={job} onAnother={another} /></section>
        ) : null}
        {details ? <div className={cn(top, "bg-[var(--t0)]")}><Details director={director} view={view} spin={spin} tab={tab} onTab={setTab} picked={picked} onPick={setPicked} followed={followed} onWatch={watch} /></div> : null}
        {/* The room stays where it is, because it is also what keeps the office day going. */}
        <div className={cn("f6-dark relative isolate z-0 h-[14rem] min-w-0 shrink-0 lg:h-auto lg:min-h-0 lg:flex-1", (details || result) && "max-lg:hidden lg:invisible")}>
          <Office director={director} follow={follow} className="h-full" label={ui.room} onPick={open} />
          {!running ? null : id === "night" ? (
            <button type="button" aria-pressed={!sound} aria-label="Tắt tiếng" title="Tắt tiếng" onClick={() => { director.sound = !sound; setSound(!sound); }} className={cn(over, "right-2 grid size-11 place-items-center text-white/80")}>{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
          ) : id === "farm" ? (
            <div className="absolute top-2 left-2 flex gap-2">
              <button type="button" disabled={view.striking} onClick={() => director.hurry()} className="flex min-h-11 items-center gap-1.5 bg-[var(--t0)] px-3 font-semibold text-white enabled:hover:bg-[var(--hot)] disabled:opacity-60"><FastForward size={17} />{ui.hurry}</button>
              <button type="button" onClick={() => director.treat()} className={cn("flex min-h-11 items-center gap-1.5 px-3 font-semibold", view.striking ? "bg-[var(--hot2)] text-[var(--on-hot)]" : "bg-[var(--t0)] text-white hover:bg-[var(--hot)]")}><Gift size={17} />{ui.treat}</button>
            </div>
          ) : <button type="button" aria-pressed={fast} aria-label={ui.hurry} title={ui.hurry} onClick={() => { director.rate = fast ? 1 : 3; setFast(!fast); }} className={cn(over, "right-2 grid size-11 place-items-center text-white aria-pressed:bg-[var(--cool)] aria-pressed:text-[var(--t0)]")}><FastForward size={18} /></button>}
          {before ? <div className="absolute top-2 left-2">{fill}</div> : null}
        </div>
      </div>
    </div>
  );
  const team = before || result || details ? null : <Team key="team" director={director} view={view} followed={followed} onPick={(who) => { if (followed === who) watch(null); else open(who); }} />;
  const bar = before ? null : (
    <Bar key="bar" view={view} sentence={sentence} typed={typed} onType={type} onSend={send} field={!asking} details={details}
      onDetails={() => { if (details) setWanted(false); else show(tab); }} room={peek} onRoom={done && !details ? () => setPeek(!peek) : null} />
  );

  return (
    <div id="floor" ref={outer} className={cn("flex scroll-mt-[67px] flex-col", full ? "fixed inset-0 z-50 overflow-y-auto bg-[var(--wall)] p-1 lg:p-3" : "lg:min-h-[calc(100svh-4rem-3px)] lg:items-center lg:justify-center lg:py-3")}
      onClick={(event) => { if ((event.target as Element).closest('a[href^="#"]')) leaveFull(); }}>
      <section ref={frame} aria-label={words.section} onPointerDown={touch} onKeyDown={touch}
        className={cn("flex min-h-0 w-full flex-col border-y-[3px] border-[var(--ink)] lg:border-x-[3px]", full ? "lg:flex-1" : "lg:h-[clamp(33.75rem,calc((100svh-4rem)*0.8),41.25rem)] lg:w-[min(70rem,85vw)]")}
        style={{ "--who": `${Math.max(7, ...STAFF.map(({ name }) => name.length)) + 0.5}ch` } as CSSProperties}>
        {playing ? <button type="button" onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()} onClick={another} className="min-h-11 shrink-0 bg-[var(--wall)] px-3 py-1 font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{words.playing}</button> : null}
        {/* Read in the order it is seen: on a narrow screen what you can do comes before the room. */}
        {wide ? [header, body, team, bar] : asking || done ? [header, body, bar, team] : [header, bar, body, team]}
      </section>
    </div>
  );
}
