import { ArrowRight } from "lucide-react";
import { aboutPage, pageWords, type PageId } from "@/content/pages";
import { to } from "@/lib/address";
import type { Lang } from "@/team/jobs";

/** The one thing to do after this page, so nobody has to work out the menu. */
export function Onward({ page, lang }: { page: PageId; lang: Lang }) {
  const [next, why] = aboutPage(page, lang).next;
  return (
    <a href={to(next)} className="group flex items-center gap-x-6 border-t-[3px] border-[var(--ink)] bg-[var(--hot)] px-5 py-5 text-[var(--on-hot)] hover:bg-[var(--hot2)] sm:px-8">
      <span className="font-semibold max-sm:sr-only">{pageWords(lang).next}</span>
      <span className="f6-big text-[clamp(1.8rem,2.6vw,2.6rem)]">{why}</span>
      <ArrowRight aria-hidden size={34} strokeWidth={3} className="ml-auto shrink-0 transition-transform group-hover:translate-x-1.5" />
    </a>
  );
}
