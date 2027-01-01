import { createServer as createHttp } from "node:http";

export const counts = (input_tokens, output_tokens) => ({ input_tokens, output_tokens, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null });
export const message = (more) => ({ model: "claude-opus-5-6", content: [], stop_reason: "end_turn", stop_details: null, usage: { ...counts(1000, 100), inference_geo: null, iterations: null }, ...more });

/** The three that talk like OpenAI. Each sits under its own folder, so a test can see where a key went. */
const COMPATIBLE = /^\/(deepseek|glm|other)\//;
const LISTED = ["llama3.2:latest", "deepseek-flash", "deepseek-v4-pro", "glm-5.3-flash", "glm-5.3", "glm-5.4"];

/**
 * Stands in for all the APIs, each in its own dialect (three of them share one): every call reads 1000 tokens, 200 of them from the cache where a maker says so, and writes 100.
 * `trouble` gets every call and may spoil it: a status, "cut" to break off halfway, or "refuse".
 * The OpenAI-like ones can also answer "blank", "wrong" (another shape), "fenced" or "thinking", or a { status, code } of their own.
 */
export function fakeApi({ trouble = () => undefined, noList = false } = {}) {
  const asked = [];
  /** Every request to an OpenAI-like address, with the key that came with it. */
  const seen = [];
  let sentBack = false;
  const api = createHttp(async (request, response) => {
    // Asking whether a model exists is how the server tries a key.
    const [, compatible] = COMPATIBLE.exec(request.url) ?? [];
    if (compatible || request.url.startsWith("/env/")) seen.push({ method: request.method, url: request.url, key: request.headers.authorization, headers: request.headers });
    if (request.url.startsWith("/away/")) { response.writeHead(307, { location: "/other/v1/models" }); return response.end(); }
    // Z.ai does not promise a list of models.
    if (noList && request.method === "GET" && request.url.startsWith("/glm/")) { response.writeHead(404); return response.end(); }
    if (request.method === "GET") {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(JSON.stringify(compatible || request.url.startsWith("/env/") ? { object: "list", data: LISTED.map((id) => ({ id, object: "model" })) } : { id: "model", name: "models/model" }));
    }
    let body = "";
    for await (const part of request) body += part;
    const maker = compatible ?? (request.url.includes("/interactions") ? "gemini" : request.url.includes("/responses") ? "gpt" : "claude");
    const sent = JSON.parse(body);
    const { model } = sent;
    const system = sent.system ?? sent.instructions ?? sent.system_instruction ?? sent.messages[0].content;
    const task = (who, title, file, needs) => ({ who, type: "text", tier: who === "gather" ? "haiku" : "sonnet", title, goal: "It is there", doing: title, file, brief: title, needs, reads: [] });
    const step = system.includes("Split the request") ? "plan" : system.includes("You are the checker") ? "check" : system.includes("makes them one result") ? "merge" : "make";
    // Whoever gathers reads the files the customer added.
    const files = [...body.matchAll(/\\"name\\":\\"([^"\\]+\.\w+)\\",\\"about\\":\\"(?:A file|File)/g)].map(([, name]) => ({ name, q: "" }));
    const wrong = trouble({ maker, model, step, nth: asked.filter((call) => call.maker === maker && call.step === step).length });
    asked.push({ maker, model, step, sent, wrong });
    if (wrong?.status) {
      response.writeHead(wrong.status, { "content-type": "application/json" });
      return response.end(JSON.stringify({ error: { code: wrong.code, message: wrong.message ?? "Something is wrong" } }));
    }
    if (typeof wrong === "number") {
      response.writeHead(wrong, { "content-type": "application/json" });
      const text = wrong === 402 ? "Your credit balance is too low" : "Something is wrong";
      return response.end(JSON.stringify({ type: "error", error: { type: "error", code: wrong, status: "X", message: text } }));
    }
    const cuts = wrong === "cut";
    const answer = JSON.stringify(step === "plan" ? { question: null, plan: "Two parts", assumed: [], careful: false, tasks: [{ ...task("gather", "Facts", "facts.md", []), reads: files }, task("make", "Letter", "letter.md", ["facts.md"])] }
      : step === "check" ? { seen: "all of it", problem: sentBack ? null : "Wrong day" } : step === "merge" ? { title: "Done", summary: "Done", review: [] } : { title: "Part", body: "Text" });
    if (step === "check" && (!wrong || wrong === "fenced" || wrong === "thinking")) sentBack = true;
    response.writeHead(200, { "content-type": "text/event-stream" });
    const send = (type, more, name = "type") => response.write(`event: ${type}\ndata: ${JSON.stringify({ [name]: type, ...more })}\n\n`);
    const cut = () => setTimeout(() => response.destroy(), 50);
    if (compatible) {
      const chunk = (more) => response.write(`data: ${JSON.stringify({ id: "1", object: "chat.completion.chunk", model, ...more })}\n\n`);
      const say = (delta, finish_reason = null, more = {}) => chunk({ choices: [{ index: 0, delta, finish_reason }], ...more });
      const said = wrong === "blank" ? "   " : wrong === "wrong" ? JSON.stringify({ heading: "Part" }) : wrong === "fenced" ? "```json\n" + answer + "\n```" : wrong === "thinking" ? "<think>{\"secret\": 1}</think>\n" + answer : answer;
      say({ role: "assistant", reasoning_content: "SECRET THOUGHTS" });
      // An error can also arrive in the middle of the stream.
      if (wrong?.midway) { response.write(`data: ${JSON.stringify({ error: wrong.midway })}\n\n`); return response.end(); }
      say({ content: said.slice(0, 5) });
      if (cuts) return cut();
      for (let at = 5; at < said.length; at += 40) say({ content: said.slice(at, at + 40) });
      const usage = { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100, prompt_tokens_details: { cached_tokens: 200 } };
      const finish = wrong === "refuse" ? (compatible === "glm" ? "sensitive" : "content_filter") : wrong === "length" ? "length" : "stop";
      // Some put the usage on the last piece, some send it by itself afterwards.
      if (compatible === "other") { say({ content: "" }, finish); if (sent.stream_options) chunk({ choices: [], usage }); }
      else say({ content: "" }, finish, { usage });
      response.write("data: [DONE]\n\n");
    } else if (maker === "gpt") {
      send("response.output_text.delta", { delta: answer.slice(0, 5) });
      if (cuts) return cut();
      send("response.output_text.delta", { delta: answer.slice(5) });
      send("response.completed", { response: { model, status: "completed", output: [{ type: "message", content: [wrong === "refuse" ? { type: "refusal", refusal: "No" } : { type: "output_text", text: answer }] }], usage: { input_tokens: 1000, output_tokens: 100, total_tokens: 1100, input_tokens_details: { cached_tokens: 200, cache_write_tokens: 0 }, output_tokens_details: { reasoning_tokens: 40 } } } });
    } else if (maker === "gemini") {
      send("step.delta", { index: 0, delta: { type: "text", text: answer } }, "event_type");
      if (cuts) return cut();
      send("interaction.completed", { interaction: { id: "v1", status: "completed", usage: { total_input_tokens: 1000, total_cached_tokens: 200, total_output_tokens: 60, total_thought_tokens: 40 } } }, "event_type");
    } else {
      send("message_start", { message: { id: "msg_1", type: "message", role: "assistant", ...message({ model }), stop_reason: null, stop_sequence: null, usage: { ...counts(1000, 1), service_tier: "standard" } } });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      if (cuts) return cut();
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: answer } });
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: wrong === "refuse" ? "refusal" : "end_turn", stop_sequence: null }, usage: { output_tokens: 100 } });
      send("message_stop", {});
    }
    response.end();
  });
  return { api, asked, seen };
}
