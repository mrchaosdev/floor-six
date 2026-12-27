import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { PAGES, aboutPage, addressOf } from "./src/content/pages";
import { agentServer } from "./src/server/server";

const SITE = "https://mrchaosdev.github.io/floor-six/";

/** One file for each page, so its address also works when it is opened directly, and shows its own title when it is sent. */
const everyPage = (): Plugin => ({
  name: "floor-six-pages",
  apply: "build",
  enforce: "post",
  generateBundle: {
    order: "post",
    handler(_, bundle) {
      const first = bundle["index.html"];
      if (first?.type !== "asset") return;
      const html = String(first.source);
      const home = aboutPage("work", "en");
      for (const page of PAGES.filter((id) => id !== "work")) {
        const { title, about } = aboutPage(page, "en");
        const source = html.replaceAll(home.title, title).replace(home.about, about).replace(/(property="og:description" content=")[^"]*/, `$1${about}`)
          .replace(/((?:rel="canonical" href|property="og:url" content)=")[^"]*/g, `$1${addressOf(page, SITE)}`);
        this.emitFile({ type: "asset", fileName: `${addressOf(page, "")}index.html`, source });
      }
      // What a static host shows for an address that is not there: the page itself, which goes to the start.
      this.emitFile({ type: "asset", fileName: "404.html", source: html });
    },
  },
});

export default defineConfig(({ isSsrBuild }) => ({
  // GitHub Pages serves the page from a folder named after the repository. The images need the slash at the end.
  base: `${process.env.BASE_PATH ?? ""}/`.replace(/\/+$/, "/"),
  plugins: [react(), tailwindcss(), agentServer(), everyPage()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // The program people install brings everything along in one file, so nothing else has to be downloaded.
  // Their licences ask to travel with the code, so both builds write them down next to it.
  build: { license: { fileName: "licenses.md" }, ...(isSsrBuild ? { copyPublicDir: false, minify: "esbuild" as const, target: "node22" } : {}) },
  ...(isSsrBuild ? { ssr: { noExternal: true as const } } : {}),
}));
