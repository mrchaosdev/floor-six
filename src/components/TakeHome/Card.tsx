import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** A card over the page. Escape, the cross and a press outside all put it away. */
export function Card({ title, close, onClose, children }: { title: string; close: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-label={title} onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }} className="card m-auto max-h-none w-[min(44rem,calc(100vw-1.5rem))] max-w-none border-[3px] border-[var(--ink)] bg-white p-0 text-left font-['Bai_Jamjuree'] text-[18px] leading-normal text-[var(--ink)] backdrop:bg-[#14151f]/80">
      <div className="card-body flex max-h-[min(54rem,calc(100dvh-1.5rem))] flex-col">
        <div className="card-title flex shrink-0 items-center border-b-[3px] border-[var(--ink)] bg-[var(--cool)] pl-5">
          <h2 className="f6-big mr-auto py-2 text-[2rem] leading-none">{title}</h2>
          <button type="button" aria-label={close} onClick={() => dialog.current?.close()} className="grid size-12 place-items-center hover:bg-[var(--ink)] hover:text-white"><X /></button>
        </div>
        <div className="card-content relative min-h-0 overflow-y-auto p-5">{children}</div>
      </div>
    </dialog>
  );
}
