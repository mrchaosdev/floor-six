import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FastForward, Gift, Maximize, Minimize, Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/cn";
import { lesson } from "@/content/lesson";
import { workspace } from "@/content/workspace";
import type { Director, View } from "@/team/director";
import { liveCrew, type Server } from "@/team/live";
import { pastJobs } from "@/team/past";
import { STAFF, type Role } from "@/team/staff";
import { useLater } from "@/lib/later";
import { partOf } from "../Flow/partOf";
import { useSentence } from "../Guide/useSentence";
import { Office } from "../Office";
import { isNew } from "../Welcome/seen";
import { Ask } from "./Ask";
import { DESK, PAST, SHARED, WELCOME } from "./desk";
import type { Tab } from "./Details";
import { Field } from "./Field";
import { Steps } from "./Steps";
import { useDemo } from "./useDemo";
import { useFullScreen } from "./useFullScreen";
import { usePanel } from "./usePanel";
import { useFinished, wrote } from "./useFinished";
import { useSharedResult } from "./useSharedResult";
import { useOpenJob } from "./useOpenJob";
import { useWide } from "./useWide";
import { useZoom } from "./useZoom";

const SPIN = ["|", "/", "-", "\\"];

/**
 * The place where a job is done, one thing at a time: a question, then the split to say yes to, then the room at work,
 * then the result. The rest waits behind one button.
 */
