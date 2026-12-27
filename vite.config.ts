import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { agentServer } from "./src/server/server";

export default defineConfig({
  // GitHub Pages serves the page from a folder named after the repository. The images need the slash at the end.
  base: `${process.env.BASE_PATH ?? ""}/`.replace(/\/+$/, "/"),
  plugins: [react(), tailwindcss(), agentServer()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
