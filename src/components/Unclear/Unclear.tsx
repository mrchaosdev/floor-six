import { useState } from "react";
import { CircleHelp, ExternalLink } from "lucide-react";
import type { Look } from "@/content/looks";
import { UNCLEAR_LENGTH, unclearLink, unclearNote, unclearWords } from "@/content/unclear";
import { Card } from "../TakeHome/Card";

/** “This is hard to follow”: you see every word that goes along, and send it yourself on GitHub. */
export function Unclear({ look }: { look: Look }) {
  const words = unclearWords(look.lang);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const it = () => ({ lang: look.lang, title: document.title.replace(/ \| Floor Six$/, ""), path: location.pathname, look: look.name, size: `${innerWidth} x ${innerHeight}`, text });
  const note = open ? unclearNote(it()) : null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-11 items-center gap-2 border-2 border-current px-3 font-semibold hover:bg-white hover:text-[var(--t0)]"><CircleHelp aria-hidden size={20} />{words.button}</button>
      {note ? (
        <Card title={words.button} close={look.ui.close} onClose={() => setOpen(false)}>
          <div className="unclear grid gap-4">
            <label className="grid gap-1.5 font-semibold">{words.ask}<textarea value={text} maxLength={UNCLEAR_LENGTH} rows={4} placeholder={words.hint} onChange={(event) => setText(event.target.value)} className="w-full border-[3px] border-[var(--ink)] bg-white p-3 font-normal placeholder:text-[#5d6078]" /></label>
            <figure className="grid gap-1.5">
              <figcaption className="font-semibold">{words.shown}</figcaption>
              <blockquote className="border-2 border-[var(--ink)] bg-[var(--soft)] p-3 [overflow-wrap:anywhere] whitespace-pre-wrap"><b className="mb-2 block font-semibold">{note.title}</b>{note.body.trim()}</blockquote>
            </figure>
            <p className="leading-snug">{words.how}</p>
            {text.trim() ? <a href={unclearLink(it())} target="_blank" rel="noopener noreferrer" className="f6-key mb-1 flex min-h-[3.25rem] items-center justify-center gap-2 px-4 text-xl">{words.open}<ExternalLink aria-hidden size={20} /></a> : null}
          </div>
        </Card>
      ) : null}
    </>
  );
}
