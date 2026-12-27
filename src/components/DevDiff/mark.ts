import type { GitMark } from "@/dev/wire";

/** The letter and the colour of each kind of change. */
export const MARK: Record<GitMark, [string, string]> = { added: ["A", "text-[var(--green)]"], changed: ["M", "text-[var(--sun)]"], deleted: ["D", "text-[var(--red)]"], renamed: ["R", "text-[var(--blue)]"], untracked: ["U", "text-[var(--green)]"], conflict: ["!", "text-[var(--red)]"] };
