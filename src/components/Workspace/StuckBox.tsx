import type { Director, View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { to } from "@/lib/address";
import { workspace } from "@/content/workspace";
import { capWords } from "@/content/cap";
import { limitText } from "@/team/cap";
import { Name } from "./Name";

/** Whatever keeps failing, when it tries again by itself, and a button for the impatient. When room is short the list scrolls and the buttons stay. */
export function StuckBox({ director, view }: { director: Director; view: View }) {
  const words = lesson(view.look.lang).stuck;
  const plain = workspace(view.look);
  const { stuck, plan } = view;
  const capped = stuck.some((item) => item.capped);
  const count = (next: number) => { const left = Math.max(0, Math.ceil((next - Date.now()) / 1000)); return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
  return (
    <div role="group" aria-label={plain.stuckTitle} className="stuck-box flex min-h-0 flex-col border-2 border-dashed border-[#ffdc5e] px-3.5 py-2.5">
      <p className="font-semibold text-[#ffdc5e]">{plain.stuckTitle}</p>
      <div tabIndex={0} role="region" aria-label={plain.stuckTitle} className="stuck-box-list f6-log mt-1.5 min-h-0 overflow-y-auto">
      <ul className="grid gap-2">
        {stuck.map(({ id, who, part, reason, next }) => {
          const task = plan?.job.tasks.find((item) => item.id === part);
          return (
            <li key={id} className="[overflow-wrap:anywhere]">
              <Name id={who} />{task ? ` ${task.file}` : ""}: <span className="text-white">{reason}</span>
              {/* The clock ticks every second: not something to read out. */}
              <span className="block text-[15px]" aria-hidden={Boolean(next)}>{next === null ? words.yours : next === 0 ? words.trying : words.next(count(next))}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[15px]">{plain.stuckHint}</p>
      </div>
      <div className="stuck-box-buttons mt-2 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1">
        {capped && view.cap !== null ? <button type="button" onClick={() => director.allowMore()} className="min-h-11 bg-[var(--hot)] px-4 py-1.5 font-semibold text-[var(--on-hot)] hover:bg-[var(--hot2)]">{capWords(view.look.lang).more(limitText(view.cap, view.look.lang))}</button> : null}
        {stuck.every((item) => item.capped) ? null : <button type="button" disabled={stuck.every(({ next }) => next === 0)} onClick={() => director.retry()} className="min-h-11 bg-[var(--hot)] px-4 py-1.5 font-semibold text-[var(--on-hot)] enabled:hover:bg-[var(--hot2)] disabled:opacity-60">{words.retry}</button>}
        <a href={to("connect")} className="inline-flex min-h-11 items-center underline decoration-2 underline-offset-4 hover:text-white lg:min-h-0">{view.look.ui.connect}</a>
        <button type="button" onClick={() => void director.listen(view.look.lang === "vi" ? "Dừng" : "Stop")} className="min-h-11 underline decoration-2 underline-offset-4 hover:text-white lg:min-h-0">{words.stop}</button>
      </div>
    </div>
  );
}
