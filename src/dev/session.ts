import type { Lang } from "@/team/jobs";
import { demoLink, httpLink, type Link } from "./client";
import type { DemoServer } from "./demo/server";
import { DEMO, takeToken } from "./door";
import { DevStore } from "./store";
import { Docs } from "./docs";
import { TreeModel } from "./tree";

export type Room = { docs: Docs; tree: TreeModel };
export type Session = { link: Link; store: DevStore; server: DemoServer | null; /** What is open of one project. */ room(project: string): Room };

let session: Session | null = null;

/** One for the whole page, so work goes on while you are at the office. `beforeDesk` has to be done by now. */
export function openSession(lang: Lang): Session {
  if (session) return session;
  const token = takeToken();
  const server = token ? null : DEMO.now!.openDemo(lang);
  const link = server ? demoLink(server) : httpLink(location.origin, token!);
  const store = new DevStore(link);
  const rooms = new Map<string, Room>();
  store.open();
  // A new address in the same tab only changes what comes after the #, and the browser does not load the page again for that.
  window.addEventListener("hashchange", () => { if (new URLSearchParams(location.hash.slice(1)).get("token")) { takeToken(); location.reload(); } });
  session = {
    link, store, server,
    room(project) {
      let room = rooms.get(project);
      if (!room) {
        const made = { docs: new Docs(link, project), tree: new TreeModel(link, project) };
        store.hear((event) => { made.docs.hear(event); made.tree.hear(event); });
        rooms.set(project, made);
        room = made;
      }
      return room;
    },
  };
  return session;
}
