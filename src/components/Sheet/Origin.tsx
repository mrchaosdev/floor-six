import { cn } from "@/lib/cn";
import { takeaway } from "@/content/takeaway";
import type { Lang } from "@/team/jobs";

/** Says who wrote a paper: prepared beforehand, or a real AI. It is part of the paper, so it is printed and copied along. */
export function Origin({ lang, real, edited = false, short = false }: { lang: Lang; real: boolean; /** You wrote on it since. */ edited?: boolean; short?: boolean }) {
  const words = takeaway(lang).origin;
  const [name, why] = real ? words.real : words.sample;
  return (
    <p className={cn("border-b-2 border-dashed border-[#26283a] px-4 leading-snug text-[#26283a]", short ? "py-1 text-[.9em]" : "py-2", real ? "bg-[#cfe6ff]" : "bg-[#ffe7a3]")}>
      <b className="font-semibold">{name}.</b>{short ? null : ` ${why}`}{edited ? ` ${words.edited}` : ""}
    </p>
  );
}
