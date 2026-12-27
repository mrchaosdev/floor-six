const KEY = "floor-six:welcome";
/** Only for whoever has never been here. Where nothing can be kept it stays away, or it would come back every time. */
export function isNew(): boolean { try { return localStorage.getItem(KEY) === null && !location.hash.includes("="); } catch { return false; } }
export function seen() { try { localStorage.setItem(KEY, "done"); } catch { /* private window */ } }
