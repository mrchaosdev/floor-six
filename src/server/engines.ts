/** How the server talks to each maker. All of them get the same instructions, the same material and the same schema, and answer with JSON. */
import { createHash } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";
import { MAKER, makerName, type Maker, type Tier } from "../team/staff";
import { MODELS, type Use } from "../team/cost";
import type { Lang } from "../team/jobs";
import { Trouble, type Hint } from "../team/trouble";
import { jsonOf, visible } from "./check";

const env = process.env;
/** An API that talks like OpenAI, at an address somebody chose. The key belongs to that address and goes nowhere else. */
export type Target = { url: string; key: string; model: string };
/** What was typed on the page, else what the server is set up with. Never half of each. */
const otherAt = (typed?: Target): Target | null => typed ?? (env.FLOOR_SIX_OTHER_URL && env.FLOOR_SIX_OTHER_MODEL ? { url: env.FLOOR_SIX_OTHER_URL, key: env.FLOOR_SIX_OTHER_KEY ?? "", model: env.FLOOR_SIX_OTHER_MODEL } : null);
/** One model serves all three sizes. */
const every = (model: string) => ({ haiku: model, sonnet: model, opus: model });
/** Change these to use other models, and add their prices in cost.ts. Haiku, sonnet and opus are the names of the three sizes. */
export const models = (other?: Target): Record<Maker, Record<Tier, string>> => ({
  claude: { haiku: env.FLOOR_SIX_HAIKU ?? MODELS.claude.haiku, sonnet: env.FLOOR_SIX_SONNET ?? MODELS.claude.sonnet, opus: env.FLOOR_SIX_OPUS ?? MODELS.claude.opus },
  gpt: { haiku: env.FLOOR_SIX_GPT_SMALL ?? MODELS.gpt.haiku, sonnet: env.FLOOR_SIX_GPT_MEDIUM ?? MODELS.gpt.sonnet, opus: env.FLOOR_SIX_GPT_LARGE ?? MODELS.gpt.opus },
  gemini: { haiku: env.FLOOR_SIX_GEMINI_SMALL ?? MODELS.gemini.haiku, sonnet: env.FLOOR_SIX_GEMINI_MEDIUM ?? MODELS.gemini.sonnet, opus: env.FLOOR_SIX_GEMINI_LARGE ?? MODELS.gemini.opus },
  deepseek: { haiku: env.FLOOR_SIX_DEEPSEEK_SMALL ?? MODELS.deepseek.haiku, sonnet: env.FLOOR_SIX_DEEPSEEK_MEDIUM ?? MODELS.deepseek.sonnet, opus: env.FLOOR_SIX_DEEPSEEK_LARGE ?? MODELS.deepseek.opus },
  glm: { haiku: env.FLOOR_SIX_GLM_SMALL ?? MODELS.glm.haiku, sonnet: env.FLOOR_SIX_GLM_MEDIUM ?? MODELS.glm.sonnet, opus: env.FLOOR_SIX_GLM_LARGE ?? MODELS.glm.opus },
  other: every(otherAt(other) ? `other:${otherAt(other)!.model}` : MODELS.other.opus),
});

