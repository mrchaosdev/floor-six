import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Menu, Pencil, Plus, X } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/cn";
import { Page } from "./Page";
import { Director, type View } from "./director";
import { Portrait } from "./Office";
import { Connect } from "./Connect";
import { Enough } from "./Enough";
import { Guide } from "./Guide";
import { lesson } from "./lesson";
import { keepTime } from "./clock";
import { PAINT } from "./paint";
import { ModelPick } from "./ModelPick";
import { PlanYourOwn } from "./Plan";
import { LOOKS, OFFICE_VI } from "./looks";
import { connected, liveCrew, liveReady, type Server } from "./live";
import { Terminal } from "./Terminal";
import { MODELS, listed, rateOf } from "./cost";
import { MAKER, MAKERS, NAME_LENGTH, STAFF, type Maker, type Role } from "./staff";

const CSS = `
.f6{font-family:"Bai Jamjuree",sans-serif}
.f6-big{font-family:"Handjet",sans-serif;font-weight:650;line-height:.9;text-wrap:balance}
.f6-say{font-family:"M PLUS 1 Code",monospace;font-weight:700;font-size:15px;line-height:1.25;text-align:center;color:var(--ink);background:#fff;border:3px solid var(--ink);padding:5px 9px 6px;margin-bottom:9px}
.f6-say::after{content:"";position:absolute;left:calc(50% - 5px);top:100%;width:9px;height:9px;background:#fff;border:3px solid var(--ink);border-width:0 3px 3px;clip-path:polygon(0 0,100% 0,100% 100%,0 100%)}
.f6-shout{background:#ffe26b}.f6-shout::after{background:#ffe26b}
.f6-say[hidden]{display:none}.f6 span[hidden]{display:none}
.f6-key{border:3px solid var(--ink);background:var(--hot);color:var(--on-hot);font-weight:600;box-shadow:0 5px 0 var(--ink);transition:translate .08s,box-shadow .08s,background-color .15s}
.f6-key:hover{background:var(--hot2)}
.f6-key:active{translate:0 4px;box-shadow:0 1px 0 var(--ink)}
.f6-key.plain{background:#fff;color:#26283a}.f6-key.plain:hover,.f6-key.plain:focus-visible{background:var(--cool)}
.f6-term{font-family:"M PLUS 1 Code",monospace;font-size:16px;line-height:1.45;background:var(--t0);color:var(--t4);scrollbar-color:var(--t3) transparent;scrollbar-width:thin}
.f6-term :is(button,select,a,.f6-log):focus-visible{outline:2px solid #ffdc5e;outline-offset:-2px}
.f6 .f6-term input:focus-visible{outline:none}
.f6-paper{font-family:"Bai Jamjuree",sans-serif;font-size:17px;line-height:1.4;background:#fff;color:#26283a;container-type:inline-size;scrollbar-color:#a3a6bd transparent}
.f6-paper :is(button):focus-visible{outline:3px solid var(--ink);outline-offset:2px}
.f6-run{animation:f6-run .7s linear infinite}.f6-back{animation-direction:reverse}
@keyframes f6-run{to{stroke-dashoffset:-14}}
@media (prefers-reduced-motion:reduce){.f6-run{animation:none}}
.f6-log p{overflow-wrap:anywhere}
.f6 :is(a,button,input,select,summary):focus-visible{outline:3px solid var(--ink);outline-offset:3px}
`;

const everyone = (maker: Maker) => Object.fromEntries(STAFF.map(({ id }) => [id, maker])) as Record<Role, Maker>;
/** Teams to pick with one click. In the mixed one nobody is checked by their own maker. */
const TEAMS: { id: Maker | "mix"; makers: Record<Role, Maker> }[] = [
  ...MAKERS.map((id) => ({ id, makers: everyone(id) })),
  { id: "mix", makers: { lead: "claude", gather: "gemini", analyse: "claude", make1: "claude", make2: "gemini", review: "gpt" } },
];

function useDirector() {
  const still = useReducedMotion() ?? false;
  const [director] = useState(() => new Director());
  const [view, setView] = useState<View>(director.view);
  useEffect(() => {
    director.still = still;
    director.onView = setView;
  }, [director, still]);
  useEffect(() => keepTime(director), [director]);
  return [director, view] as const;
}

