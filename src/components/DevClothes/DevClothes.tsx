import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { HATS, HAT_ART, SHIRTS, dressed, dye, hatBits, outfitOf, type Hat, type Outfit, type Shirt } from "@/dev/clothes";
import { useDesk } from "@/dev/desk";
import { setSettings, settings, useSettings } from "@/dev/settings";

/** A shirt laid flat, ten by eight, cut as low as the ones people wear so that a pattern looks the same. */
const CUT = ["..xx..xx..", ".xxxxxxxx.", "xxxxxxxxxx", "xx.xxxx.xx", "...xxxx...", "...xxxx...", "...xxxx..."];
const dot = (x: number, y: number, color: string) => <rect key={`${x} ${y}`} x={x} y={y} width={1.02} height={1.02} fill={color} />;
const None = () => <span className="text-[16px] leading-none text-[var(--dim)]">–</span>;
const ShirtSign = ({ shirt }: { shirt: Shirt }) => (shirt === "usual" ? <None /> : <svg aria-hidden width={25} height={20} viewBox="0 0 10 8" shapeRendering="crispEdges">{CUT.flatMap((row, y) => [...row].flatMap((letter, x) => (letter === "x" ? [dot(x, y, dye(shirt, x + 3, y + 8, x < 2 || x > 7, true))] : [])))}</svg>);
const HatSign = ({ hat }: { hat: Hat }) => (hat === "none" ? <None /> : <svg aria-hidden width={32} height={20} viewBox={`0 ${HAT_ART[hat].sit - HAT_ART[hat].rows.length / 2 - 5} 16 10`} shapeRendering="crispEdges">{hatBits(hat).map(({ x, y, color }) => dot(x, y, color))}</svg>);

/** What somebody wears. Only for the fun of it, and it stays in this browser. */
export function DevClothes({ id }: { id: string }) {
  const { words: { crew: say } } = useDesk();
  const all = useSettings();
  if (!all.fun) return null;
  const now = outfitOf(all, id);
  const wear = (change: Partial<Outfit>) => setSettings({ clothes: dressed(settings().clothes, id, change) });
  const button = (key: string, name: string, on: boolean, press: () => void, sign: ReactNode) => <button key={key} type="button" aria-pressed={on} aria-label={name} title={name} onClick={press} className={cn("grid h-8 min-w-0 place-items-center border", on ? "border-[var(--sun)] bg-[#4d3c14]" : "border-[var(--t2)] bg-[var(--t1)] hover:bg-[var(--t5)]")}>{sign}</button>;
  return (
    <div className="dev-clothes grid gap-1.5">
      <p className="font-semibold text-white">{say.clothes}</p>
      <div role="group" aria-label={say.hat} className="dev-clothes-hats grid grid-cols-8 gap-1">{HATS.map((hat) => button(hat, say.hats[hat], now.hat === hat, () => wear({ hat }), <HatSign hat={hat} />))}</div>
      <div role="group" aria-label={say.shirt} className="dev-clothes-shirts grid grid-cols-8 gap-1">{SHIRTS.map((shirt) => button(shirt, say.shirts[shirt], now.shirt === shirt, () => wear({ shirt }), <ShirtSign shirt={shirt} />))}</div>
    </div>
  );
}
