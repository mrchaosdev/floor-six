import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ROOMS } from "./components/FloorSix/rooms-later";

/** With `office` it waits for the office, which is on its way already, so the page is drawn once and whole. */
export async function start(office: boolean) {
  if (office) await ROOMS.load();
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
