import { useState } from "react";
import { ClipboardCopy, Check, Download, Film } from "lucide-react";
import { money, useDesk } from "@/dev/desk";
import { callOf } from "@/dev/faces";
import { recordOf } from "@/dev/record";
import type { Book } from "@/dev/store";

/** The whole story of a job as Markdown, to put into a pull request or to keep. */
export function DevRecord({ book }: { book: Book }) {
  const { words, lang, say: speak, open } = useDesk();
  const { record: say } = words;
  const [copied, setCopied] = useState(false);
  const make = () => recordOf(book, { ...say, done: words.plan.done, states: { ...words.output.states, ...words.you.states } }, (id) => callOf(id, book.agents), (usd) => money(usd, lang));
  const copy = () => void navigator.clipboard.writeText(make()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => speak(say.noCopy));
  const save = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([make()], { type: "text/markdown" }));
    link.download = `3am-${book.job.id}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return (
    <div role="group" aria-label={say.title} title={say.what} className="dev-record flex flex-none gap-1 p-2">
      <button type="button" onClick={copy} className="soft flex-1 px-2 whitespace-nowrap">{copied ? <Check size={13} aria-hidden /> : <ClipboardCopy size={13} aria-hidden />}{copied ? say.copied : say.copy}</button>
      <button type="button" onClick={save} title={say.save} aria-label={say.save} className="soft px-2"><Download size={13} aria-hidden /></button>
      <button type="button" onClick={() => open("film")} title={words.film.open} aria-label={words.film.open} className="soft px-2"><Film size={13} aria-hidden /></button>
    </div>
  );
}
