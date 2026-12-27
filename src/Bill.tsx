import { MODELS, byMaker, byPerson, byStep, count, money, sum, total } from "./cost";
import type { View } from "./director";
import { lesson } from "./lesson";
import { MAKER, MAKERS, TIERS, person } from "./staff";

const jobOf = (view: View) => view.spends.filter((spend) => spend.job === view.job);

/** What this job has used so far, small enough for a tab. */
export function Total({ view }: { view: View }) {
  const spends = jobOf(view);
  return spends.length ? <span className="font-normal tabular-nums">{total(sum(spends), spends.some(({ real }) => real), view.look.lang)}</span> : null;
}

/** Real money only, over all jobs, dropped ones too. */
export function Session({ view }: { view: View }) {
  const real = view.spends.filter((spend) => spend.real);
  return real.length ? <span className="mt-2 block">{lesson(view.look.lang).cost.session}: <b className="font-semibold text-white tabular-nums">{total(sum(real), true, view.look.lang)}</b></span> : null;
}

/** Who used what, and what it was spent on. */
export function Bill({ view }: { view: View }) {
  const { lang } = view.look;
  const words = lesson(lang).cost;
  const spends = jobOf(view);
  if (!spends.length) return <div className="grid h-full place-items-center px-6 text-center"><p className="max-w-[44ch]">{words.empty}<Session view={view} /></p></div>;
  const real = spends.some((spend) => spend.real);
  const all = sum(spends);
  const people = byPerson(spends);
  const steps = byStep(spends);
  const makers = byMaker(spends);
  const most = Math.max(...people.map(({ cost }) => cost), 1e-9);
  const share = (cost: number) => (all.cost ? `${Math.round((cost / all.cost) * 100)}%` : "0%");
  const name = (models: string[]) => models.map((model) => model.replace(/^claude-/, "")).join(", ");
  const amount = (item: typeof all) => (item.unknown.length && !item.cost ? words.noPrice : total(item, real, lang));
  const list = "mt-1.5 grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 gap-y-0.5";

  return (
    <div className="relative h-full overflow-auto text-[15px]">
      <table className="w-full min-w-[42rem] tabular-nums [&_td]:py-[.42rem] [&_td]:pr-4 [&_td:first-child]:pl-4 [&_th]:py-2 [&_th]:pr-4 [&_th]:font-medium [&_th:first-child]:pl-4">
        <thead><tr>{words.head.map((label, i) => <th key={label || "%"} scope="col" className={i === 3 ? "w-[22%]" : i > 1 ? "text-right" : "text-left"}>{label || <span className="sr-only">%</span>}</th>)}</tr></thead>
        <tbody>
          {people.map((item) => (
            <tr key={item.who} className="border-t border-[var(--t2)]">
              <td className="font-semibold whitespace-nowrap" style={{ color: person(item.who).ink }}>{person(item.who).name}</td>
              <td>{name(item.models)}</td>
              <td className="text-right whitespace-nowrap text-white">{amount(item)}</td>
              <td><span className="flex items-center gap-2"><span className="h-3 min-w-0 flex-1"><i className="block h-full min-w-[2px]" style={{ background: person(item.who).ink, width: `${(item.cost / most) * 100}%` }} /></span><span className="w-[4ch] shrink-0 text-right">{share(item.cost)}</span></span></td>
              <td className="text-right">{item.calls}</td><td className="text-right">{count(item.read, lang)}</td><td className="text-right">{count(item.written, lang)}</td>
            </tr>
          ))}
          <tr className="border-y-2 border-[var(--t3)] font-semibold text-white">
            <td colSpan={2}>{words.all}</td><td className="text-right whitespace-nowrap">{amount(all)}</td><td /><td className="text-right">{all.calls}</td><td className="text-right">{count(all.read, lang)}</td><td className="text-right">{count(all.written, lang)}</td>
          </tr>
        </tbody>
      </table>
      <div className="grid gap-x-10 gap-y-5 px-4 pt-3 pb-5 md:grid-cols-2">
        <section>
          <h3 className="font-semibold text-[var(--hot2)]">{words.where}</h3>
          <dl className={list}>{steps.map((item) => <div key={item.step} className="contents"><dt>{words.steps[item.step]}</dt><dd className="text-right text-white tabular-nums">{amount(item)}</dd><dd className="w-[4ch] text-right tabular-nums">{share(item.cost)}</dd></div>)}</dl>
          {makers.length > 1 ? <><h3 className="mt-4 font-semibold text-[var(--hot2)]">{words.byMaker}</h3><dl className={list}>{makers.map((item) => <div key={item.maker} className="contents"><dt>{MAKER[item.maker].name}</dt><dd className="text-right text-white tabular-nums">{amount(item)}</dd><dd className="w-[4ch] text-right tabular-nums">{share(item.cost)}</dd></div>)}</dl></> : null}
        </section>
        <section>
          <h3 className="font-semibold text-[var(--hot2)]">{words.what}</h3>
          <table className="mt-1 w-full tabular-nums [&_td]:py-0.5 [&_td]:text-right [&_th]:font-medium">
            <thead><tr><td />{words.sizes.map((size) => <th key={size} scope="col" className="text-right">{size}</th>)}</tr></thead>
            <tbody>{MAKERS.map((maker) => <tr key={maker}><th scope="row" className="text-left">{MAKER[maker].name}</th>{TIERS.map((tier) => { const it = sum(spends, MODELS[maker][tier]); return <td key={tier} title={MODELS[maker][tier]} className="text-white">{it.unknown.length ? "?" : money(it.cost, lang)}</td>; })}</tr>)}</tbody>
          </table>
          <p className="mt-1.5">{words.whatNote}</p>
        </section>
        <p className="max-w-[80ch] md:col-span-2">{real ? words.real : words.demo}{all.partial || all.unknown.length ? ` ${words.more}` : ""}<Session view={view} /></p>
      </div>
    </div>
  );
}
