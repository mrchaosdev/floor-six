import type { ReactNode } from "react";
import { Download, PencilLine, Play, Plug, X } from "lucide-react";
import type { DevWords } from "@/content/dev";
import { task } from "@/dev/demo/story";
import { useDesk } from "@/dev/desk";
import type { GuideStep } from "@/dev/guide";
import { setSettings } from "@/dev/settings";

/** The recording in a tab of its own. The new tab must not get the token of this one, or it would open the same desk again. */
export function DevRecording({ words }: { words: DevWords }) {
  return <a href={location.pathname + location.search} target="_blank" rel="noopener noreferrer" className="soft"><Play size={13} aria-hidden />{words.guide.watch}</a>;
}

/** For the first job: what happens now, why, and what to press. It takes the place of the usual line, so nothing gets covered. */
export function DevGuide({ step }: { step: GuideStep }) {
  const { words, lang, link, open, wish, setWish } = useDesk();
  const { guide: say } = words;
  const [title, text] = (link.demo ? say.demo[step] : undefined) ?? say.steps[step];
  const last = step === "end";
  const keys: Partial<Record<GuideStep, ReactNode>> = {
    connect: <><button type="button" onClick={() => open("settings")} className="key"><Plug size={13} aria-hidden />{words.makers.go}</button><DevRecording words={words} /></>,
    give: link.demo || wish.text.trim() ? null : <button type="button" onClick={() => { setWish({ ...wish, text: task(lang) }); document.querySelector<HTMLElement>("[data-part=brief]")?.focus(); }} className="soft"><PencilLine size={13} aria-hidden />{say.fill}</button>,
    end: link.demo ? <a href={`https://github.com/mrchaosdev/floor-six/blob/main/docs/${lang === "vi" ? "cai-3am" : "3am"}.md`} target="_blank" rel="noreferrer" className="key"><Download size={13} aria-hidden />{words.makers.install}</a> : null,
  };
  return (
    <div className="dev-guide mt-2 border-l-2 border-[var(--sun)] bg-[var(--t0)] py-2 pr-1.5 pl-2.5">
      <div className="dev-guide-head flex items-start gap-1">
        <p role="status" className="min-w-0 flex-1"><b className="block font-semibold text-white">{title}</b>{text}</p>
        <button type="button" onClick={() => setSettings({ guide: false })} title={last ? say.done : say.skip} aria-label={last ? say.done : say.skip} className="icon -mt-1"><X size={14} aria-hidden /></button>
      </div>
      {keys[step] ? <div className="dev-guide-keys mt-2 flex flex-wrap gap-2">{keys[step]}</div> : null}
    </div>
  );
}