/** You talk to the lead, the lead makes a task board, and you watch the others do it. */
export function FloorSix() {
  const follow = useRef<Role | null>(null);
  const [followed, setFollowed] = useState<Role | null>(null);
  const [open, setOpen] = useState(false);
  const [askFirst, setAskFirst] = useState(true);
  const [server, setServer] = useState<Server | null | undefined>(undefined);
  const [director, view] = useDirector();
  const { away, look, models } = view;
  const { ui, people } = look;
  const words = lesson(look.lang);
  const price = (id: Role) => {
    const { maker, tier } = director.model(id);
    const found = rateOf(MODELS[maker][tier]);
    return found ? ui.price(listed(found.input, look.lang), listed(found.output, look.lang)) : words.cost.noPrice;
  };
  const watch = (id: Role | null) => { follow.current = id; setFollowed(id); };

  const ask = useCallback(async () => {
    const answer = await liveReady(director.look.lang);
    // The server may use other models than the usual ones.
    for (const maker of MAKERS) if (answer?.models?.[maker]) Object.assign(MODELS[maker], answer.models[maker]);
    setServer(answer);
    // A job on the floor outlives a bad moment of the server: it waits, and nothing finished is thrown away.
    if (director.view.live && !answer?.live && director.view.phase !== "idle") return answer;
    director.connect(connected(answer));
    if (Boolean(answer?.live) !== director.view.live) director.setCrew(answer?.live ? liveCrew : director.script);
    return answer;
  }, [director]);
  useEffect(() => { void ask(); }, [ask]);
  useEffect(() => {
    const back = () => director.retry();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [director]);
  // ?look=night or ?look=farm opens that one straight away.
  useEffect(() => { const wanted = Object.values(LOOKS).find(({ id }) => id === new URLSearchParams(location.search).get("look")); if (wanted) director.setLook(wanted); }, [director]);

  // Real answers cost money and live only on this page, so leaving halfway asks first.
  const paid = view.live && (view.phase === "working" || view.phase === "merging");
  useEffect(() => {
    if (!paid) return;
    const stay = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [paid]);

  const looks = (
    <div className="flex w-fit gap-3">
    <div role="group" aria-label="Look" className="flex w-fit border-[3px] border-[var(--ink)] bg-white font-semibold whitespace-nowrap">
      {Object.values(LOOKS).map((item) => <button key={item.id} type="button" aria-pressed={look.id === item.id} onClick={() => { if (item.id !== look.id) director.setLook(item.id === "office" && look.lang === "vi" ? OFFICE_VI : item); }} className="px-3 py-1 hover:bg-[var(--cool)] aria-pressed:bg-[var(--ink)] aria-pressed:text-white">{item.id === "office" && look.lang === "vi" ? OFFICE_VI.name : item.name}</button>)}
    </div>
    {look.id === "office" ? <button type="button" lang={look.lang === "vi" ? "en" : "vi"} aria-label={look.lang === "vi" ? "English" : "Tiếng Việt"} onClick={() => director.setLook(look.lang === "vi" ? LOOKS.office : OFFICE_VI)} className="px-1 font-semibold underline decoration-[3px] underline-offset-4 hover:no-underline">{look.lang === "vi" ? "EN" : "VI"}</button> : null}
    </div>
  );

  return (
    <Page
      fonts={["Handjet:wght@500..700", "Bai+Jamjuree:wght@400;500;600", "M+PLUS+1+Code:wght@400..700"]}
      className="f6 text-[18px] leading-normal"
      theme={{
        ...look.colors, "--background": look.colors["--wall"], "--surface": "#ffffff", "--foreground": "#26283a", "--muted": "#4c4f66",
        "--border": look.colors["--ink"], "--border-strong": look.colors["--ink"], "--primary": look.colors["--hot"],
      }}
    >
      <style>{CSS}</style>
      <div lang={look.lang}>
      <header className="sticky top-0 z-40 border-b-[3px] border-[var(--ink)] bg-[var(--wall)]">
        <div className="flex h-16 items-center gap-6 px-5 sm:px-8">
          <a href="#floor" className="f6-big mr-auto text-[2rem]" style={{ textWrap: "nowrap" }}>{look.brand}</a>
          <nav aria-label="Floor Six" className="hidden items-center gap-6 font-medium whitespace-nowrap xl:flex">
            {ui.links.map(([id, label]) => <a key={id} href={`#${id}`} className="decoration-[3px] underline-offset-[6px] hover:underline">{label}</a>)}
          </nav>
          <div className="hidden sm:block">{looks}</div>
          <a href="#plan" className="hidden border-[3px] border-[var(--ink)] bg-[var(--ink)] px-4 py-1 font-semibold whitespace-nowrap text-white hover:bg-white hover:text-[#26283a] md:block">{ui.hire}</a>
          <button type="button" aria-expanded={open} aria-controls="f6-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} className="-mr-2 -ml-3 grid size-11 place-items-center xl:hidden">{open ? <X /> : <Menu />}</button>
        </div>
        {open ? <nav id="f6-menu" aria-label="Pages" className="grid px-5 pb-5 xl:hidden">{[...ui.links, ["plan", ui.hire]].map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setOpen(false)} className="f6-big py-2.5 text-4xl">{label}</a>)}</nav> : null}
      </header>

      <main>
        <section id="floor" className="scroll-mt-16">
          <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-3 px-5 pt-6 pb-5 sm:px-8">
            <h1 className="f6-big text-[clamp(3.2rem,5.6vw,6rem)]">{ui.title}</h1>
            <p className="max-w-[42ch] text-xl leading-snug">{ui.intro}</p>
            <div className="sm:hidden">{looks}</div>
          </div>
          <Guide key={look.id + look.lang} director={director} view={view} />
          <Terminal director={director} view={view} server={server} followed={followed} follow={follow} onWatch={watch} />
        </section>

        <Timesheet view={view} />

        <Enough look={look} />

        <PlanYourOwn key={look.lang} director={director} view={view} />

        <section id="staff" className="scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-[var(--cool)] px-5 py-16 sm:px-8 lg:py-24">
          <h2 className="f6-big max-w-[17ch] text-[clamp(2.8rem,6vw,6rem)]">{ui.staffTitle}</h2>
          <p className="mt-5 max-w-[54ch] text-xl">{ui.staffIntro}</p>
          <div className="mt-8 grid gap-4 border-[3px] border-[var(--ink)] bg-white px-5 py-4 text-[#26283a] lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-x-10">
            <div><h3 className="f6-big text-3xl">{words.makers.title}</h3><p className="mt-1 max-w-[62ch]">{words.makers.intro}</p></div>
            <div role="group" aria-label={words.makers.title} className="flex flex-wrap gap-3 pb-1">
              {TEAMS.map(({ id, makers: team }) => {
                const needs = [...new Set(Object.values(team))].filter((maker) => !view.ready.includes(maker));
                const on = STAFF.every((item) => view.makers[item.id] === team[item.id]);
                return <button key={id} type="button" aria-pressed={on} disabled={needs.length > 0} title={needs.length ? `${needs.map((maker) => MAKER[maker].name).join(", ")}: ${words.makers.noKey}` : undefined} onClick={() => director.setMakers(team)} className={cn("f6-key px-4 py-1.5 disabled:pointer-events-none disabled:opacity-50", !on && "plain")}>{id === "mix" ? words.makers.mix : words.makers.all(MAKER[id].name)}</button>;
              })}
            </div>
          </div>
          <ul className="mt-10 border-t-[3px] border-[var(--ink)]">
            {STAFF.map(({ id, name }) => {
              const off = away.includes(id);
              const { job, body, never } = people[id];
              return (
                <li key={id} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-b-2 border-[var(--ink)]/40 py-3.5 lg:grid-cols-[4rem_13rem_minmax(0,1fr)_16rem_10rem]">
                  <Portrait id={id} size={4} off={off} />
                  <div><Rename key={name} name={name} label={ui.rename} taken={look.words[look.lang].taken} onRename={(next) => director.rename(id, next)} /><p className="font-semibold">{job}</p></div>
                  <p className="order-last col-span-3 max-w-[56ch] leading-snug lg:order-none lg:col-span-1">{body} <b className="font-semibold">{never}.</b></p>
                  <label className="order-last col-span-3 text-base lg:order-none lg:col-span-1">
                    <span className="sr-only">{ui.model}, {name}</span>
                    <ModelPick view={view} label={`${ui.model}, ${name}`} value={director.model(id)} top={id === "lead" ? "opus" : models.lead} onPick={(tier, maker) => director.setModel(id, tier, maker)} className="block w-full cursor-pointer border-[3px] border-[var(--ink)] bg-white px-2.5 py-1.5 text-lg font-semibold" />
                    {price(id)}
                  </label>
                  <p className="text-right font-semibold">{id === "lead" ? ui.neverOff : <button type="button" aria-pressed={off} onClick={() => director.setHired(id, off)} className="underline decoration-[3px] underline-offset-4 hover:no-underline">{off ? ui.back : ui.off}</button>}</p>
                </li>
              );
            })}
          </ul>
          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
            <p className="mr-auto text-xl font-semibold">{ui.before}</p>
            <div role="radiogroup" aria-label={ui.before} className="flex gap-3">
              {[[true, ui.askMe], [false, ui.justRun]].map(([value, label]) => <button key={String(label)} type="button" role="radio" aria-checked={askFirst === value} onClick={() => { director.askFirst = value as boolean; setAskFirst(value as boolean); if (!value && view.phase === "asking") director.approve(); }} className={cn("f6-key px-4 py-1.5", askFirst !== value && "plain")}>{label}</button>)}
            </div>
          </div>
        </section>

        <Connect look={look} server={server} onChange={ask} />

        <section id="questions" className="scroll-mt-16 border-t-[3px] border-[var(--ink)] bg-white px-5 py-16 sm:px-8 lg:py-24">
          <div className="grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
            <h2 className="f6-big text-[clamp(2.8rem,5.4vw,5.4rem)]">{ui.askedTitle}</h2>
            <div>{ui.asked.map(([q, a]) => (
              <details key={q} className="group border-b-[3px] border-[var(--ink)]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-xl font-semibold [&::-webkit-details-marker]:hidden">{q}<Plus className="shrink-0 transition-transform group-open:rotate-45" /></summary>
                <p className="max-w-[58ch] pb-5">{a}</p>
              </details>
            ))}</div>
          </div>
        </section>
      </main>

      <footer className="border-t-[3px] border-[var(--ink)] bg-[var(--t0)] text-white">
        <div className="grid gap-10 px-5 pt-14 pb-28 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <p className="f6-big max-w-[14ch] text-5xl sm:text-6xl">{ui.foot}</p>
          <nav aria-label="Footer"><ul className="grid gap-1">{ui.links.map(([id, label]) => <li key={id}><a href={`#${id}`} className="underline-offset-4 hover:underline">{label}</a></li>)}</ul></nav>
          <address className="not-italic">Floor Six, 6 Sample Street<br /><a href="mailto:hello@example.com" className="underline underline-offset-4">hello@example.com</a><br /><span className="mt-3 block text-[var(--t4)]">{ui.made} <a href="https://kenney.nl" className="underline underline-offset-4">Kenney</a>.</span></address>
        </div>
      </footer>
      </div>
    </Page>
  );
}

