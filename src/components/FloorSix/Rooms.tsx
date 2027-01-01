import { Suspense, lazy } from "react";
import type { Place } from "@/content/pages";
import type { Director, View } from "@/team/director";
import type { Server } from "@/team/live";
import type { OwnPlan } from "@/team/own";
import { Footer } from "../Footer";
import { Header } from "../Header";
import { Intro } from "../Intro";
import { Onward } from "../Onward";
import { Workspace } from "../Workspace";

// The first page is what most people see, so the rest is fetched when it is opened.
const Connect = lazy(() => import("../Connect").then((all) => ({ default: all.Connect })));
const JobPage = lazy(() => import("../JobPage").then((all) => ({ default: all.JobPage })));
const Help = lazy(() => import("../Help").then((all) => ({ default: all.Help })));
const Lessons = lazy(() => import("../Lessons").then((all) => ({ default: all.Lessons })));
const Staff = lazy(() => import("../Staff").then((all) => ({ default: all.Staff })));
const PlanYourOwn = lazy(() => import("../PlanYourOwn").then((all) => ({ default: all.PlanYourOwn })));

type Props = {
  director: Director; view: View; server: Server | null | undefined; page: Place; go: (page: Place) => void;
  /** A plan that came with a link is on the screen. */ shared: boolean;
  given: { plan?: OwnPlan; count: number }; onRun: (ask: string) => void; onAsk: () => Promise<Server | null>;
};

/** The office and the pages around it: everything but the desk of the developer. */
export function Rooms({ director, view, server, page, go, shared, given, onRun, onAsk }: Props) {
  const { look } = view;
  return (
    <div className="rooms-page contents">
      <Header director={director} look={look} page={page} />

      <main className="rooms-main flex-1">
        <div className="rooms-work" hidden={page !== "work"}>
          <Intro director={director} look={look} />
          <Workspace director={director} view={view} server={server} held={shared} shown={page === "work"} />
        </div>
        <Suspense fallback={<div className="rooms-wait min-h-svh" />}>
        {typeof page === "string" ? null : <JobPage place={page} view={view} busy={view.phase !== "idle" && view.phase !== "done" && !director.auto} onRun={onRun} />}
        {page === "learn" ? <Lessons director={director} view={view} onRun={onRun} /> : null}
        {page === "plan" ? <PlanYourOwn key={`${look.lang}${given.count}`} director={director} view={view} given={given.plan} onRun={() => go("work")} /> : null}
        {page === "team" ? <Staff director={director} view={view} /> : null}
        {page === "connect" ? <Connect director={director} view={view} look={look} server={server} onChange={onAsk} /> : null}
        {page === "help" ? <Help look={look} /> : null}
        </Suspense>
      </main>

      <Onward page={typeof page === "string" ? page : "work"} lang={look.lang} />
      <Footer look={look} />
    </div>
  );
}
