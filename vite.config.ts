import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { offline } from "./build/offline";
import { everyPage } from "./build/pages";
import { agentServer } from "./src/server/server";

export default defineConfig(({ isSsrBuild }) => ({
  // GitHub Pages serves the page from a folder named after the repository. The images need the slash at the end.
  base: `${process.env.BASE_PATH ?? ""}/`.replace(/\/+$/, "/"),
  plugins: [react(), tailwindcss(), agentServer(), everyPage(), offline()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // The program people install brings everything along in one file, so nothing else has to be downloaded.
  // Their licences ask to travel with the code, so both builds write them down next to it.
  build: { license: { fileName: "licenses.md" }, ...(isSsrBuild ? { copyPublicDir: false, minify: "esbuild" as const, target: "node22" } : {}) },
  ...(isSsrBuild ? { ssr: { noExternal: true as const } } : {}),
}));
