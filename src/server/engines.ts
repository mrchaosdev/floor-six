/** How the server talks to each maker. All three get the same instructions, the same material and the same schema, and answer with JSON. */
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { MAKER, type Maker, type Tier } from "../team/staff";
import { MODELS, type Use } from "../team/cost";
import type { Lang } from "../team/jobs";
import { Trouble, type Hint } from "../team/trouble";

const env = process.env;
/** Change these to use other models, and add their prices in cost.ts. Haiku, sonnet and opus are the names of the three sizes. */
export const models = (): Record<Maker, Record<Tier, string>> => ({
  claude: { haiku: env.FLOOR_SIX_HAIKU ?? MODELS.claude.haiku, sonnet: env.FLOOR_SIX_SONNET ?? MODELS.claude.sonnet, opus: env.FLOOR_SIX_OPUS ?? MODELS.claude.opus },
  gpt: { haiku: env.FLOOR_SIX_GPT_SMALL ?? MODELS.gpt.haiku, sonnet: env.FLOOR_SIX_GPT_MEDIUM ?? MODELS.gpt.sonnet, opus: env.FLOOR_SIX_GPT_LARGE ?? MODELS.gpt.opus },
  gemini: { haiku: env.FLOOR_SIX_GEMINI_SMALL ?? MODELS.gemini.haiku, sonnet: env.FLOOR_SIX_GEMINI_MEDIUM ?? MODELS.gemini.sonnet, opus: env.FLOOR_SIX_GEMINI_LARGE ?? MODELS.gemini.opus },
});

/** Something we can put into words, in both languages. */
export class Problem extends Trouble {
  readonly vi: string;
  constructor(en: string, vi: string, hint?: Hint) {
    super(en, hint);
    this.vi = vi;
  }
}
const noKey = (maker: Maker) => new Problem(`There is no ${MAKER[maker].name} key yet.`, `Chưa có key của ${MAKER[maker].name}.`, { down: true });
const declined = (maker: Maker) => new Problem(`${MAKER[maker].name} declined this request.`, `${MAKER[maker].name} từ chối yêu cầu này.`, { all: true });
const broke = (maker: Maker) => new Problem(`The connection to ${MAKER[maker].name} broke off.`, `Mất kết nối với ${MAKER[maker].name} giữa chừng.`, { again: true, down: true });
const noCredit = (maker: Maker) => new Problem(`The ${MAKER[maker].name} account has run out of credit.`, `Tài khoản ${MAKER[maker].name} hết tiền.`, { down: true });
const early = (maker: Maker, why: string, hint?: Hint) => new Problem(`${MAKER[maker].name} stopped early (${why}).`, `${MAKER[maker].name} dừng giữa chừng (${why}).`, hint);
const REFUSED = /polic|safety|prohibited|invalid_prompt|blocked|usage guidelines/i;
const BROKE = /insufficient_quota|billing|credit balance|credit_balance/i;
/** An error a maker reports in the middle of an answer. */
const reported = (maker: Maker, code: unknown, message = "unknown") => {
  const all = `${code ?? ""} ${message}`;
  if (REFUSED.test(all)) return declined(maker);
  if (BROKE.test(all)) return noCredit(maker);
  return new Problem(`${MAKER[maker].name} answered with an error: ${message}`, `${MAKER[maker].name} báo lỗi: ${message}`, { again: true });
};

// The office tries again by itself, where you can see it. The SDKs would do it in silence.
/** Your key from the form, else the one on the server. Claude also takes the sign-in made by `ant auth login`. */
const claude = (key?: string) => (key ? new Anthropic({ apiKey: key, authToken: null, maxRetries: 0 }) : new Anthropic({ maxRetries: 0 }));
const gpt = (key = env.OPENAI_API_KEY) => { if (!key) throw noKey("gpt"); return new OpenAI({ apiKey: key, maxRetries: 0 }); };
const gemini = (key = env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY) => { if (!key) throw noKey("gemini"); return new GoogleGenAI({ apiKey: key }); };

/** Asks for one model by name, which costs nothing and shows that the key works. */
export async function reach(maker: Maker, key?: string): Promise<void> {
  const model = models()[maker].opus;
  if (maker === "claude") await claude(key).models.retrieve(model, undefined, { timeout: 8000, maxRetries: 0 });
  else if (maker === "gpt") await gpt(key).models.retrieve(model, { timeout: 8000, maxRetries: 0 });
  else await gemini(key).models.get({ model, config: { abortSignal: AbortSignal.timeout(8000) } });
}

export type Question = {
  model: string; key?: string; signal: AbortSignal; system: string; input: string; schema: Record<string, unknown>; effort: "low" | "medium";
  /** Gets everything used so far. The last word replaces what came before. */
  used: (uses: Use[]) => void;
  text: (part: string) => void; start: () => void;
};
/** The JSON as text, or null when the maker says it did not fit the schema and asking again may help. */
type Engine = (question: Question) => Promise<string | null>;

