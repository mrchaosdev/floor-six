import type { Lang } from "@/team/jobs";
import { demoLink, httpLink, type Link } from "./client";
import { DemoServer } from "./demo/server";
import { SHOP } from "./demo/shop";
import { DevStore } from "./store";
import { Docs } from "./docs";
import { TreeModel } from "./tree";

const TOKEN = "floor-six-dev-token", CREW = "floor-six-dev-crew";
const kept = { read: () => localStorage.getItem(CREW), write: (text: string) => { try { localStorage.setItem(CREW, text); } catch { /* private window */ } } };

/** The token comes in the address once. After that it lives as long as this tab, and nobody can copy it from the address. */
function takeToken(): string | null {
  const given = new URLSearchParams(location.hash.slice(1)).get("token");
  if (given) {
    history.replaceState(history.state, "", location.pathname + location.search);
    try { sessionStorage.setItem(TOKEN, given); } catch { /* private window: it works until a reload */ }
    return given;
  }
  try { return sessionStorage.getItem(TOKEN); } catch { return null; }
}

/** The sample project, as it is in the repository. */
function sample(): Record<string, string> {
  const files = import.meta.glob("/test/sample-repo/**", { query: "?raw", import: "default", eager: true, exhaustive: true }) as Record<string, string>;
  return Object.fromEntries(Object.entries(files).map(([path, text]) => [path.replace("/test/sample-repo/", ""), text.replaceAll("\r\n", "\n")]));
}

export type Room = { docs: Docs; tree: TreeModel };
export type Session = { link: Link; store: DevStore; server: DemoServer | null; /** What is open of one project. */ room(project: string): Room };

let session: Session | null = null;

/** One for the whole page, so work goes on while you are at the office. */
export function openSession(lang: Lang): Session {
  if (session) return session;
  const token = takeToken();
  const server = token ? null : new DemoServer({ files: { ...sample(), "docs/shop.png": SHOP }, lang, kept });
  const link = server ? demoLink(server) : httpLink(location.origin, token!);
  const store = new DevStore(link);
  const rooms = new Map<string, Room>();
  if (server) server.handle("POST", "/projects", { path: "/demo" });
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

/** Forgets the token and starts over with the demo. */
export function goDemo() {
  try { sessionStorage.removeItem(TOKEN); } catch { /* there was nothing to forget */ }
  location.reload();
}
