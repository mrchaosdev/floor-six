import { useEffect, useState } from "react";
import { useDesk } from "@/dev/desk";
import type { Book } from "@/dev/store";
import type { Picture } from "@/dev/wire";

/** A page that an agent made, as it saw it. With `onOpen` it is a small one to press. */
export function DevShot({ shot, onOpen }: { shot: Book["shots"][number]; onOpen?: () => void }) {
  const { link, book, words } = useDesk();
  const say = words.papers;
  const job = book?.job.id;
  const [shown, setShown] = useState<{ n: number; picture: Picture | null } | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    const show = (picture: Picture | null) => { if (!stop.signal.aborted) setShown({ n: shot.n, picture }); };
    link.call<Picture>("GET", `/jobs/${job}/pictures/${shot.n}`, undefined, stop.signal).then(show, () => show(null));
    return () => stop.abort();
  }, [link, job, shot.n]);
  const now = shown?.n === shot.n ? shown : null;
  const src = now?.picture ? `data:${now.picture.kind};base64,${now.picture.data}` : null;
  const alt = say.shot(shot.title || shot.page);
  if (onOpen) return src ? <button type="button" onClick={onOpen} title={alt} className="mt-2 block w-full overflow-hidden border border-[var(--t5)] hover:border-[var(--sun)]"><img src={src} alt={alt} className="max-h-36 w-full object-cover object-top" /></button> : null;
  return (
    <figure className="dev-shot">
      <figcaption className="mb-2 flex flex-wrap items-baseline gap-x-3"><b className="font-semibold text-white">{shot.title || shot.page}</b><span className="code text-[12px] text-[var(--dim)]">{shot.page}</span><span className={shot.troubles ? "text-[var(--red)]" : "text-[var(--green)]"}>{say.troubles(shot.troubles)}</span></figcaption>
      {now && !src ? <p className="text-[var(--dim)]">{say.noShot}</p> : src ? <img src={src} alt={alt} className="max-h-[70vh] max-w-full border border-[var(--t5)] object-contain" /> : null}
    </figure>
  );
}
