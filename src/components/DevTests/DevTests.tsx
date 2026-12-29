import { useEffect, useState } from "react";
import { Check, Circle, X } from "lucide-react";
import { ago, useDesk } from "@/dev/desk";
import { isTest, type Test, type Tested } from "@/dev/tests";
import { nameOf } from "@/dev/tree";
import type { Found, Hits } from "@/dev/wire";

/** The tests of the project and how they went the last time the person ran them. */
export function DevTests({ of }: { /** Those of somebody in the team. */ of?: Tested }) {
  const { tested: own, words, lang, project, link, openFile, openNamed, store } = useDesk();
  const { output: say } = words;
  const tested = of ?? own;
  const [files, setFiles] = useState<string[]>([]);
  useEffect(() => {
    if (tested) return;
    let live = true;
    const look = () => void link.call<Found>("GET", `/projects/${project.id}/find?q=test`).then(({ paths }) => { if (live) setFiles(paths.filter(isTest).sort()); }, () => {});
    look();
    const stop = store.hear(({ body }) => { if (body.kind === "disk") look(); });
    return () => { live = false; stop(); };
  }, [tested, link, project.id, store]);

  /** Where a test is written: where it failed, or where its name stands. */
  const go = async ({ path, line, name }: Test) => {
    if (path) return openNamed(path, { line: line ?? 1 });
    const found = await link.call<Hits>("GET", `/projects/${project.id}/search?q=${encodeURIComponent(name.split(/::| › | > /).at(-1)!)}&case=1`).catch(() => null);
    const hit = found?.hits.find((one) => isTest(one.path)) ?? found?.hits[0];
    if (hit) openFile(hit.path, { line: hit.line, column: hit.column });
  };
  const row = "flex w-full min-h-0! items-start gap-2 px-3 py-[3px] text-left hover:bg-[var(--t5)] hover:text-white pointer-coarse:min-h-11!";
  if (!tested) return (
    <div className="dev-tests-files min-h-0 flex-1 overflow-auto pb-2">
      <p className="px-3 pb-1 text-[var(--dim)]">{project.test ? say.notYet : say.noCommand}</p>
      <ul>{files.map((path) => <li key={path}><button type="button" onClick={() => openFile(path)} title={path} className={row}><Circle size={11} aria-hidden className="mt-1 shrink-0 text-[var(--dim)]" />{nameOf(path)}</button></li>)}</ul>
    </div>
  );
  const bad = tested.tests.filter(({ passed }) => !passed).length, good = tested.tests.length - bad;
  return (
    <div className="dev-tests min-h-0 flex-1 overflow-auto pb-2">
      <p role="status" className="flex gap-3 px-3 pb-1">{bad ? <b className="font-semibold text-[var(--red)]">{say.failed(bad)}</b> : null}{good ? <b className="font-semibold text-[var(--green)]">{say.passed(good)}</b> : null}<span className="ml-auto text-[12px] text-[var(--dim)]">{ago(tested.at, lang)}</span></p>
      <ul>
        {tested.tests.map((test) => (
          <li key={test.name}>
            <button type="button" onClick={() => void go(test)} title={say.where(test.name)} className={row}>
              {test.passed ? <Check size={13} aria-label={say.states.passed} className="mt-0.5 shrink-0 text-[var(--green)]" /> : <X size={13} aria-label={say.states.failed} className="mt-0.5 shrink-0 text-[var(--red)]" />}
              <span className="min-w-0"><span className={test.passed ? "" : "text-white"}>{test.name}</span>{test.got ? <span className="block text-[12px] text-[var(--red)]">{say.got(...test.got)}</span> : null}</span>
              {test.path ? <span className="ml-auto shrink-0 text-[12px] text-[var(--blue)]">{nameOf(test.path)}:{test.line}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
