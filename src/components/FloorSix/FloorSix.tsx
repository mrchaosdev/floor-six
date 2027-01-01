import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { otherTongue } from "@/content/job-addresses";
import { LOOKS, officeIn } from "@/content/looks";
import { aboutPage } from "@/content/pages";
import { beforeDesk } from "@/dev/door";
import { useLater } from "@/lib/later";
import { connected, liveCrew, liveReady, type Server } from "@/team/live";
import { MODELS } from "@/team/cost";
import { toJob, type OwnPlan } from "@/team/own";
import { MAKERS } from "@/team/staff";
import { Page } from "../Page";
import { swapIn } from "../PlanYourOwn/saved";
import { JobBar } from "../JobBar";
import { Newer } from "../Newer";
import { CSS } from "./css";
import { ROOMS } from "./rooms-later";
import { useDirector } from "./useDirector";
import { usePage } from "./usePage";
import { useSharedPlan } from "./useSharedPlan";

// What only some people open is fetched when they do.
const SharedPlan = lazy(() => import("../PlanCard").then((all) => ({ default: all.SharedPlan })));
const DevDesk = lazy(() => Promise.all([import("../DevDesk"), import("@/styles/dev.css"), beforeDesk()]).then(([all]) => ({ default: all.DevDesk })));

/** The Rust server opens the page with ?dev=1, which goes straight to the desk. */
const DEV = new URLSearchParams(location.search).get("dev") === "1";

/** Six pages, one more for every ready-made job, and one team. The room is always there, also behind another page, so a job goes on while you look around. Only the desk of the developer takes its place. */
export function FloorSix() {
  const [server, setServer] = useState<Server | null | undefined>(undefined);
  const [director, view] = useDirector();
  const [page, go] = usePage();
  const [shared, closeShared] = useSharedPlan();
  const [given, setGiven] = useState<{ plan?: OwnPlan; count: number }>({ count: 0 });
  const { look } = view;
  // The page of a job knows its own title.
  useEffect(() => { if (typeof page === "string") document.title = aboutPage(page, look.lang).title; }, [page, look.lang]);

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
  useEffect(() => { const asked = new URLSearchParams(location.search).get("look") ?? (DEV ? "night" : null); const wanted = Object.values(LOOKS).find(({ id }) => id === asked); if (wanted) director.setLook(wanted); }, [director]);

  // The page of a job is written in one language. Picking the other one opens its twin; coming to it brings the office along.
  const spoken = useRef(look.lang);
  useEffect(() => {
    const picked = spoken.current !== look.lang;
    spoken.current = look.lang;
    if (typeof page === "string" || page.lang === look.lang) return;
    if (picked) go(otherTongue(page)); else void director.setLook(officeIn(page.lang));
  }, [page, look.lang, go, director]);

  // Real answers cost money and live only on this page, so leaving halfway asks first.
  const paid = view.live && (view.phase === "working" || view.phase === "merging");
  useEffect(() => {
    if (!paid) return;
    const stay = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [paid]);

  /** At three in the morning the desk of the developer takes the whole screen, unless a job from another page is on the floor. It has a team of its own, and so its own page for them. */
  const desk = (view.phase === "idle" || director.auto) && look.id === "night" && (page === "work" || page === "team");

  /** The office and its pages. Whoever goes straight to the desk of the developer does not fetch them. */
  const rooms = useLater(ROOMS, !desk);

  const take = (plan: OwnPlan, next: "work" | "plan") => {
    swapIn(plan);
    setGiven({ plan, count: given.count + 1 });
    closeShared();
    if (next === "work") void director.lead(toJob(plan, look.lang), true);
    if (next !== page) go(next);
  };

  /** A job from its own page. Whatever is on the floor makes way: the button there said so. */
  const give = (ask: string) => {
    director.auto = false;
    director.setCrew(director.crew);
    go("work");
    void director.listen(ask);
  };

  return (
    <Page
      className="f6 text-[18px] leading-normal"
      theme={{
        ...look.colors, "--background": look.colors["--wall"], "--surface": "#ffffff", "--foreground": look.colors["--ink"], "--muted": `color-mix(in oklab, ${look.colors["--ink"]} 82%, white)`,
        "--border": look.colors["--ink"], "--border-strong": look.colors["--ink"], "--primary": look.colors["--hot"],
      }}
    >
      <style>{CSS}</style>
      <div className="floor-six flex min-h-screen flex-col" lang={look.lang}>
      {desk ? <Suspense fallback={<div className="floor-six-desk-wait h-svh bg-[var(--t0)]" />}><DevDesk director={director} look={look} team={page === "team"} onWork={() => go("work")} /></Suspense> : null}
      {/* Not only hidden: the room would go on drawing itself behind the desk. */}
      {desk ? null : rooms ? <rooms.Rooms {...{ director, view, server, page, go, shared: shared !== null, given, onRun: give, onAsk: ask }} /> : <div className="floor-six-wait min-h-svh" />}
      {page !== "work" && view.phase !== "idle" && !director.auto ? <JobBar view={view} /> : null}
      <Newer lang={look.lang} />
      <Suspense>{shared ? <SharedPlan key={JSON.stringify(shared)} view={view} plan={shared} onWatch={(plan) => take(plan, "work")} onEdit={(plan) => take(plan, "plan")} onClose={closeShared} /> : null}</Suspense>
      </div>
    </Page>
  );
}
