import { useEffect, useRef, useState } from "react";
import { Check, FolderPlus, X } from "lucide-react";
import { takeaway } from "@/content/takeaway";
import type { Lang } from "@/team/jobs";
import { keepJob, type Finished } from "@/team/past";
import { Origin, Sheet } from "../Sheet";

/** What opens when someone follows a link with a result in it. It is shown as text and nothing in it runs. */
export function SharedResult({ job, lang, onKeep, onClose }: { job: Finished | "broken"; lang: Lang; onKeep: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const words = takeaway(lang);
  const [kept, setKept] = useState(false);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-label={words.sent} onClose={onClose} className="shared-result m-auto h-[calc(100dvh-1.5rem)] max-h-none w-[min(64rem,calc(100vw-1.5rem))] max-w-none border-[3px] border-[var(--ink)] bg-white p-0 text-left text-[18px] text-[var(--ink)] backdrop:bg-[#14151f]/80">
      <div className="shared-result-body flex h-full flex-col">
        <div className="shared-result-title flex shrink-0 items-center border-b-[3px] border-[var(--ink)] bg-[var(--cool)] pl-5 font-semibold">
          <h2 className="mr-auto py-2.5">{words.sent}</h2>
          <button type="button" aria-label={words.close} onClick={() => dialog.current?.close()} className="grid size-12 place-items-center hover:bg-[var(--ink)] hover:text-white"><X /></button>
        </div>
        {job === "broken" ? <p className="p-5 text-xl font-semibold">{words.brokenLink}</p> : (
          <>
            <p className="shrink-0 border-b-2 border-[var(--ink)] px-5 py-2 leading-snug">{words.stranger}</p>
            <div lang={job.lang} className="shared-result-paper f6-paper min-h-0 break-words flex-1 overflow-y-auto"><Origin lang={job.lang} real={job.real} edited={job.edited} /><Sheet output={job.final} parts={job.parts} review={takeaway(job.lang).check} /></div>
            <div className="shared-result-buttons flex shrink-0 flex-wrap gap-3 border-t-[3px] border-[var(--ink)] px-5 pt-3 pb-4">
              <button type="button" autoFocus disabled={kept} onClick={() => { keepJob(job); setKept(true); onKeep(); }} className="f6-key flex min-h-11 items-center gap-2 px-5">{kept ? <Check aria-hidden size={19} /> : <FolderPlus aria-hidden size={19} />}{kept ? words.keptIt : words.keepIt}</button>
              <button type="button" onClick={() => dialog.current?.close()} className="f6-key plain min-h-11 px-5">{words.tryIt}</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
