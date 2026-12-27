import type { Look } from "@/content/looks";
import { Words } from "../Word";
import { MODELS, listed, rateOf, shortName } from "@/team/cost";
import { MAKERS, TIERS, makerName } from "@/team/staff";

const WORDS = {
  en: { title: "What it costs", intro: "List prices of 27 December 2026, in dollars for a million tokens.", maker: "Maker", sizes: { haiku: "Small", sonnet: "Medium", opus: "Large" }, read: "read", write: "write", none: "no price known" },
  vi: { title: "Giá bao nhiêu", intro: "Giá niêm yết ngày 27/12/2026, tính bằng đô la cho một triệu token AI đọc hoặc viết. Hãng có thể đổi giá, nên xem lại trước khi dùng nhiều.", maker: "Hãng", sizes: { haiku: "Nhỏ", sonnet: "Vừa", opus: "Lớn" }, read: "đọc", write: "viết", none: "chưa rõ giá" },
};

/** Every model the team can use and what its maker asks for it, side by side. */
export function Prices({ look }: { look: Look }) {
  const words = WORDS[look.lang];
  return (
    <div className="prices mt-8">
      <h2 className="f6-big text-[clamp(2.1rem,3vw,3rem)]">{words.title}</h2>
      <p className="mt-2 max-w-[90ch]"><Words lang={look.lang}>{words.intro}</Words></p>
      <table className="mt-4 block w-full border-[3px] border-[var(--ink)] bg-white text-left text-[var(--ink)] md:table">
        <thead className="max-md:sr-only"><tr className="bg-[var(--ink)] text-white"><th scope="col" className="px-4 py-2 font-semibold">{words.maker}</th>{TIERS.map((tier) => <th key={tier} scope="col" className="px-4 py-2 font-semibold">{words.sizes[tier]}</th>)}</tr></thead>
        <tbody className="max-md:block">
          {MAKERS.filter((maker) => maker !== "other").map((maker) => (
            <tr key={maker} className="border-b-2 border-[var(--ink)]/20 last:border-0 max-md:block max-md:px-4 max-md:py-3">
              <th scope="row" className="f6-big text-2xl max-md:block md:px-4 md:py-2.5">{makerName(maker, look.lang)}</th>
              {TIERS.map((tier) => {
                const model = MODELS[maker][tier];
                const price = rateOf(model);
                return (
                  <td key={tier} className="max-md:mt-1 max-md:flex max-md:flex-wrap max-md:justify-between max-md:gap-x-4 md:px-4 md:py-2.5">
                    <span className="block font-semibold">{shortName(model)}</span>
                    <span className="block text-base">{price ? `$${listed(price.input, look.lang)} ${words.read}, $${listed(price.output, look.lang)} ${words.write}` : words.none}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
