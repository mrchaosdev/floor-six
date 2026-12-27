import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { agentServer } from "./src/server/server";

export default defineConfig({
  plugins: [react(), tailwindcss(), agentServer()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