/** Something we can put into words, in both languages. */
export class Problem extends Trouble {
  readonly vi: string;
  constructor(en: string, vi: string, hint?: Hint) {
    super(en, hint);
    this.vi = vi;
  }
}
const noKey = (maker: Maker) => new Problem(`There is no ${MAKER[maker].name} key yet.`, `Chưa có key của ${makerName(maker, "vi")}.`, { down: true });
const declined = (maker: Maker) => new Problem(`${MAKER[maker].name} declined this request.`, `${makerName(maker, "vi")} từ chối yêu cầu này.`, { all: true });
const broke = (maker: Maker) => new Problem(`The connection to ${MAKER[maker].name} broke off.`, `Mất kết nối với ${makerName(maker, "vi")} giữa chừng.`, { again: true, down: true });
const noCredit = (maker: Maker) => new Problem(`The ${MAKER[maker].name} account has run out of credit.`, `Tài khoản ${makerName(maker, "vi")} hết tiền.`, { down: true });
const early = (maker: Maker, why: string, hint?: Hint) => new Problem(`${MAKER[maker].name} stopped early (${why}).`, `${makerName(maker, "vi")} dừng giữa chừng (${why}).`, hint);
const REFUSED = /polic|safety|prohibited|invalid_prompt|blocked|usage guidelines/i;
/** Gemini names its limits, and then also tells you to look at your billing. That is about calls, not about money. */
const LIMITED = /quota exceeded for metric/i;
const BROKE = /insufficient_quota|insufficient.?balance|billing|credit balance|credit_balance/i;
/** Some makers echo the key they were sent. No message leaves the server with one in it. */
const SECRETS = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "OPENAI_API_KEY", "OPENAI_ADMIN_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "DEEPSEEK_API_KEY", "ZAI_API_KEY", "FLOOR_SIX_OTHER_KEY"];
const clean = (message: string, keys: (string | undefined)[]) =>
  [...keys, ...SECRETS.map((name) => env[name])].reduce<string>((text, key) => (key && key.trim().length >= 4 ? text.replaceAll(key.trim(), "[key]") : text), message).replace(/Bearer\s+[^\s"',;]+/gi, "Bearer [key]");
/** An error a maker reports in the middle of an answer. */
const reported = (maker: Maker, code: unknown, message = "unknown") => {
  const all = `${code ?? ""} ${message}`;
  if (REFUSED.test(all)) return declined(maker);
  if (code === "402" || code === 402 || (BROKE.test(all) && !LIMITED.test(all))) return noCredit(maker);
  return new Problem(`${MAKER[maker].name} answered with an error: ${message}`, `${MAKER[maker].name} báo lỗi: ${message}`, { again: true });
};

// The office tries again by itself, where you can see it. The SDKs would do it in silence.
/** Your key from the form, else the one on the server. Claude also takes the sign-in made by `ant auth login`. */
const claude = (key?: string) => (key ? new Anthropic({ apiKey: key, authToken: null, maxRetries: 0 }) : new Anthropic({ maxRetries: 0 }));
const gpt = (key = env.OPENAI_API_KEY) => { if (!key) throw noKey("gpt"); return new OpenAI({ apiKey: key, maxRetries: 0 }); };
const gemini = (key = env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY) => { if (!key) throw noKey("gemini"); return new GoogleGenAI({ apiKey: key }); };

/** Where the three makers that talk like OpenAI are, and the key for each. */
function endpoint(maker: "deepseek" | "glm" | "other", key?: string, other?: Target): { url: string; key: string } {
  if (maker === "other") {
    // What was typed is never topped up from the server: half of one and half of the other could send a key astray.
    const found = otherAt(other);
    if (!found) throw new Problem("There is no address and model for Other yet.", "Hãng khác chưa có địa chỉ và tên model.", { down: true });
    if (!URL.canParse(found.url) || !/^https?:$/.test(new URL(found.url).protocol)) throw new Problem("That address is not a web address. It starts with http:// or https://.", "Địa chỉ đó không phải địa chỉ web. Nó bắt đầu bằng http:// hoặc https://.", { down: true });
    return found;
  }
  const [url, own] = maker === "deepseek" ? [env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com", env.DEEPSEEK_API_KEY] : [env.ZAI_BASE_URL ?? "https://api.z.ai/api/paas/v4", env.ZAI_API_KEY];
  if (!(key || own)) throw noKey(maker);
  return { url, key: key || own! };
}
/**
 * The OpenAI library, pointed somewhere else. Only these headers leave, so nothing meant for OpenAI
 * (its key, organisation or extra headers in the environment) reaches another company, and a redirect cannot carry the key away.
 */
const compatible = ({ url, key }: { url: string; key: string }) => new OpenAI({
  baseURL: url, apiKey: "unused", adminAPIKey: null, organization: null, project: null, webhookSecret: null, maxRetries: 0,
  fetch: (to, init) => fetch(to, { ...init, redirect: "error", headers: { accept: "application/json", "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) } }),
});

/** What an address of your own has to offer, so the model can be picked rather than remembered. */
export async function listOther(other: Target): Promise<string[]> {
  const { data } = await compatible(endpoint("other", undefined, other)).models.list({ timeout: 8000, maxRetries: 0 });
  return Array.isArray(data) ? data.slice(0, 200).map(({ id }) => String(id)) : [];
}

/** Keys that answered lately where asking costs money, by their hash and until when. */
const proven = new Map<string, number>();
const PROVEN = 10 * 60_000;

/** Is the key good, and is the model there? Listing models costs nothing. */
async function reachCompatible(maker: "deepseek" | "glm" | "other", key?: string, other?: Target) {
  const at = endpoint(maker, key, other);
  const client = compatible(at);
  const options = { timeout: 8000, maxRetries: 0 };
  let listed: string[];
  try {
    const { data } = await client.models.list(options);
    if (!Array.isArray(data)) throw new Problem(`${MAKER[maker].name}: that address does not list its models.`, `${makerName(maker, "vi")}: địa chỉ đó không liệt kê model.`);
    listed = data.map(({ id }) => id);
  } catch (error) {
    const missing = (error as { status?: number }).status === 404;
    if (missing && maker === "other") throw new Problem("Nothing answers at that address. It usually ends in /v1.", "Địa chỉ đó không trả lời đúng. Thường nó kết thúc bằng /v1.", { down: true });
    // Z.ai does not say it can list models. If it cannot, one word from the cheapest model is the cheapest proof.
    if (!missing || maker !== "glm") throw error;
    const hash = createHash("sha256").update(`${at.url} ${at.key}`).digest("hex");
    // The page asks on every load, and this way of asking is paid for.
    if ((proven.get(hash) ?? 0) > Date.now()) return;
    await client.chat.completions.create({ model: models().glm.haiku, messages: [{ role: "user", content: "Hi" }], max_tokens: 1 }, options);
    proven.set(hash, Date.now() + PROVEN);
    return;
  }
  const wanted = otherAt(other)?.model;
  if (maker === "other" && !wanted) throw new Problem("Pick or type a model.", "Chọn hoặc gõ tên một model.", { down: true });
  // Ollama adds ":latest" to a name typed without a tag.
  if (maker === "other" && !listed.includes(wanted!) && !listed.includes(`${wanted}:latest`)) {
    const has = listed.slice(0, 5).join(", ") || "-";
    throw new Problem(`That address has no model called ${wanted}. It has: ${has}`, `Địa chỉ đó không có model tên ${wanted}. Nó có: ${has}`, { down: true });
  }
}

/** Asks for one model by name or for the list, which costs nothing and shows that the key works. */
export async function reach(maker: Maker, key?: string, other?: Target): Promise<void> {
  if (maker === "deepseek" || maker === "glm" || maker === "other") return reachCompatible(maker, key, other);
  const model = models()[maker].opus;
  if (maker === "claude") await claude(key).models.retrieve(model, undefined, { timeout: 8000, maxRetries: 0 });
  else if (maker === "gpt") await gpt(key).models.retrieve(model, { timeout: 8000, maxRetries: 0 });
  else await gemini(key).models.get({ model, config: { abortSignal: AbortSignal.timeout(8000) } });
}

export type Question = {
  model: string; tier: Tier; key?: string; other?: Target; signal: AbortSignal; system: string; input: string; schema: Record<string, unknown>; effort: "low" | "medium";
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

type Counted = OpenAI.CompletionUsage & { prompt_cache_hit_tokens?: number };
/** Cached tokens are counted inside the prompt, thinking inside the answer. */
export const compatibleUse = (model: string, usage: Counted, more: Partial<Use> = {}): Use => {
  const read = usage.prompt_tokens_details?.cached_tokens ?? usage.prompt_cache_hit_tokens ?? 0;
  return { model, input: (usage.prompt_tokens ?? 0) - read, output: usage.completion_tokens ?? 0, read, write: 0, writeLong: 0, ...more };
};

/**
 * DeepSeek, GLM and everything else that talks like OpenAI. They only promise JSON, not our shape,
 * so the schema goes into the instructions and the answer is checked here.
 */
const askCompatible = (maker: "deepseek" | "glm" | "other"): Engine => async ({ model, tier, key, other, signal, system, input, schema, effort, used, text, start }) => {
  const client = compatible(endpoint(maker, key, other));
  const sent = model.replace(/^other:/, "");
  const thinking = effort === "low" ? "low" : "high";
  const plain: OpenAI.ChatCompletionCreateParamsStreaming = {
    model: sent, stream: true,
    messages: [{ role: "system", content: `${system}\n\nAnswer with one JSON object and nothing else, without code fences. It must follow this JSON Schema:\n${JSON.stringify(schema)}` }, { role: "user", content: input }],
  };
  const extras = {
    response_format: { type: "json_object" as const },
    // GLM puts the usage on its last piece without being asked.
    ...(maker !== "glm" ? { stream_options: { include_usage: true } } : {}),
    // A server of your own has its own limits. Thinking is switched off there, or a small context is all thought and no answer.
    ...(maker === "other" ? { reasoning_effort: "none" as const } : maker === "deepseek" && tier === "haiku" ? { max_tokens: 16_000, thinking: { type: "disabled" } } : { max_tokens: 16_000, reasoning_effort: thinking as "low" | "high" }),
  };
  const stream = await client.chat.completions.create({ ...plain, ...extras }, { signal }).catch((error: unknown) => {
    // Not every server of your own knows these three.
    if (maker === "other" && [400, 422].includes((error as { status?: number }).status!)) return client.chat.completions.create(plain, { signal });
    throw error;
  });
  used([nothingYet(model)]);
  start();
  let said = "";
  let shown = "";
  let stop: string | null = null;
  for await (const chunk of stream) {
    if (chunk.usage) used([compatibleUse(model, chunk.usage)]);
    const choice = chunk.choices?.[0];
    // Thinking arrives next to the answer, as reasoning_content. It is never shown.
    if (choice?.delta?.content) {
      said += choice.delta.content;
      const draft = visible(said);
      // A closing tag on its own shows only now that what came before it was thinking.
      if (!draft.startsWith(shown)) { start(); shown = ""; }
      if (draft.length > shown.length) { text(draft.slice(shown.length)); shown = draft; }
    }
    stop = choice?.finish_reason ?? stop;
  }
  if (!stop) throw broke(maker);
  if (stop === "content_filter" || stop === "sensitive") throw declined(maker);
  if (stop === "insufficient_system_resource" || stop === "network_error" || stop === "aborted") throw early(maker, stop, { again: true, down: true });
  if (stop === "length" && maker === "other") throw new Problem("The model ran out of room before it finished. Raise its context length or pick another model.", "Model hết chỗ trước khi trả lời xong. Hãy tăng context length của nó hoặc chọn model khác.");
  if (stop !== "stop") throw early(maker, stop);
  // Blank, not JSON or the wrong shape: all of these are asked again.
  return jsonOf(said, schema);
};

export const ENGINES: Record<Maker, Engine> = { claude: askClaude, gpt: askGpt, gemini: askGemini, deepseek: askCompatible("deepseek"), glm: askCompatible("glm"), other: askCompatible("other") };

/** Seconds a maker asks us to stay away. Gemini only says it in its words: "Please retry in 32.5s", also with hours and minutes. */
const waitOf = (headers: unknown, words: string) => {
  const said = headers instanceof Headers ? headers.get("retry-after") : null;
  const [, hours = 0, minutes = 0, rest = 0, tiny] = /(?:retry|try again) in (?:([\d.]+) ?h)?(?:([\d.]+) ?m(?!s))?(?:([\d.]+) ?(m?)s)?/i.exec(words) ?? [];
  const seconds = !said ? Number(hours) * 3600 + Number(minutes) * 60 + Number(rest) / (tiny ? 1000 : 1) : Number.isNaN(Number(said)) ? (Date.parse(said) - Date.now()) / 1000 : Number(said);
  return seconds > 0 ? Math.min(3600, Math.ceil(seconds)) : undefined;
};
/** Google puts its errors into a list, and its library does not look in there for the words. */
const inList = (body: unknown): string | undefined => {
  if (typeof body !== "string" || !body.trimStart().startsWith("[")) return undefined;
  try { const said: unknown = JSON.parse(body)[0]?.error?.message; return typeof said === "string" ? said : undefined; } catch { return undefined; }
};
function problemOf(error: unknown, maker: Maker): Problem {
  if (error instanceof Problem) return error;
  const { name } = MAKER[maker];
  const ten = makerName(maker, "vi");
  if (error instanceof SyntaxError) return new Problem(`${name}’s answer could not be read.`, `Không đọc được câu trả lời của ${ten}.`, { again: true });
  if (error instanceof Anthropic.CredentialsError) return noKey(maker);
  if (maker === "other" && error instanceof OpenAI.APIConnectionError) return new Problem("Nothing answers at this address. Is Ollama running?", "Không có gì trả lời ở địa chỉ này. Ollama đã bật chưa?", { again: true, down: true });
  const { status, message: words = "", headers, code, type, body } = error as { status?: unknown; message?: string; headers?: unknown; code?: unknown; type?: unknown; body?: unknown };
  const listed = maker === "gemini" ? inList(body) : undefined;
  const message = listed === undefined ? words : `${String(status)} ${listed}`;
  // Z.ai puts its own number in the body: 1113 and 1309 mean nothing left to pay with, 1301 means it would not do it.
  if (maker === "glm" && (code === "1113" || code === "1309")) return noCredit(maker);
  if (maker === "glm" && code === "1301") return declined(maker);
  const all = `${String(code ?? "")} ${String(type ?? "")} ${message}`;
  // Also halfway through an answer, where there is no status, only what the maker wrote.
  if (status === 402 || code === 402 || code === "402" || (BROKE.test(all) && !LIMITED.test(all))) return noCredit(maker);
  // A broken stream, no network, a name that does not resolve. Claude can also report an error halfway, without a status.
  if (typeof status !== "number") return REFUSED.test(message) ? declined(maker) : broke(maker);
  if (status === 401 || (maker === "gemini" && status === 400 && /api key/i.test(message))) return new Problem(`The ${name} API key was not accepted.`, `${ten} không nhận API key này.`, { down: true });
  if (status === 400 && REFUSED.test(all)) return declined(maker);
  // Gemini says with a limit of nothing that a free key does not get this model. Waiting does not help.
  if (status === 403 || (status === 429 && /limit: 0[ ,]/.test(message))) return new Problem(`This ${name} API key may not use the model.`, `API key ${ten} này không được dùng model đó.`, { down: true, size: true });
  if (status === 404) return new Problem(`This ${name} account cannot use one of the models.`, `Tài khoản ${ten} này không dùng được một trong các model.`, { size: true });
  if (status === 429) return new Problem(`${name} gets too many requests at once.`, `${ten} đang nhận quá nhiều lượt gọi.`, { again: true, down: true, wait: waitOf(headers, message) });
  if (status === 408 || status === 409 || status >= 500) return new Problem(`${name} is having trouble (${status}).`, `${ten} đang trục trặc (${status}).`, { again: true, down: true, wait: waitOf(headers, message) });
  return new Problem(`${name} did not accept the request: ${message}`, `${ten} không nhận yêu cầu: ${message}`);
}

/** What went wrong, in words for whoever is looking at the page, and what can be done about it. */
export function explain(error: unknown, maker: Maker = "claude", lang: Lang = "en", keys: (string | undefined)[] = []): Hint & { error: string } {
  const problem = problemOf(error, maker);
  return { error: clean(lang === "vi" ? problem.vi : problem.message, keys), ...problem.hint };
}
