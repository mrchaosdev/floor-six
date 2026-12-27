import type { Director, View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { Name } from "./Name";

/** Whatever keeps failing, when it tries again by itself, and a button for the impatient. */
export function StuckBox({ director, view }: { director: Director; view: View }) {
  const words = lesson(view.look.lang).stuck;
  const { stuck, plan } = view;
  const count = (next: number) => { const left = Math.max(0, Math.ceil((next - Date.now()) / 1000)); return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
  return (
    <div role="group" aria-label={words.title} className="border-2 border-dashed border-[#ffdc5e] px-3.5 py-3">
      <p className="font-semibold text-[#ffdc5e]">{words.title}</p>
      <ul className="mt-1.5 grid gap-2">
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
      <p className="mt-2 text-[15px]">{words.pick}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" disabled={stuck.every(({ next }) => next === 0)} onClick={() => director.retry()} className="min-h-11 bg-[var(--hot)] px-4 py-1.5 font-semibold text-[var(--on-hot)] enabled:hover:bg-[var(--hot2)] disabled:opacity-60">{words.retry}</button>
        <a href="#api" className="underline decoration-2 underline-offset-4 hover:text-white">{view.look.ui.connect}</a>
        <button type="button" onClick={() => void director.listen(view.look.lang === "vi" ? "Dừng" : "Stop")} className="underline decoration-2 underline-offset-4 hover:text-white">{words.stop}</button>
      </div>
    </div>
  );
}