/** A name you can type over. Enter or leaving the field keeps it, Escape does not, and an empty one brings the first name back. */
function Rename({ name, label, taken, onRename }: { name: string; label: string; taken: (name: string) => string; onRename: (name: string) => boolean }) {
  const [typed, setTyped] = useState(name);
  const [problem, setProblem] = useState("");
  const drop = useRef(false);
  const keep = () => {
    if (drop.current || typed === name) { drop.current = false; setTyped(name); return setProblem(""); }
    if (!onRename(typed)) { setProblem(taken(typed.trim())); return setTyped(name); }
    setProblem("");
    // Cleaned up to the name it already was: nothing re-renders, so show it again.
    setTyped(name);
  };
  return (
    <h3>
      <span className="sr-only">{name}</span>
      <label className="group flex w-full max-w-[13rem] cursor-text items-center gap-2 border-b-[3px] border-dashed border-[var(--ink)]/40 focus-within:border-solid focus-within:border-[var(--ink)] hover:border-[var(--ink)]">
        <input aria-label={`${label} ${name}`} value={typed} maxLength={NAME_LENGTH} spellCheck={false} autoComplete="off" onChange={(event) => { setTyped(event.target.value); setProblem(""); }} onBlur={keep}
          onKeyDown={(event) => { if (event.key === "Escape") drop.current = true; if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur(); }} className="f6-big w-full min-w-0 bg-transparent py-0.5 text-4xl" />
        <Pencil size={18} aria-hidden className="shrink-0" />
      </label>
      <span role="status" className="block text-base font-normal">{problem}</span>
    </h3>
  );
}

