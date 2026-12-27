import type { ReactNode } from "react";
import type { CodeLine } from "@/content/checker-dev";
import { cn } from "@/lib/cn";

/** On white paper: what goes out is red, what comes in is green, and both have their sign. */
export const TINT = { " ": "", "-": "bg-[#f9d9d3]", "+": "bg-[#d5edcb]" };

/** The inside of one line of code. */
export function DevCode({ line: [sign, text], signs, end }: { line: CodeLine; signs: { "-": string; "+": string }; end?: ReactNode }) {
  return (
    <>
      <span aria-hidden className={cn("w-4 shrink-0 text-center font-bold", sign === "-" ? "text-[#a3271a]" : "text-[#23651b]")}>{sign === "-" ? "−" : sign === "+" ? "+" : ""}</span>
      {sign === " " ? null : <span className="sr-only">{signs[sign]}: </span>}
      <span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</span>
      {end}
    </>
  );
}
/** The font of code, on the pages that have no editor. */
export const CODE = "font-[family-name:'JetBrains_Mono','M_PLUS_1_Code',ui-monospace,monospace] text-[14px] leading-snug sm:text-[15px]";
