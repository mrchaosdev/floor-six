import { later } from "@/lib/later";

const TOKEN = "floor-six-dev-token";

/** The token comes in the address once. After that it lives as long as this tab, and nobody can copy it from the address. */
export function takeToken(): string | null {
  const given = new URLSearchParams(location.hash.slice(1)).get("token");
  if (given) {
    history.replaceState(history.state, "", location.pathname + location.search);
    try { sessionStorage.setItem(TOKEN, given); } catch { /* private window: it works until a reload */ }
    kept = given;
    return given;
  }
  try { return sessionStorage.getItem(TOKEN) ?? kept; } catch { return kept; }
}
/** For a window that keeps nothing. */
let kept: string | null = null;

/** Starts over with the demo. */
export function goDemo() {
  try { sessionStorage.removeItem(TOKEN); } catch { /* there was nothing to forget */ }
  location.reload();
}

/** The server of the demo and its story. Whoever has a real server never needs them. */
export const DEMO = later(() => import("./demo"));

/** What has to be here before the desk opens. It goes along with the desk, so nothing waits for it. */
export const beforeDesk = () => (takeToken() ? null : DEMO.load());
