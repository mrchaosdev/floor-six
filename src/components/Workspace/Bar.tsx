import { workspace } from "@/content/workspace";
import type { View } from "@/team/director";
import { person } from "@/team/staff";
import { Field } from "./Field";

/** Under the room: what is going on in one sentence, a small place to change your mind, and the way to the rest. */
export function Bar({ view, sentence, typed, onType, onSend, field, details, onDetails, room, onRoom }: { view: View; sentence: string; typed: string; onType: (text: string) => void; onSend: (text: string) => void; field: boolean; details: boolean; onDetails: () => void; room: boolean; onRoom: (() => void) | null }) {
  const words = workspace(view.look);
  const chat = view.chat.length;
  // What the lead answers to you comes before the explanation.
  const reply = chat > 1 && view.chat[chat - 2].from === "you" && view.chat[chat - 1].from === "lead" ? view.chat[chat - 1].text : "";
  return (
    <div className="bar flex shrink-0 flex-col gap-x-4 gap-y-2 bg-[var(--soft)] px-3 py-2 text-[var(--t0)] md:flex-row md:items-center">
      <p aria-live="polite" className="line-clamp-3 min-w-0 flex-1 leading-snug">{reply ? <><b className="font-semibold">{person("lead").name}:</b> {reply}</> : sentence}</p>
      {field ? <div className="bar-field md:w-60"><Field lang={view.look.lang} value={typed} onChange={onType} onSend={() => onSend(typed)} label={words.change} send={words.send} /></div> : null}
      <div className="bar-buttons flex shrink-0 gap-2">
        {onRoom ? <button type="button" onClick={onRoom} className="min-h-11 flex-1 border-2 border-[var(--ink)] px-3 font-semibold hover:bg-[var(--cool)] md:flex-none">{room ? words.result : words.room}</button> : null}
        <button type="button" aria-expanded={details} onClick={onDetails} className="min-h-11 flex-1 border-2 border-[var(--ink)] px-3 font-semibold hover:bg-[var(--cool)] md:flex-none">{details ? words.hide : words.details}</button>
      </div>
    </div>
  );
}
