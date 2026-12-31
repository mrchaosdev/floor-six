import type { Lang } from "@/team/jobs";
import { DemoServer } from "./server";
import { SHOP } from "./shop";

const CREW = "floor-six-dev-crew";
const kept = { read: () => localStorage.getItem(CREW), write: (text: string) => { try { localStorage.setItem(CREW, text); } catch { /* private window */ } } };

/** The sample project, as it is in the repository. */
function sample(): Record<string, string> {
  const files = import.meta.glob("/test/sample-repo/**", { query: "?raw", import: "default", eager: true, exhaustive: true }) as Record<string, string>;
  return Object.fromEntries(Object.entries(files).map(([path, text]) => [path.replace("/test/sample-repo/", ""), text.replaceAll("\r\n", "\n")]));
}

/** The server in this page, with the sample project open. */
export function openDemo(lang: Lang) {
  const server = new DemoServer({ files: { ...sample(), "docs/shop.png": SHOP }, lang, kept });
  server.handle("POST", "/projects", { path: "/demo" });
  return server;
}
