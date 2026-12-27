/** How the server talks to each maker. All three get the same instructions, the same material and the same schema, and answer with JSON. */
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { MAKER, type Maker, type Tier } from "./staff";
import { MODELS, type Use } from "./cost";

const env = process.env;
/** Change these to use other models, and add their prices in cost.ts. Haiku, sonnet and opus are the names of the three sizes. */
export const models = (): Record<Maker, Record<Tier, string>> => ({
  claude: { haiku: env.FLOOR_SIX_HAIKU ?? MODELS.claude.haiku, sonnet: env.FLOOR_SIX_SONNET ?? MODELS.claude.sonnet, opus: env.FLOOR_SIX_OPUS ?? MODELS.claude.opus },
  gpt: { haiku: env.FLOOR_SIX_GPT_SMALL ?? MODELS.gpt.haiku, sonnet: env.FLOOR_SIX_GPT_MEDIUM ?? MODELS.gpt.sonnet, opus: env.FLOOR_SIX_GPT_LARGE ?? MODELS.gpt.opus },
  gemini: { haiku: env.FLOOR_SIX_GEMINI_SMALL ?? MODELS.gemini.haiku, sonnet: env.FLOOR_SIX_GEMINI_MEDIUM ?? MODELS.gemini.sonnet, opus: env.FLOOR_SIX_GEMINI_LARGE ?? MODELS.gemini.opus },
});

export class Problem extends Error {}

/** Your key from the form, else the one on the server. Claude also takes the sign-in made by `ant auth login`. */
const claude = (key?: string) => (key ? new Anthropic({ apiKey: key, authToken: null }) : new Anthropic());
const gpt = (key = env.OPENAI_API_KEY) => { if (!key) throw new Problem("No API key yet."); return new OpenAI({ apiKey: key }); };
const gemini = (key = env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY) => { if (!key) throw new Problem("No API key yet."); return new GoogleGenAI({ apiKey: key }); };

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
  if (stop === "refusal") throw new Problem("Claude declined this request.");
  if (stop !== "end_turn") throw new Problem(`Claude stopped early (${stop}).`);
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
    if (event.type === "error") throw new Problem(`GPT answered with an error: ${event.message}`);
    if (event.type !== "response.completed" && event.type !== "response.incomplete" && event.type !== "response.failed") continue;
    const { response } = event;
    if (response.usage) used([gptUse(response.model, response.usage)]);
    if (event.type === "response.failed") throw new Problem(`GPT answered with an error: ${response.error?.message ?? "unknown"}`);
    if (event.type === "response.incomplete") throw new Problem(`GPT stopped early (${response.incomplete_details?.reason ?? "unknown"}).`);
    if (response.output.some((item) => item.type === "message" && item.content.some((part) => part.type === "refusal"))) throw new Problem("GPT declined this request.");
    return said;
  }
  throw new Problem("GPT’s answer stopped halfway.");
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
    { signal },
  );
  used([nothingYet(model)]);
  start();
  let said = "";
  for await (const event of stream) {
    if (event.event_type === "step.delta" && event.delta.type === "text") { said += event.delta.text; text(event.delta.text); }
    if (event.event_type === "error") throw new Problem(`Gemini answered with an error: ${event.error?.message ?? "unknown"}`);
    if (event.event_type !== "interaction.completed") continue;
    const { usage, status } = event.interaction;
    if (usage) used([geminiUse(model, usage)]);
    if (status !== "completed") throw new Problem(`Gemini stopped early (${status}).`);
    return said;
  }
  throw new Problem("Gemini’s answer stopped halfway.");
};

export const ENGINES: Record<Maker, Engine> = { claude: askClaude, gpt: askGpt, gemini: askGemini };

/** What went wrong, in words for whoever is looking at the page. */
export function explain(error: unknown, maker: Maker = "claude"): string {
  if (error instanceof Problem) return error.message;
  const name = MAKER[maker].name;
  if (error instanceof SyntaxError) return `${name}’s answer could not be read.`;
  const { status, message } = error as { status?: unknown; message?: string };
  if (typeof status === "number") {
    if (status === 401 || (maker === "gemini" && status === 400 && /api key/i.test(message ?? ""))) return `The ${name} API key was not accepted.`;
    if (status === 403) return `This ${name} API key may not use the model.`;
    if (status === 404) return `This ${name} account cannot use one of the models.`;
    if (status === 429) return `${name}: too many requests at once, or the credit has run out. Wait a minute and try again.`;
    if (status === 400) return `${name} did not accept the request: ${message}`;
    return `${name} answered with an error (${status}).`;
  }
  // The Claude SDK throws a plain error when it finds nothing to sign in with.
  if (maker === "claude" && !(error instanceof Anthropic.APIError)) return "No API key yet.";
  return `Could not reach ${name}.`;
}
