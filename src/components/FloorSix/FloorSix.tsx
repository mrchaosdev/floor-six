import { useCallback, useEffect, useRef, useState } from "react";
import { LOOKS } from "@/content/looks";
import { connected, liveCrew, liveReady, type Server } from "@/team/live";
import { MODELS } from "@/team/cost";
import { toJob, type OwnPlan } from "@/team/own";
import { MAKERS, type Role } from "@/team/staff";
import { Page } from "../Page";
import { Checker } from "../Checker";
import { Connect } from "../Connect";
import { Enough } from "../Enough";
import { Guide } from "../Guide";
import { SharedPlan } from "../PlanCard";
import { PlanYourOwn, swapIn } from "../PlanYourOwn";
import { Terminal } from "../Terminal";
import { Header } from "../Header";
import { LookPicker } from "../LookPicker";
import { Timesheet } from "../Timesheet";
import { Staff } from "../Staff";
import { Questions } from "../Questions";
import { Footer } from "../Footer";
import { CSS } from "./css";
import { useDirector } from "./useDirector";
import { useSharedPlan } from "./useSharedPlan";

/** You talk to the lead, the lead makes a task board, and you watch the others do it. */
export function FloorSix() {
  const follow = useRef<Role | null>(null);
  const [followed, setFollowed] = useState<Role | null>(null);
  const [server, setServer] = useState<Server | null | undefined>(undefined);
  const [director, view] = useDirector();
  const [shared, closeShared] = useSharedPlan();
  const [given, setGiven] = useState<{ plan?: OwnPlan; count: number }>({ count: 0 });
  const { look } = view;
  const { ui } = look;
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

  const take = (plan: OwnPlan, to: "floor" | "plan") => {
    swapIn(plan);
    setGiven({ plan, count: given.count + 1 });
    closeShared();
    if (to === "floor") void director.lead(toJob(plan, look.lang), true);
    // Closing the card hands the page back first.
    requestAnimationFrame(() => document.getElementById(to)?.scrollIntoView({ behavior: director.still ? "auto" : "smooth" }));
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
      <div lang={look.lang}>
      <Header director={director} look={look} />

      <main>
        <section id="floor" className="scroll-mt-16">
          <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-3 px-5 pt-6 pb-5 sm:px-8">
            <h1 className="f6-big text-[clamp(3.2rem,5.6vw,6rem)]">{ui.title}</h1>
            <p className="max-w-[42ch] text-xl leading-snug">{ui.intro}</p>
            <div className="sm:hidden"><LookPicker director={director} look={look} /></div>
          </div>
          <Guide key={look.id + look.lang} director={director} view={view} />
          <Terminal director={director} view={view} server={server} followed={followed} follow={follow} onWatch={watch} held={shared !== null} />
        </section>

        <Timesheet view={view} />

        <Checker key={`check${look.lang}`} lang={look.lang} />

        <Enough look={look} />

        <PlanYourOwn key={`${look.lang}${given.count}`} director={director} view={view} given={given.plan} />

        <Staff director={director} view={view} />

        <Connect look={look} server={server} onChange={ask} />

        <Questions ui={ui} />
      </main>

      <Footer ui={ui} />
      {shared ? <SharedPlan key={JSON.stringify(shared)} view={view} plan={shared} onWatch={(plan) => take(plan, "floor")} onEdit={(plan) => take(plan, "plan")} onClose={closeShared} /> : null}
      </div>
    </Page>
  );
}
