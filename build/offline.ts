import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import type { Plugin, Rollup } from "vite";

/** What the page needs to open without a connection: the office with all its pages. 3AM, its editor and its terminal, and what reads a PDF, come along only when they were opened once. */
const LATER = /[\\/]src[\\/](?:components[\\/]Dev|dev[\\/]|styles[\\/]dev)|[\\/]pdfjs-dist[\\/]/;

/** Every file a part of the page cannot do without, from the first one on. */
function needed(bundle: Rollup.OutputBundle): string[] {
  const found = new Set<string>();
  const visit = (name: string) => {
    const file = bundle[name];
    if (!file || found.has(name)) return;
    if (file.type !== "chunk") { found.add(name); return; }
    if (file.facadeModuleId && LATER.test(file.facadeModuleId)) return;
    found.add(name);
    for (const next of [...file.imports, ...file.dynamicImports, ...(file.viteMetadata?.importedCss ?? [])]) visit(next);
  };
  for (const file of Object.values(bundle)) if (file.type === "chunk" && file.isEntry) visit(file.fileName);
  return [...found].sort();
}
const under = (folder: string, start = ""): string[] => readdirSync(folder).flatMap((name) => (statSync(`${folder}/${name}`).isDirectory() ? under(`${folder}/${name}`, `${start}${name}/`) : [`${start}${name}`]));

/**
 * The worker of the browser. A page always comes from the network when there is one, so nobody is kept on an old version.
 * Files with a mark of their content in the name never change, and come from the shelf.
 */
export const worker = (version: string, files: string[]) => `const SHELF = "floor-six-${version}", FILES = ${JSON.stringify(files)};
const HOME = new URL("./", self.location).href;
self.addEventListener("install", (event) => event.waitUntil(caches.open(SHELF).then((shelf) => shelf.addAll(FILES.map((file) => new Request(new URL(file, HOME), { cache: "no-cache" }))))));
self.addEventListener("activate", (event) => event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((name) => name.startsWith("floor-six-") && name !== SHELF).map((name) => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener("message", (event) => { if (event.data === "now") self.skipWaiting(); });
const keep = (request, answer) => { if (answer.ok && answer.type === "basic") { const copy = answer.clone(); caches.open(SHELF).then((shelf) => shelf.put(request, copy)).catch(() => {}); } return answer; };
self.addEventListener("fetch", (event) => {
  const { request } = event, { href, pathname } = new URL(request.url);
  // Only our own files. Answers of an AI and questions about a key are never kept.
  if (request.method !== "GET" || !href.startsWith(HOME) || pathname.includes("/api/")) return;
  if (request.mode === "navigate") event.respondWith(fetch(request).catch(async () => (await caches.match(HOME)) ?? Response.error()));
  else event.respondWith(caches.match(request).then((kept) => kept ?? fetch(request).then((answer) => keep(request, answer))));
});
`;

/** Lets the published page open without a connection, and be put on a phone like an app. */
export function offline(): Plugin {
  let root = ".", home = false;
  return {
    name: "floor-six-offline",
    apply: "build",
    enforce: "post",
    configResolved(config) { root = config.root; home = /(^|[\\/])app([\\/]page)?$/.test(config.build.outDir); },
    generateBundle: {
      order: "post",
      async handler(_, bundle) {
        // The program at home is a server on the same computer: it is there, or nothing is.
        if (home || !bundle["index.html"]) return;
        const { Resvg } = await import("@resvg/resvg-js");
        const sign = readFileSync(`${root}/public/favicon.svg`, "utf8");
        for (const size of [192, 512]) this.emitFile({ type: "asset", fileName: `images/app-${size}.png`, source: new Resvg(sign, { fitTo: { mode: "width", value: size } }).render().asPng() });
        // Pictures for links are for other sites, and the licences of the fonts are read by people.
        const shown = under(`${root}/public`).filter((name) => !/^images\/(?:previews\/|preview\.)|\.(?:txt|md)$/.test(name));
        const files = ["", ...needed(bundle), ...shown];
        const mark = createHash("sha256");
        for (const name of files) {
          const file = bundle[name || "index.html"];
          mark.update(name).update(file ? (file.type === "chunk" ? file.code : file.source) : readFileSync(`${root}/public/${name}`));
        }
        this.emitFile({ type: "asset", fileName: "worker.js", source: worker(mark.digest("hex").slice(0, 12), files) });
      },
    },
  };
}
