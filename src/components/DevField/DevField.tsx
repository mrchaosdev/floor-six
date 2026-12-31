import { useLayoutEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Check, CirclePause, Hand as Raised, Hourglass, Lightbulb, LoaderCircle, Pause, Play, Square, TriangleAlert, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { toggle } from "@/dev/crew";
import { useDesk } from "@/dev/desk";
import { callOf, inkOf } from "@/dev/faces";
import { setSettings, useSettings } from "@/dev/settings";
import type { Agent, AgentState, ControlAction, Mate, Skill } from "@/dev/wire";
import { shortName } from "@/team/cost";
import { DevFace } from "../DevFace";
import { DevHand } from "./DevHand";
import { DevItem } from "./DevItem";
import { CARRIED, DevShed } from "./DevShed";
import { DevSkill } from "./DevSkill";
import { DevTold } from "./DevTold";
import { SKY, scaleFor, under, wordsAt, type Shape } from "./draw";
import { handsOf } from "./hands";
import { useField } from "./useField";
import { isGoing, useTeam } from "./useTeam";

/** Each state has a shape of its own, so it can be told without the colours. */
const SIGNS: Record<AgentState, [LucideIcon, string]> = {
  waiting: [Hourglass, "text-[var(--dim)]"], thinking: [Lightbulb, "text-[var(--blue)]"], working: [LoaderCircle, "text-[var(--green)] [&_svg]:animate-[dev-turn_1.6s_linear_infinite] motion-reduce:[&_svg]:animate-none"],
  asking: [Raised, "bg-[var(--sun)] px-1 text-[#14182f]"], paused: [CirclePause, "text-[var(--dim)]"], done: [Check, "text-[var(--green)]"], stopped: [Square, "text-[var(--dim)]"], failed: [TriangleAlert, "bg-[var(--red)] px-1 text-[#14182f]"],
};
const ROLES: [string, Agent["role"]][] = [["hai", "lead"], ["teo", "coder"], ["tun", "coder"], ["ti", "coder"], ["bom", "checker"]];
/** Who is there while nobody knows the team. */
const USUAL = ROLES.map(([id, role]): Mate => ({ id, name: callOf(id), role, model: "", skills: [] }));
/** Somebody who has nothing to do with the job that is shown. */
const free = ({ id, name, role, model }: Mate): Agent => ({ id, name, role, model, state: "waiting", part: null, doing: "", waitsFor: [], spend: { input: 0, cached: 0, output: 0, usd: 0 }, skills: [] });
/** A row is never so low that heads touch, nor so high that the field falls apart. */
const LOW = 76, HIGH = 124;
/** The same for the plain list. */
const FLAT = 62, FULL = 84;

/** The team, in their field. Everybody has a row that grows with their work; press the words for more about them, or the person for the whip. Without the fun it is a plain list. Tools from the shed can be dropped on them. */
export function DevField() {
  const { book, words, link, tell, ask, crew: { crew, change } } = useDesk();
  const { agents: say, scene, crew: own } = words;
  const { skills, stays, fire } = useTeam();
  const { sound, fun, clothes } = useSettings();
  const sky = fun ? SKY : 0;
  const [ground, people, host] = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLDivElement>(null)];
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [open, setOpen] = useState<{ id: string; top: number } | null>(null);
  const [skill, setSkill] = useState<Skill | null>(null);
  const [told, setTold] = useState<Mate | null>(null);
  /** Over whom a tool is held right now. */
  const [aimed, setOver] = useState<string | null>(null);
  useLayoutEffect(() => {
    const box = host.current!;
    const look = () => setRoom({ width: box.clientWidth, height: box.clientHeight });
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  // The rest of the team stands by. Whoever was sent home is still there for as long as they work on something.
  const mates = crew?.mates ?? USUAL;
  const agents = useMemo(() => {
    const there = (book?.agents ?? []).filter(({ id, state }) => mates.some((mate) => mate.id === id) || (isGoing(book) && !["done", "stopped", "failed"].includes(state))), all = mates.map(({ id }) => id), order = [all[0], ...there.map(({ id }) => id).filter((id) => !all.includes(id)), ...all.slice(1)];
    return [...new Set(order)].map((id) => there.find((one) => one.id === id) ?? free(mates.find((one) => one.id === id)!));
  }, [book, mates]);
  const hands = useMemo(() => handsOf(book, agents, (id) => mates.find((mate) => mate.id === id)?.skills ?? [], { fun, clothes }), [book, agents, mates, fun, clothes]);
  const row = Math.max(fun ? LOW : FLAT, Math.min(fun ? HIGH : FULL, Math.floor((room.height - sky) / agents.length)));
  const scale = scaleFor(room.width, row);
  const shape: Shape = { width: room.width, height: Math.max(room.height, sky + row * agents.length), row, scale };
  const { said, strike, whip, treat, cheer } = useField({ fun, ground, people, book, hands, shape, words });

  const over = !isGoing(book);
  const paused = book?.job.state === "paused";
  const control = (action: ControlAction, agent: string | null) => link.call("POST", `/jobs/${book!.job.id}/control`, { action, agent }).catch(tell);
  const stop = async (agent: Agent | null) => {
    const yes = await ask({ title: agent ? say.stopAsk(agent.name) : say.stopAllAsk, text: agent ? say.stopText : say.stopAllText, answers: [{ id: "no", label: words.middle.cancel }, { id: "yes", label: say.stopAll, look: "danger" }] });
    if (yes === "yes") void control("stop", agent?.id ?? null);
  };
  const called = (id: string) => (id === "you" ? say.you : callOf(id, agents));
  const works = (id: string) => book?.agents.some((agent) => agent.id === id) ?? false;
  /** A tool from the shed, let go over somebody. */
  const drop = (event: DragEvent, id: string) => {
    event.preventDefault();
    setOver(null);
    const found = skills.find((one) => one.id === event.dataTransfer.getData(CARRIED)), mate = mates.find((one) => one.id === id);
    if (!found || !mate || mate.skills.includes(found.id)) return;
    change((old) => toggle(old, id, found));
    cheer(id, own.got[0]);
  };
  const shown = agents.find(({ id }) => id === open?.id);
  const layer = { width: shape.width, height: shape.height };

  return (
    <section aria-label={say.title} className="dev-field relative flex min-h-0 flex-1 flex-col bg-[#0d1230]">
      <div className="dev-field-head head">
        <h2 className="mr-auto">{say.title}</h2>
        {fun ? <button type="button" aria-pressed={sound} onClick={() => setSettings({ sound: !sound })} title={sound ? scene.quiet : scene.loud} aria-label={sound ? scene.quiet : scene.loud} className="icon">{sound ? <Volume2 size={13} /> : <VolumeX size={13} />}</button> : null}
        {over || book.job.state === "approval" ? null : <button type="button" onClick={() => void control(paused ? "resume" : "pause", null)} className="icon" title={paused ? say.resumeAll : say.pauseAll} aria-label={paused ? say.resumeAll : say.pauseAll}>{paused ? <Play size={13} /> : <Pause size={13} />}</button>}
        {over ? null : <button type="button" onClick={() => void stop(null)} className="icon hover:text-[var(--red)]" title={say.stopAllAsk} aria-label={say.stopAllAsk}><Square size={12} fill="currentColor" /></button>}
      </div>
      <div ref={host} onScroll={() => setOpen(null)} className="dev-field-rows min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <div style={{ height: shape.height }} className="dev-field-land relative overflow-hidden">
          {fun ? <canvas ref={ground} aria-hidden style={layer} className="absolute top-0 left-0" /> : null}
          <ul style={{ paddingTop: sky }} className="relative">
            {agents.map((agent, n) => {
              const here = works(agent.id), mate = mates.find(({ id }) => id === agent.id);
              const [Sign, look] = SIGNS[agent.state];
              const waits = here && agent.state === "waiting" ? agent.waitsFor.map(called) : [];
              const full = !here ? own.idle : !mate && agent.state !== "asking" ? own.leaving : waits.length ? say.waits(waits) : say.states[agent.state];
              // A long list would push out who it is about.
              const state = mate && waits.length > 2 ? `${say.waits(waits.slice(0, 1))} +${waits.length - 1}` : full;
              const files = book?.files[agent.id]?.files ?? [];
              // The plate is red then, and nobody should have to guess why.
              const red = hands.find(({ id }) => id === agent.id)?.red;
              const talks = said?.who === agent.id;
              const words = (
                <>
                  <span className="flex w-full items-center gap-1.5"><b className="shrink-0 text-[14px] font-semibold" style={{ color: inkOf(agent) }}>{agent.name}</b>{files.length ? <span className="code ml-auto shrink-0 text-[11px]"><span className="text-[var(--green)]">+{files.reduce((sum, file) => sum + file.added, 0)}</span> <span className="text-[var(--red)]">−{files.reduce((sum, file) => sum + file.removed, 0)}</span></span> : null}</span>
                  <span className="flex w-full items-center gap-1.5"><span title={full} className={cn("flex min-w-0 items-center gap-1 text-[12px] font-medium", here ? look : fun ? "text-[#d8b98f]" : "text-[var(--dim)]")}>{here ? <Sign size={12} aria-hidden className="shrink-0" /> : null}<span className="truncate">{state}</span></span>{mate?.skills.length ? <span role="img" aria-label={mate.skills.map((id) => skills.find((one) => one.id === id)?.name ?? id).join(", ")} title={mate.skills.map((id) => skills.find((one) => one.id === id)?.name ?? id).join(", ")} className="ml-auto flex shrink-0 gap-0.5">{mate.skills.slice(0, 4).map((id) => <DevItem key={id} id={id} />)}</span> : null}</span>
                  {talks ? <span className="max-w-full truncate text-[12px] font-medium text-white">“{said.text}”</span> : red && agent.state !== "asking" ? <span className="max-w-full truncate text-[12px] text-[#ffb3ad]">{own.red}</span> : <span title={agent.doing} className={cn("max-w-full truncate text-[12px]", fun ? "text-[#c9b3a4]" : "text-[var(--dim)]")}>{agent.doing || (here ? say.roles[agent.role] : `${say.roles[agent.role]}, ${shortName(agent.model)}`)}</span>}
                </>
              );
              const inside = "flex min-w-0 flex-1 flex-col items-start justify-center gap-px pr-4 pl-1.5 text-left leading-[1.35]";
              return (
                <li key={agent.id} style={{ height: row }} onDragOver={(event) => { if (mate && event.dataTransfer.types.includes(CARRIED)) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; setOver(agent.id); } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver((old) => (old === agent.id ? null : old)); }} onDrop={(event) => drop(event, agent.id)} className={cn("flex hover:bg-[#ffffff0d]", !fun && "border-b", open?.id === agent.id && "bg-[#ffffff17]", aimed === agent.id && "bg-[#ffd84d33] outline-2 -outline-offset-2 outline-[var(--sun)]")}>
                  {fun ? <button type="button" onClick={() => whip(agent.id)} style={{ width: wordsAt(scale) }} title={`${scene.whip}. ${scene.play}`} aria-label={`${scene.whip}: ${agent.name}`} className="shrink-0 cursor-crosshair" /> : <span className="grid w-14 shrink-0 place-items-center"><DevFace agent={agent} size={2} off={!here || agent.state === "stopped"} /></span>}
                  <button type="button" data-hand={agent.id} aria-expanded={open?.id === agent.id} onClick={() => setOpen((old) => (old?.id === agent.id ? null : { id: agent.id, top: Math.max(4, Math.min(30 + sky + row * n - host.current!.scrollTop, room.height * 0.35)) }))} style={{ paddingBottom: fun ? under(row) : 0 }} className={inside}>{words}</button>
                </li>
              );
            })}
          </ul>
          {fun ? <canvas ref={people} role="img" aria-label={scene.label} style={layer} className="pointer-events-none absolute top-0 left-0" /> : null}
        </div>
      </div>
      <DevShed skills={skills} onOpen={setSkill} />
      {strike && fun ? <div role="status" className="dev-field-strike absolute inset-x-2 bottom-14 z-10 grid gap-2 border border-[var(--sun)] bg-[var(--t0)] p-2.5"><p><b className="font-semibold text-white">{scene.strike}</b> {scene.strikeText}</p><button type="button" onClick={treat} className="key">{scene.treat}</button></div> : null}
      {shown && open ? <DevHand key={shown.id} agent={shown} mate={crew?.mates.find(({ id }) => id === shown.id)} skills={skills} top={open.top} working={works(shown.id)} going={!over && works(shown.id) && !["done", "stopped", "failed"].includes(shown.state)} onWhip={() => whip(shown.id)} onStop={() => void stop(shown)} stays={stays(shown.id)} onFire={() => void fire(shown.id, shown.name).then((gone) => { if (gone) setOpen(null); })} onTold={() => setTold(mates.find(({ id }) => id === shown.id) ?? null)} onCheer={(text) => cheer(shown.id, text)} onClose={(back) => { setOpen(null); if (back) host.current?.querySelector<HTMLElement>(`[data-hand="${shown.id}"]`)?.focus(); }} /> : null}
      {skill ? <DevSkill key={skill.id} skill={skill} onOpen={setSkill} onClose={() => setSkill(null)} /> : null}
      {told ? <DevTold mate={told} skills={told.skills.flatMap((id) => skills.find((one) => one.id === id) ?? [])} onClose={() => setTold(null)} /> : null}
    </section>
  );
}