export function Workspace({ director, view, server, held: waits, shown }: { director: Director; view: View; server: Server | null | undefined; held: boolean; shown: boolean }) {
  const [linked, sent, closeSent] = useSharedResult();
  const held = waits || linked;
  const [beat, setBeat] = useState(0);
  const [fast, setFast] = useState(false);
  const [sound, setSound] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("chat");
  const [wanted, setWanted] = useState(false);
  const [hushed, setHushed] = useState(false);
  /** What is open under the room on a wide screen: the map while they work and the result after, unless you picked something. */
  const [under, setUnder] = useState<Tab | null>(null);
  /** The card to take the result along, or to write on it. It hangs here so that no other layout, as on printed paper, takes it away. */
  const [taking, setTaking] = useState<"" | "take" | "fill">("");
  const [peek, setPeek] = useState(false);
  /** The last thing said about the job you put away, so it is not repeated under the question. */
  const [cleared, setCleared] = useState<number | null>(null);
  const follow = useRef<Role | null>(null);
  const [followed, setFollowed] = useState<Role | null>(null);
  const outer = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLElement>(null);
  const [full, toggleFull, leaveFull] = useFullScreen(outer);
  // Another page is not to be opened behind a room that covers it.
  useEffect(() => { if (!shown) leaveFull(); }, [shown, leaveFull]);
  const wide = useWide();
  const { phase, plan, chat } = view;
  /** Your earlier jobs lie under the question, once there are any. */
  const [past, setPast] = useState(() => pastJobs().length);
  useEffect(() => { if (phase === "idle") setPast(pastJobs().length); }, [phase]);
  const history = useLater(PAST, phase === "idle" && past > 0 && !view.back);
  const [openJob, dropOpen] = useOpenJob(director, view);
  /** Nobody who comes back, or who came for something of their own, gets the guide. */
  const [fresh, setFresh] = useState(() => isNew() && past === 0 && openJob === null);
  const welcome = useLater(WELCOME, fresh && shown);
  const { typed, type, touch, playing } = useDemo(director, view, server, held || openJob !== null || past > 0 || view.back !== null || fresh, frame);
  const sentence = useSentence(view);
  const { ui, id } = view.look;
  const words = workspace(view.look);
  /** The first page stays up for the moment it may take to fetch the desks. */
  const desks = useLater(DESK, phase !== "idle" || view.back !== null);
  const job = useFinished(director, view, desks);
  const before = phase === "idle" || !desks;
  const done = phase === "done";
  const asking = phase === "asking";
  const zoom = useZoom(frame, wide && (full || !before));
  const stuck = view.stuck.length > 0;
  const running = phase === "planning" || phase === "working" || phase === "merging";
  // The split to approve, the result and a part that is stuck go on top. What you had open comes back after.
  useEffect(() => setHushed(asking || done || stuck), [asking, done, stuck]);
  useEffect(() => { setPeek(false); setTaking(""); }, [done]);
  useEffect(() => setUnder(null), [done, view.job]);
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
  /** Brings the whole frame into view, and leaves the page alone where it already is. */
  const see = () => requestAnimationFrame(() => outer.current?.scrollIntoView({ behavior: behave(), block: wide ? "nearest" : "start" }));
  const behave = () => (director.still ? "auto" : "smooth");

  const send = (text: string) => {
    if (!text.trim()) return;
    touch();
    const first = director.view.phase === "idle";
    type("");
    void director.listen(text.trim());
    // A new job brings the whole frame into view.
    if (first) see();
  };
  const show = (next: Tab) => { setTab(next); setWanted(true); setHushed(false); toPanel(); };
  /** Someone picked, in the room or in the row under it: what they were given, on the map. */
  const open = (who: Role) => { if (!plan) return; setPicked(partOf(plan, who)); watch(who); if (wide) setUnder("map"); else show("map"); };
  const another = () => {
    touch();
    setCleared(director.view.chat.at(-1)?.id ?? null);
    director.setCrew(director.crew);
    requestAnimationFrame(() => document.getElementById("f6-ask")?.focus());
  };
  const onward = () => {
    if (!openJob) return;
    touch();
    // An example goes on for free, also when real agents are connected.
    if (openJob.real !== view.live) director.setCrew(openJob.real ? liveCrew : director.script);
    void director.resume(openJob);
    see();
  };
  const last = chat.at(-1);
  const note = before && chat.length > 1 && last?.from === "lead" && last.id !== cleared ? last.text : "";
  const small = "f6-key plain mb-1 flex min-h-11 min-w-11 items-center justify-center gap-2 px-2.5";
  const fill = <button type="button" aria-pressed={full} aria-label={full ? words.leave : words.full} title={full ? words.leave : words.full} onClick={toggleFull} className={cn(small, "max-[22rem]:hidden")}>{full ? <Minimize size={19} /> : <Maximize size={19} />}</button>;
  const over = "absolute top-2 bg-[var(--t0)] hover:text-white";
  /** Cards in the middle of the room on a wide screen, above it on a narrow one. */
  /** The room is something to glance at, so on a wide screen it stays small and leaves the space to the job. */
  const strip = "lg:w-[26rem] xl:w-[34rem]";
  const top = "lg:absolute lg:inset-0 lg:z-10";

  /** On a tablet the room and the team share a row while everyone is at work. */
  const beside = !wide && !before && !asking && !done && !details;

  const header = before ? null : (
    <desks.Guide key="steps" view={view} sentence={wide ? sentence : undefined}>
      {running || view.paused ? <button type="button" onClick={() => director.pause(!view.paused)} className={small}>{view.paused ? <Play size={17} /> : <Pause size={17} />}{view.paused ? lesson(view.look.lang).go : lesson(view.look.lang).pause}</button> : null}
      {done ? null : <button type="button" onClick={() => send(view.look.lang === "vi" ? "Dừng" : "Stop")} className={small}><Square size={15} fill="currentColor" />{words.stop}</button>}
      {done && !wide ? null : fill}
    </desks.Guide>
  );
  const room = (
    <>
      <Office director={director} follow={follow} className="h-full" label={ui.room} onPick={open} />
      {!running ? null : id === "night" ? (
        <button type="button" aria-pressed={!sound} aria-label="Tắt tiếng" title="Tắt tiếng" onClick={() => { director.sound = !sound; setSound(!sound); }} className={cn(over, "right-2 grid size-11 place-items-center text-white/80")}>{sound ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
      ) : id === "farm" ? (
        <div className="workspace-treats absolute top-2 left-2 flex gap-2">
          <button type="button" disabled={view.striking} onClick={() => director.hurry()} className="flex min-h-11 items-center gap-1.5 bg-[var(--t0)] px-3 font-semibold text-white enabled:hover:bg-[var(--hot)] disabled:opacity-60"><FastForward size={17} />{ui.hurry}</button>
          <button type="button" onClick={() => director.treat()} className={cn("flex min-h-11 items-center gap-1.5 px-3 font-semibold", view.striking ? "bg-[var(--hot2)] text-[var(--on-hot)]" : "bg-[var(--t0)] text-white hover:bg-[var(--hot)]")}><Gift size={17} />{ui.treat}</button>
        </div>
      ) : <button type="button" aria-pressed={fast} aria-label={ui.hurry} title={ui.hurry} onClick={() => { director.rate = fast ? 1 : 3; setFast(!fast); }} className={cn(over, "right-2 grid size-11 place-items-center text-white aria-pressed:bg-[var(--cool)] aria-pressed:text-[var(--t0)]")}><FastForward size={18} /></button>}
    </>
  );
  const body = (
    <div key="body" className={cn("workspace-body", "flex min-h-0 flex-1 flex-col", before && "lg:flex-row", beside && "md:!col-span-1")}>
      {before ? <Ask back={desks && view.back ? <desks.Back director={director} back={view.back} typed={typed} onType={type} onSend={send} /> : null} full={full} director={director} view={view} server={server} typed={typed} onType={type} onSend={send} note={note} open={openJob} onOpen={onward} onDrop={() => { touch(); dropOpen(); }} past={past} onPast={() => { leaveFull(); requestAnimationFrame(() => document.getElementById("f6-past")?.scrollIntoView({ behavior: behave() })); }} /> : null}
      <div className={cn("workspace-stage", "relative flex min-h-0 min-w-0 flex-1 flex-col bg-[var(--t0)]", before && cn("lg:flex-none", strip))}>
        {desks && asking && plan ? <div className={cn("workspace-approve", top, "flex justify-center bg-[var(--t1)]/70 p-2 lg:items-center lg:p-3")}><desks.Approve director={director} view={view} plan={plan} typed={typed} onType={type} onSend={send} /></div> : null}
        {desks && stuck && !asking ? <div className={cn("workspace-stuck", top, "flex min-h-0 justify-center p-2 lg:items-center lg:p-3")}><div className="workspace-stuck-box f6-term flex max-h-full min-h-0 w-full flex-col p-1.5 lg:w-[34rem]"><desks.StuckBox director={director} view={view} /></div></div> : null}
        {desks && result && plan ? (
          <section id="papers" aria-label={words.ready} className={cn("workspace-result", top, "f6-term flex h-[34rem] min-h-0 scroll-mt-20 flex-col lg:h-auto")}><desks.Papers director={director} view={view} plan={plan} job={job} onAnother={another} onTake={setTaking} /></section>
        ) : null}
        {desks && details ? <div className={cn("workspace-details", top, "bg-[var(--t0)]")}><desks.Details director={director} view={view} spin={spin} tab={tab} onTab={setTab} picked={picked} onPick={setPicked} followed={followed} onWatch={watch} /></div> : null}
        {/* The room stays where it is, because it is also what keeps the office day going. */}
        <div className={cn("workspace-room", "f6-dark relative isolate z-0 h-[14rem] min-w-0 shrink-0 lg:min-h-0", before ? "lg:h-[17rem]" : "lg:h-auto lg:flex-1", (details || result) && "max-lg:hidden lg:invisible")}>
          {room}
          {before ? <div className="workspace-full absolute top-2 left-2">{fill}</div> : null}
        </div>
        {before ? <Steps look={view.look} /> : null}
      </div>
    </div>
  );
  const team = before || result || details ? null : <desks.Team key="team" beside={beside} director={director} view={view} followed={followed} onPick={(who) => { if (followed === who) watch(null); else open(who); }} />;
  const bar = before ? null : (
    <desks.Bar key="bar" view={view} sentence={sentence} typed={typed} onType={type} onSend={send} field={!asking} details={details}
      onDetails={() => { if (details) setWanted(false); else show(tab); }} room={peek} onRoom={done && !details ? () => setPeek(!peek) : null} />
  );

  /** On a wide screen everything is alive at once: the talk on the left, the room and who does what in the middle, the work underneath. */
  const desk = desks ? (
    <div key="desk" className="workspace-desk f6-term flex min-h-0 flex-1">
      <div className="workspace-chat flex w-[20rem] shrink-0 flex-col border-r-2 border-[var(--t2)] xl:w-[24rem]">
        <desks.Talk director={director} view={view} />
        {asking && plan ? <desks.Approve slim director={director} view={view} plan={plan} typed={typed} onType={type} onSend={send} /> : null}
        {stuck && !asking ? <div className="workspace-chat-stuck flex max-h-[60%] min-h-0 shrink-0 flex-col p-1.5"><desks.StuckBox director={director} view={view} /></div> : null}
        <div className={cn("workspace-chat-field", "shrink-0 px-2 pb-2", asking ? "bg-[var(--soft)]" : "pt-2")}><Field lang={view.look.lang} value={typed} onChange={type} onSend={() => send(typed)} label={asking ? words.orChange : words.change} send={words.send} /></div>
      </div>
      <div className="workspace-work flex min-w-0 flex-1 flex-col">
        <div className={cn("workspace-strip", "flex shrink-0", done ? "h-[17rem] [@media(max-height:50rem)]:hidden" : "h-[17rem]")}>
          <div className={cn("workspace-strip-room", "f6-dark relative isolate z-0 shrink-0", strip)}>{room}</div>
          <div className="workspace-side @container min-w-0 flex-1 border-l-2 border-[var(--t2)]"><div className="workspace-side-body flex h-full flex-col @md:flex-row">
            <desks.Team slim director={director} view={view} followed={followed} onPick={(who) => { if (followed === who) watch(null); else open(who); }} />
            <div className="workspace-side-log min-h-0 min-w-0 flex-1"><desks.Log slim director={director} view={view} followed={followed} onWatch={watch} /></div>
          </div></div>
        </div>
        <div className="workspace-under min-h-0 flex-1 border-t-2 border-[var(--t2)]">
          <desks.Details slim director={director} view={view} spin={spin} tab={under ?? (done ? "files" : "map")} onTab={setUnder} picked={picked} onPick={setPicked} followed={followed} onWatch={watch} job={job} onAnother={another} onTake={setTaking} />
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div id="floor" ref={outer} className={cn("workspace", "flex scroll-mt-[67px] flex-col", full && "fixed inset-0 z-50 overflow-y-auto bg-[var(--wall)] p-1 lg:p-3")}>
      {fresh && shown && !held && welcome ? <welcome.Welcome view={view} onDone={() => setFresh(false)} /> : null}
      <section ref={frame} aria-label={words.section} onPointerDown={touch} onKeyDown={touch}
        className={cn("workspace-frame", "flex min-h-0 w-full flex-col border-y-[3px] border-[var(--ink)] [&>*]:[zoom:var(--zoom)]", beside && "md:grid md:grid-cols-[26rem_minmax(0,1fr)] md:[&>*]:col-span-2", full ? "lg:flex-1 lg:border-x-[3px]" : before ? "lg:min-h-[clamp(28rem,calc(100svh-14.2rem),52rem)]" : "lg:h-[clamp(40rem,calc(100svh-9.75rem),62rem)]")}
        style={{ "--who": `${Math.max(7, ...STAFF.map(({ name }) => name.length)) + 0.5}ch`, "--zoom": zoom } as CSSProperties}>
        {playing ? <button type="button" onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()} onClick={another} className="min-h-11 shrink-0 bg-[var(--wall)] px-3 py-1 font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{words.playing}</button> : null}
        {/* Read in the order it is seen: on a narrow screen what you can do comes before the room. */}
        {wide ? (before ? [header, body] : [header, desk]) : asking || done ? [header, body, bar, team] : [header, bar, body, team]}
      </section>
      {desks && taking && job && plan ? <desks.Card title={desks.takeaway(job.lang).take} close={ui.close} onClose={() => setTaking("")}><desks.TakeHome job={job} filling={taking === "fill"} onEdit={(next) => wrote(director, plan, next)} /></desks.Card> : null}
      {sent && SHARED.now ? <SHARED.now.SharedResult job={sent} lang={view.look.lang} onKeep={() => setPast(pastJobs().length)} onClose={closeSent} /> : null}
      {before && past && !view.back && history && !full ? <history.History key={view.look.lang} lang={view.look.lang} onRedo={(ask) => { send(ask); see(); }} onGone={() => setPast(0)} /> : null}
    </div>
  );
}