/** How well they worked together, counted from the bars. */
function Together({ view }: { view: View }) {
  const busy = view.bars.filter((bar) => bar.kind !== "wait" && bar.to !== null);
  const most = Math.max(0, ...busy.map((bar) => busy.filter((other) => other.from <= bar.from && other.to! > bar.from).length));
  const waited = view.bars.reduce((sum, bar) => sum + (bar.kind === "wait" && bar.to !== null ? bar.to - bar.from : 0), 0);
  const back = view.bars.filter((bar) => bar.kind === "fix").length;
  const values = [most, `${Math.round(waited)}s`, back];
  return (
    <dl className="mt-7 flex flex-wrap gap-x-12 gap-y-5">
      {view.look.ui.together.map((label, i) => <div key={label}><dt>{label}</dt><dd className="f6-big text-6xl">{values[i]}</dd></div>)}
    </dl>
  );
}

/** The run above, drawn as it happens. */
function Timesheet({ view }: { view: View }) {
  const { ui } = view.look;
  const [now, setNow] = useState(0);
  const span = Math.max(30, ...view.bars.map((bar) => bar.to ?? view.time), view.time);
  const live = useMemo(() => ({ at: performance.now(), time: view.time }), [view.time]);
  const running = view.bars.some((bar) => bar.to === null) && !view.striking;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, [running]);
  const time = Math.min(span, live.time + (running ? Math.max(0, now - live.at) / 1000 : 0));

  return (
    <section id="timesheet" className="scroll-mt-16 px-5 py-16 sm:px-8 lg:py-24">
      <h2 className="f6-big max-w-[16ch] text-[clamp(2.8rem,6vw,6rem)]">{ui.sheetTitle}</h2>
      <p className="mt-5 max-w-[50ch] text-xl">{ui.sheetIntro}</p>
      <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">{(Object.keys(PAINT) as (keyof typeof PAINT)[]).map((kind) => <li key={kind} className="flex items-center gap-2"><i className="size-4 border-2 border-[var(--ink)]" style={{ background: PAINT[kind] }} />{ui.kinds[kind]}</li>)}</ul>
      <div className="mt-5 border-[3px] border-[var(--ink)] bg-white">
        {STAFF.map(({ id, name }) => (
          <div key={id} className="grid items-center border-b-2 border-[var(--ink)]/20 last:border-0" style={{ gridTemplateColumns: `${Math.max(5.4, 1.6 + 0.66 * Math.max(...STAFF.map((item) => item.name.length)))}rem 1fr` }}>
            <span className="px-3 font-semibold whitespace-nowrap">{name}</span>
            <div className="relative h-12 border-l-2 border-[var(--ink)]/20">
              {view.bars.filter((bar) => bar.who === id).map((bar) => (
                <span key={`${bar.from}-${bar.label}`} title={bar.label} className="absolute top-2.5 h-7 border-2 border-[var(--ink)]" style={{ left: `${(bar.from / span) * 100}%`, width: `max(5px, ${(((bar.to ?? Math.max(time, bar.from)) - bar.from) / span) * 100}%)`, background: PAINT[bar.kind] }}><span className="sr-only">{ui.kinds[bar.kind]}: {bar.label}</span></span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <Together view={view} />
      <p className="mt-6 text-[var(--muted)]">{view.live ? ui.liveNote : ui.scriptNote}</p>
    </section>
  );
}

export default FloorSix;
