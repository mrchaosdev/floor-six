import type { Lang } from "./jobs";
import { MAKERS, STAFF, type Maker, type Model, type Role, type Tier } from "./staff";

/** The model behind each maker and size. The page takes over what the server says it uses. */
export const MODELS: Record<Maker, Record<Tier, string>> = {
  claude: { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-6", opus: "claude-opus-5-6" },
  gpt: { haiku: "gpt-6-luna", sonnet: "gpt-6.2-sol", opus: "gpt-6.3-astra" },
  gemini: { haiku: "gemini-3.5-flash-lite", sonnet: "gemini-helium", opus: "gemini-4-carbon" },
  // DeepSeek has two models. The small size is the first of them with thinking switched off.
  deepseek: { haiku: "deepseek-flash", sonnet: "deepseek-flash", opus: "deepseek-v4-pro" },
  glm: { haiku: "glm-5.3-flash", sonnet: "glm-5.3", opus: "glm-5.4" },
  // Whatever you typed. The mark in front keeps a model you named yourself from being given somebody’s price.
  other: { haiku: "other:my-model", sonnet: "other:my-model", opus: "other:my-model" },
};
/** A model the way people know it. */
export const shortName = (model: string) => model.replace(/^(claude-|other:)/, "");
export const modelId = ({ maker, tier }: Model) => shortName(MODELS[maker][tier]);
export const makerOf = (model: string): Maker | null => MAKERS.find((maker) => model.startsWith(maker)) ?? null;

/** Dollars for a million tokens. `read` is for tokens that come out of the prompt cache. */
type Rate = { input: number; output: number; read: number };
const rate = (input: number, output: number, read: number): Rate => ({ input, output, read });
/** A prompt of more than `over` tokens makes the whole call cost this instead. */
type Long = Rate & { over: number };
const long = (over: number, input: number, output: number, read: number): { long: Long } => ({ long: { over, ...rate(input, output, read) } });
/** OpenAI doubles reading and adds half to writing above 272,000 tokens. */
const openai = (input: number, output: number, read: number) => ({ ...rate(input, output, read), ...long(272_000, input * 2, output * 1.5, read * 2) });
/**
 * List prices on 27 December 2026. A model that is not here gets no price, never a guess.
 * platform.claude.com/docs/en/about-claude/pricing, developers.openai.com/api/docs/pricing, aistudio.google.com/docs/pricing,
 * api-docs.deepseek.com/quick_start/pricing, docs.z.ai/guides/overview/pricing
 * DeepSeek charges half outside its peak hours. These are the peak prices, so the bill is never too low.
 */
const RATES: Record<string, Rate & { long?: Long }> = {
  "claude-fable-5-2": rate(8, 40, 0.2), "claude-fable-5-1": rate(10, 50, 0.25), "claude-fable-5": rate(10, 50, 1),
  "claude-opus-5-6": rate(4, 20, 0.2), "claude-opus-5-5": rate(4, 20, 0.2), "claude-opus-5": rate(5, 25, 0.5), "claude-opus-4-8": rate(5, 25, 0.5), "claude-opus-4-7": rate(5, 25, 0.5), "claude-opus-4-6": rate(5, 25, 0.5),
  "claude-sonnet-5-6": rate(2, 10, 0.1), "claude-sonnet-5-5": rate(2, 10, 0.1), "claude-sonnet-5": rate(2, 10, 0.2), "claude-sonnet-4-6": rate(3, 15, 0.3),
  "claude-haiku-5-5": { ...rate(0.1, 0.5, 0.01), ...long(100_000, 0.5, 2.5, 0.05) }, "claude-haiku-4-5": rate(1, 5, 0.1),
  "gpt-6.3-astra": openai(8, 40, 0.4), "gpt-6.2-astra": openai(8, 40, 0.4), "gpt-6.2-sol": openai(2, 10, 0.1), "gpt-6.1-sol": openai(2, 10, 0.1), "gpt-6.1-terra": openai(1, 5, 0.05), "gpt-6-luna": openai(0.1, 0.5, 0.01),
  "gpt-5.6-sol": openai(5, 30, 0.5), "gpt-5.6-terra": openai(2, 12, 0.2), "gpt-5.6-luna": openai(0.2, 1.2, 0.02),
  "gemini-4-carbon": rate(4, 20, 0.2), "gemini-4-neon": rate(3, 15, 0.15), "gemini-4-hydrogen": rate(1.5, 7.5, 0.075), "gemini-helium": rate(1.5, 7.5, 0.075), "gemini-3.5-flash-lite": rate(0.3, 2.5, 0.03),
  "gemini-3.1-pro-preview": { ...rate(2, 12, 0.2), ...long(200_000, 4, 18, 0.4) },
  "deepseek-flash": rate(0.3, 1.2, 0.006), "deepseek-v4-pro": rate(1.32, 3.96, 0.044),
  "glm-5.4": rate(1.4, 4.4, 0.26), "glm-5.3": rate(1.4, 4.4, 0.26), "glm-5.2": rate(1.4, 4.4, 0.26), "glm-5.1": rate(1.4, 4.4, 0.26), "glm-5": rate(1, 3.2, 0.2),
  "glm-5.3-flash": rate(0.15, 0.5, 0.03), "glm-5.3-flashx": rate(0.37, 1.25, 0.075), "glm-4.7": rate(0.6, 2.2, 0.11), "glm-4.6": rate(0.6, 2.2, 0.11),
};
export const rateOf = (model: string) => RATES[model.replace(/-(\d{8}|\d{4}-\d\d-\d\d)$/, "")] ?? null;

/** What one call to a model used, as its maker counts it. */
export type Use = {
  model: string; input: number; output: number;
  /** Prompt cache: written for five minutes, written for an hour, and read back. */
  write: number; writeLong: number; read: number;
  /** Still running or cut off, so there is more than this. */
  partial?: boolean;
  /** Declined before it wrote anything, in a way that is not charged. */
  free?: boolean;
  /** Kept inside the United States, which costs a tenth more. */
  us?: boolean;
};
/** Passes on what a call used. The same `call` again replaces what was said before. */
export type Meter = (call: string, uses: Use[]) => void;
export type Step = "plan" | "make" | "check" | "fix" | "merge" | "talk";
export const STEPS: Step[] = ["plan", "make", "check", "fix", "merge", "talk"];
/** One call on the bill. `part` is the task it was for. */
export type Spend = { id: string; job: number; who: Role; step: Step; part: string | null; real: boolean; uses: Use[] };

export const readOf = (use: Use) => use.input + use.write + use.writeLong + use.read;

/** Null when the price of the model is not known. */
export function priceOf(use: Use, model = use.model): number | null {
  if (use.free) return 0;
  const found = rateOf(model);
  if (!found) return null;
  const { input, output, read } = found.long && readOf(use) > found.long.over ? found.long : found;
  const cost = use.input * input + use.write * input * 1.25 + use.writeLong * input * 2 + use.read * read + use.output * output;
  return (cost / 1e6) * (use.us ? 1.1 : 1);
}

export type Sum = { cost: number; read: number; written: number; calls: number; models: string[]; partial: boolean; unknown: string[] };
export function sum(spends: Spend[], model?: string): Sum {
  const uses = spends.flatMap((spend) => spend.uses);
  return {
    cost: uses.reduce((total, use) => total + (priceOf(use, model) ?? 0), 0),
    read: uses.reduce((total, use) => total + readOf(use), 0),
    written: uses.reduce((total, use) => total + use.output, 0),
    calls: spends.length,
    models: [...new Set(uses.map((use) => use.model))],
    partial: uses.some((use) => use.partial),
    unknown: [...new Set(uses.filter((use) => priceOf(use, model) === null).map((use) => use.model))],
  };
}
export const byPerson = (spends: Spend[]) => [...new Set([...STAFF.map(({ id }) => id), ...spends.map(({ who }) => who)])].map((who) => ({ who, ...sum(spends.filter((spend) => spend.who === who)) })).filter(({ calls }) => calls);
export const byMaker = (spends: Spend[]) => MAKERS.map((maker) => ({ maker, ...sum(spends.map((spend) => ({ ...spend, uses: spend.uses.filter((use) => makerOf(use.model) === maker) })).filter(({ uses }) => uses.length)) })).filter(({ calls }) => calls);
export const byStep = (spends: Spend[]) => STEPS.map((step) => ({ step, ...sum(spends.filter((spend) => spend.step === step)) })).filter(({ calls }) => calls);

const locale = (lang: Lang) => (lang === "vi" ? "vi-VN" : "en-US");
export const count = (n: number, lang: Lang) => n.toLocaleString(locale(lang));
/** Agents often cost less than a cent, so small amounts keep four decimals. */
export function money(n: number, lang: Lang): string {
  if (n > 0 && n < 0.0001) return `<$${(0.0001).toLocaleString(locale(lang), { minimumFractionDigits: 4 })}`;
  const digits = n === 0 || n >= 1 ? 2 : 4;
  return `$${n.toLocaleString(locale(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}
/** A price from the list: $4, $0.10. */
export const listed = (n: number, lang: Lang) => n.toLocaleString(locale(lang), { minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
/** “≈” is the demo’s estimate, “≥” means something is still running, was cut off or has no known price. */
export const total = ({ cost, partial, unknown }: Sum, real: boolean, lang: Lang) =>
  // Nothing with a price is not the same as free.
  unknown.length && !cost ? "$?" : `${unknown.length || (real && partial) ? "≥ " : real ? "" : "≈ "}${money(cost, lang)}`;

/** What the script would have used: the length of the texts, at three characters a token, plus the standing instructions. Thinking is left out, nobody can know it. */
export const guess = ({ maker, tier }: Model, input: unknown, output: unknown, instructions = 500): Use[] => {
  const tokens = (value: unknown) => Math.ceil(JSON.stringify(value).length / 3);
  return [{ model: MODELS[maker][tier], input: instructions + tokens(input), output: tokens(output), write: 0, writeLong: 0, read: 0 }];
};
