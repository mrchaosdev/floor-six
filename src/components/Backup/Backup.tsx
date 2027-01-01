import { useEffect, useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { backupWords } from "@/content/backup";
import { save } from "@/team/export/save";
import type { Lang } from "@/team/jobs";
import { BACKUP_LIMIT, keptNow, takeBackup, toBackup, type Kept } from "@/team/backup";

/** Everything this browser keeps, into a file and back. */
export function Backup({ lang }: { lang: Lang }) {
  const words = backupWords(lang);
  const [kept, setKept] = useState<Kept | null>(null);
  const [said, setSaid] = useState("");
  const [fresh, setFresh] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const look = () => { try { setKept(keptNow()); } catch { setKept(null); } };
  useEffect(look, []);
  const put = () => {
    const now = new Date(), two = (n: number) => String(n).padStart(2, "0");
    save(`floor-six-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`, toBackup(localStorage, now), "application/json");
    setSaid(words.saved);
  };
  const take = async (given: File | undefined) => {
    if (!given) return;
    setFresh(false);
    if (given.size > BACKUP_LIMIT) return setSaid(words.trouble.big);
    let result: ReturnType<typeof takeBackup> = "broken";
    try { result = takeBackup(await given.text()); } catch { /* it cannot be read */ }
    if (typeof result === "string") return setSaid(words.trouble[result]);
    const some = result.jobs + result.teams + result.people + result.plans + result.learned > 0;
    setSaid(some || result.left ? words.took(result) : words.nothing);
    setFresh(some);
    look();
  };
  return (
    <section id="backup" aria-labelledby="backup-title" className="backup scroll-mt-16 border-t-[3px] border-[var(--ink)] px-5 py-8 sm:px-8 lg:py-10">
      <h2 id="backup-title" className="f6-big text-[clamp(2.1rem,3vw,3rem)]">{words.title}</h2>
      <p className="mt-2 max-w-[80ch]">{words.intro}</p>
      {kept ? <p className="mt-3 text-lg font-semibold">{words.here(kept)}</p> : null}
      <div className="backup-buttons mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={put} className="f6-key flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg"><Download aria-hidden size={19} />{words.save}</button>
        <button type="button" onClick={() => file.current?.click()} className="f6-key plain flex min-h-11 items-center gap-2 px-5 py-1.5 text-lg"><Upload aria-hidden size={19} />{words.take}</button>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label={words.take} onChange={(event) => { const [one] = event.target.files ?? []; event.target.value = ""; void take(one); }} />
      </div>
      <div className="backup-said mt-3 flex min-h-11 flex-wrap items-center gap-x-5">
        <p role="status" className="font-semibold">{said}</p>
        {fresh ? <button type="button" onClick={() => location.reload()} className="min-h-11 font-semibold underline decoration-2 underline-offset-4 hover:no-underline">{words.reload}</button> : null}
      </div>
      <p className="text-base">{words.note}</p>
    </section>
  );
}