/** Refusals in these categories are charged even when nothing was written. */
const CHARGED = ["bio", "frontier_llm", "reasoning_extraction"];
type Counts = Pick<Anthropic.Beta.BetaUsage, "input_tokens" | "output_tokens" | "cache_read_input_tokens" | "cache_creation_input_tokens" | "cache_creation">;
const useOf = (model: string, counts: Counts, more: Partial<Use>): Use => {
  const writeLong = counts.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  return { model, input: counts.input_tokens, output: counts.output_tokens, read: counts.cache_read_input_tokens ?? 0, write: (counts.cache_creation_input_tokens ?? 0) - writeLong, writeLong, ...more };
};
/** Everything one Claude answer is charged for. When a model declined and another one stepped in, both are in here, each at its own price. */
export function claudeUses({ model, usage, content, stop_reason, stop_details }: Anthropic.Beta.BetaMessage, asked = model): Use[] {
  const us = usage.inference_geo === "us" ? { us: true } : {};
  const free = (output: number, category?: string | null) => (output === 0 && !CHARGED.includes(category ?? "") ? { free: true } : {});
  const refused = stop_reason === "refusal";
  const why = stop_details?.type === "refusal" ? stop_details.category : null;
  const tries = (usage.iterations ?? []).filter((it) => it.type === "message" || it.type === "fallback_message");
  // Without a second model the totals say it all.
  if (!tries.some((it) => it.type === "fallback_message")) return [useOf(model, usage, { ...us, ...(refused ? free(usage.output_tokens, why) : {}) })];
  const handed = content.filter((block) => block.type === "fallback");
  return tries.map((it, i) => {
    const last = i === tries.length - 1;
    const category = last ? why : handed[i]?.trigger?.category;
    return useOf(it.model ?? asked, it, { ...us, ...(!last || refused ? free(it.output_tokens, category) : {}) });
  });
}

const askClaude: Engine = async ({ model, key, signal, system, input, schema, effort, used, text, start }) => {
  const small = model.includes("haiku");
  const stream = claude(key).beta.messages.stream(
    {
      model,
      max_tokens: 16_000,
      // Another Claude model steps in when one declines. Haiku has none, and a gateway may not know the option.
      ...(!small && !env.ANTHROPIC_BASE_URL ? { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const } : {}),
      output_config: { effort, format: { type: "json_schema", schema } },
      system,
      messages: [{ role: "user", content: input }],
    },
    { signal },
  );
  stream.on("streamEvent", (event) => {
    // Reading is charged from here on, whatever happens next. The full count replaces this at the end.
    if (event.type === "message_start") used([useOf(event.message.model, event.message.usage, { partial: true })]);
    if (event.type === "content_block_start" && event.content_block.type === "text") start();
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") text(event.delta.text);
  });
  const message = await stream.finalMessage();
  // Before anything can go wrong with the answer: a useless one costs the same.
  used(claudeUses(message, model));
  const stop = message.stop_reason as string;
  if (stop === "schema_enforcement_failed") return null;
  if (stop === "refusal") throw declined("claude");
  if (stop !== "end_turn") throw early("claude", stop);
  return message.content.filter((block) => block.type === "text").at(-1)?.text ?? "";
};

/** OpenAI counts cached tokens and thinking inside the totals. */
export const gptUse = (model: string, usage: OpenAI.Responses.ResponseUsage, more: Partial<Use> = {}): Use => {
  const { cached_tokens: read = 0, cache_write_tokens: wrote = 0, cache_write_tokens_details: detail } = usage.input_tokens_details ?? {};
  const writeLong = detail?.ttl_12h_tokens ?? 0;
  return { model, input: usage.input_tokens - read - wrote, output: usage.output_tokens, read, write: wrote - writeLong, writeLong, ...more };
};
const nothingYet = (model: string): Use => ({ model, input: 0, output: 0, read: 0, write: 0, writeLong: 0, partial: true });

const askGpt: Engine = async ({ model, key, signal, system, input, schema, effort, used, text, start }) => {
  const stream = await gpt(key).responses.create(
    {
      model, instructions: system, input, stream: true, store: false, max_output_tokens: 16_000,
      reasoning: { effort },
      text: { format: { type: "json_schema", name: "answer", strict: true, schema } },
      // Storing a prompt costs extra, and no two of these are the same.
      ...(/^gpt-(6|5\.6)/.test(model) ? { prompt_cache_options: { mode: "explicit" as const } } : {}),
    },
    { signal },
  );
  // OpenAI only says what was used at the end.
  used([nothingYet(model)]);
  start();
  let said = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") { said += event.delta; text(event.delta); }
    if (event.type === "error") throw reported("gpt", event.code, event.message);
    if (event.type !== "response.completed" && event.type !== "response.incomplete" && event.type !== "response.failed") continue;
    const { response } = event;
    if (response.usage) used([gptUse(response.model, response.usage)]);
    if (event.type === "response.failed") throw reported("gpt", response.error?.code, response.error?.message);
    if (event.type === "response.incomplete") throw response.incomplete_details?.reason === "content_filter" ? declined("gpt") : early("gpt", response.incomplete_details?.reason ?? "unknown");
    if (response.output.some((item) => item.type === "message" && item.content.some((part) => part.type === "refusal"))) throw declined("gpt");
    return said;
  }
  throw broke("gpt");
};

