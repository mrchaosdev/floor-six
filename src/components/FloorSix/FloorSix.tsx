import { useCallback, useEffect, useState } from "react";
import { LOOKS } from "@/content/looks";
import { aboutPage } from "@/content/pages";
import { connected, liveCrew, liveReady, type Server } from "@/team/live";
import { MODELS } from "@/team/cost";
import { toJob, type OwnPlan } from "@/team/own";
import { MAKERS } from "@/team/staff";
import { Page } from "../Page";
import { Connect } from "../Connect";
import { Help } from "../Help";
import { Intro } from "../Intro";
import { JobBar } from "../JobBar";
import { Lessons } from "../Lessons";
import { Onward } from "../Onward";
import { SharedPlan } from "../PlanCard";
import { PlanYourOwn, swapIn } from "../PlanYourOwn";
import { Workspace } from "../Workspace";
import { Header } from "../Header";
import { Staff } from "../Staff";
import { Footer } from "../Footer";
import { CSS } from "./css";
import { useDirector } from "./useDirector";
import { usePage } from "./usePage";
import { useSharedPlan } from "./useSharedPlan";

/** Six pages and one team. The room is always there, also behind another page, so a job goes on while you look around. */
export function FloorSix() {
  const [server, setServer] = useState<Server | null | undefined>(undefined);
  const [director, view] = useDirector();
  const [page, go] = usePage();
  const [shared, closeShared] = useSharedPlan();
  const [given, setGiven] = useState<{ plan?: OwnPlan; count: number }>({ count: 0 });
  const { look } = view;
  const { ui } = look;
  useEffect(() => { document.title = aboutPage(page, look.lang).title; }, [page, look.lang]);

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

  const take = (plan: OwnPlan, next: "work" | "plan") => {
    swapIn(plan);
    setGiven({ plan, count: given.count + 1 });
    closeShared();
    if (next === "work") void director.lead(toJob(plan, look.lang), true);
    if (next !== page) go(next);
  };

  return (
    <Page
      fonts={["Handjet:wght@500..700", "Bai+Jamjuree:wght@400;500;600", "M+PLUS+1+Code:wght@400..700"]}
      className="f6 text-[18px] leading-normal"
      theme={{
        ...look.colors, "--background": look.colors["--wall"], "--surface": "#ffffff", "--foreground": look.colors["--ink"], "--muted": `color-mix(in oklab, ${look.colors["--ink"]} 82%, white)`,
        "--border": look.colors["--ink"], "--border-strong": look.colors["--ink"], "--primary": look.colors["--hot"],
      }}
    >
      <style>{CSS}</style>
      <div className="floor-six flex min-h-screen flex-col" lang={look.lang}>
      <Header director={director} look={look} page={page} />

      <main className="floor-six-main flex-1">
        <div className="floor-six-work" hidden={page !== "work"}>
          <Intro director={director} look={look} />
          <Workspace director={director} view={view} server={server} held={shared !== null} shown={page === "work"} />
        </div>
        {page === "learn" ? <Lessons view={view} /> : null}
        {page === "plan" ? <PlanYourOwn key={`${look.lang}${given.count}`} director={director} view={view} given={given.plan} onRun={() => go("work")} /> : null}
        {page === "team" ? <Staff director={director} view={view} /> : null}
        {page === "connect" ? <Connect look={look} server={server} onChange={ask} /> : null}
        {page === "help" ? <Help look={look} /> : null}
      </main>

      <Onward page={page} lang={look.lang} />
      <Footer ui={ui} />
      {page !== "work" && view.phase !== "idle" && !director.auto ? <JobBar view={view} /> : null}
      {shared ? <SharedPlan key={JSON.stringify(shared)} view={view} plan={shared} onWatch={(plan) => take(plan, "work")} onEdit={(plan) => take(plan, "plan")} onClose={closeShared} /> : null}
      </div>
    </Page>
  );
}
