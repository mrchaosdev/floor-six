import { MODELS, modelId } from "@/team/cost";
import type { View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { MAKERS, TIERS, makerName, type Maker, type Model, type Tier } from "@/team/staff";

/** Every model there is, by maker. Sizes above `top` and makers without a key cannot be picked. */
export function ModelPick({ view, value, top, label, disabled, className, onPick }: { view: View; value: Model; top: Tier; label: string; disabled?: boolean; className: string; onPick: (tier: Tier, maker: Maker) => void }) {
  const { look, ready } = view;
  const words = lesson(look.lang).makers;
  const { sizes } = lesson(look.lang).cost;
  // Where one model serves two sizes, the size tells them apart.
  const option = (maker: Maker, tier: Tier, i: number) => (maker === "claude" ? look.tier[tier] : `${modelId({ maker, tier })}${TIERS.some((other) => other !== tier && MODELS[maker][other] === MODELS[maker][tier]) ? ` (${sizes[i]})` : ""}`);
  return (
    <select aria-label={label} title={modelId(value)} value={`${value.maker}/${value.tier}`} disabled={disabled} className={className}
      onChange={(event) => { const [maker, tier] = event.target.value.split("/") as [Maker, Tier]; onPick(tier, maker); }}>
      {MAKERS.map((maker) => (
        <optgroup key={maker} label={ready.includes(maker) ? makerName(maker, look.lang) : `${makerName(maker, look.lang)} (${words.noKey})`} disabled={!ready.includes(maker)}>
          {TIERS.map((tier, i) => <option key={tier} value={`${maker}/${tier}`} disabled={i > TIERS.indexOf(top)}>{option(maker, tier, i)}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