type GeminiCounts = { total_input_tokens?: number; total_cached_tokens?: number; total_output_tokens?: number; total_thought_tokens?: number };
/** Gemini counts thinking next to the answer, and charges both as written. */
export const geminiUse = (model: string, usage: GeminiCounts, more: Partial<Use> = {}): Use => {
  const read = usage.total_cached_tokens ?? 0;
  return { model, input: (usage.total_input_tokens ?? 0) - read, output: (usage.total_output_tokens ?? 0) + (usage.total_thought_tokens ?? 0), read, write: 0, writeLong: 0, ...more };
};

const askGemini: Engine = async ({ model, key, signal, system, input, schema, effort, used, text, start }) => {
  const stream = await gemini(key).interactions.create(
    {
      model, input, system_instruction: system, stream: true, store: false, automatic_continuation: false,
      generation_config: { thinking_level: effort, max_output_tokens: 16_000 },
      response_format: { type: "text", mime_type: "application/json", schema },
    },
    { signal, maxRetries: 0 },
  );
  used([nothingYet(model)]);
  start();
  let said = "";
  for await (const event of stream) {
    if (event.event_type === "step.delta" && event.delta.type === "text") { said += event.delta.text; text(event.delta.text); }
    if (event.event_type === "error") throw reported("gemini", event.error?.code, event.error?.message);
    if (event.event_type !== "interaction.completed") continue;
    const { usage, status } = event.interaction;
    if (usage) used([geminiUse(model, usage)]);
    if (status !== "completed") throw early("gemini", status, { again: status === "failed" || status === "cancelled" });
    return said;
  }
  throw broke("gemini");
};

export const ENGINES: Record<Maker, Engine> = { claude: askClaude, gpt: askGpt, gemini: askGemini };

/** Seconds a maker asks us to stay away. */
const waitOf = (headers: unknown) => {
  const said = headers instanceof Headers ? headers.get("retry-after") : null;
  if (!said) return undefined;
  const seconds = Number.isNaN(Number(said)) ? (Date.parse(said) - Date.now()) / 1000 : Number(said);
  return seconds > 0 ? Math.min(3600, Math.ceil(seconds)) : undefined;
};
function problemOf(error: unknown, maker: Maker): Problem {
  if (error instanceof Problem) return error;
  const { name } = MAKER[maker];
  if (error instanceof SyntaxError) return new Problem(`${name}’s answer could not be read.`, `Không đọc được câu trả lời của ${name}.`, { again: true });
  if (error instanceof Anthropic.CredentialsError) return noKey(maker);
  const { status, message = "", headers, code, type } = error as { status?: unknown; message?: string; headers?: unknown; code?: unknown; type?: unknown };
  // A broken stream, no network, a name that does not resolve. Claude can also report an error halfway, without a status.
  if (typeof status !== "number") return REFUSED.test(message) ? declined(maker) : broke(maker);
  const all = `${String(code ?? "")} ${String(type ?? "")} ${message}`;
  if (status === 402 || BROKE.test(all)) return noCredit(maker);
  if (status === 401 || (maker === "gemini" && status === 400 && /api key/i.test(message))) return new Problem(`The ${name} API key was not accepted.`, `${name} không nhận API key này.`, { down: true });
  if (status === 400 && REFUSED.test(all)) return declined(maker);
  if (status === 403) return new Problem(`This ${name} API key may not use the model.`, `API key ${name} này không được dùng model đó.`, { down: true });
  if (status === 404) return new Problem(`This ${name} account cannot use one of the models.`, `Tài khoản ${name} này không dùng được một trong các model.`);
  if (status === 429) return new Problem(`${name} gets too many requests at once.`, `${name} đang nhận quá nhiều lượt gọi.`, { again: true, down: true, wait: waitOf(headers) });
  if (status === 408 || status === 409 || status >= 500) return new Problem(`${name} is having trouble (${status}).`, `${name} đang trục trặc (${status}).`, { again: true, down: true, wait: waitOf(headers) });
  return new Problem(`${name} did not accept the request: ${message}`, `${name} không nhận yêu cầu: ${message}`);
}

/** What went wrong, in words for whoever is looking at the page, and what can be done about it. */
export function explain(error: unknown, maker: Maker = "claude", lang: Lang = "en"): Hint & { error: string } {
  const problem = problemOf(error, maker);
  return { error: lang === "vi" ? problem.vi : problem.message, ...problem.hint };
}
