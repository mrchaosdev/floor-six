import type { Look } from "@/content/looks";
import type { Director } from "@/team/director";
import { LookPicker } from "../LookPicker";

/** The desk of the developer mode. It fills the window. */
export function DevDesk({ director, look }: { director: Director; look: Look }) {
  return (
    <div className="dev-desk flex h-svh flex-col bg-[var(--t0)] text-[var(--t4)]">
      <header className="dev-desk-top flex items-center p-2"><LookPicker director={director} look={look} /></header>
    </div>
  );
}
