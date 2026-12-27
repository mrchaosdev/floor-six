const SIDE = "floor-six-dev-side";
/** Whether old and new stand next to each other. */
export const wantsSide = () => { try { return localStorage.getItem(SIDE) === "1"; } catch { return false; } };
export const keepSide = (on: boolean) => { try { localStorage.setItem(SIDE, on ? "1" : "0"); } catch { /* private window */ } };
