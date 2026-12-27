import { useRef } from "react";
import type { Director } from "@/team/director";
import type { Role } from "@/team/staff";
import { Office } from "../Office";

/** The field in the corner. */
export function DevScene({ director, label }: { director: Director; label: string }) {
  const follow = useRef<Role | null>(null);
  return <div className="dev-scene h-full overflow-hidden bg-[var(--t1)]"><Office director={director} follow={follow} label={label} className="h-full" onPick={() => {}} /></div>;
}
