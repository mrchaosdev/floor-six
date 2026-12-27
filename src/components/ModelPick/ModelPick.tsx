import { MODELS, modelId } from "@/team/cost";
import type { View } from "@/team/director";
import { lesson } from "@/content/lesson";
import { MAKER, MAKERS, TIERS, type Maker, type Model, type Tier } from "@/team/staff";

/** Every model there is, by maker. Sizes above `top` and makers without a key cannot be picked. */
export function ModelPick({ view, value, top, label, disabled, className, onPick }: { view: View; value: Model; top: Tier; label: string; disabled?: boolean; className: string; onPick: (tier: Tier, maker: Maker) => void }) {
  const { look, ready } = view;
  const words = lesson(look.lang).makers;
  return (
    <select aria-label={label} title={MODELS[value.maker][value.tier]} value={`${value.maker}/${value.tier}`} disabled={disabled} className={className}
      onChange={(event) => { const [maker, tier] = event.target.value.split("/") as [Maker, Tier]; onPick(tier, maker); }}>
      {MAKERS.map((maker) => (
        <optgroup key={maker} label={ready.includes(maker) ? MAKER[maker].name : `${MAKER[maker].name} (${words.noKey})`} disabled={!ready.includes(maker)}>
          {TIERS.map((tier, i) => <option key={tier} value={`${maker}/${tier}`} disabled={i > TIERS.indexOf(top)}>{maker === "claude" ? look.tier[tier] : modelId({ maker, tier })}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
