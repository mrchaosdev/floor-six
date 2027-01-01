import { Mic as Sign, Square } from "lucide-react";
import { voiceWords } from "@/content/voice";
import { cn } from "@/lib/cn";
import { canListen, useVoice } from "@/lib/voice";

/** Say it instead of typing. Not there in a browser that cannot listen. `note` is how the line next to it looks. */
export function Mic({ lang, value, onChange, className, size = 14, note, below }: { lang: "vi" | "en"; value: string; onChange: (text: string) => void; className: string; size?: number; note: string; below?: boolean }) {
  const { on, heard, trouble, press } = useVoice(lang, value, onChange);
  const words = voiceWords(lang);
  if (!canListen()) return null;
  return (
    <span className="mic relative inline-flex shrink-0">
      <button type="button" aria-pressed={on} onClick={press} aria-label={on ? words.stop : words.speak} title={on ? words.stop : `${words.speak}. ${words.away}`} className={cn(className, on && "text-[#ff6b6b]!")}>{on ? <Square size={size} aria-hidden fill="currentColor" /> : <Sign size={size} aria-hidden />}</button>
      <span role="status" className={cn("mic-note absolute right-0 z-30 w-60 p-2 text-left text-[13px] leading-snug font-normal empty:hidden", below ? "top-full mt-2" : "bottom-full mb-2", note)}>{on ? (heard ? null : <>{words.hearing} {words.away}</>) : trouble ? words.errors[trouble] : null}</span>
    </span>
  );
}
