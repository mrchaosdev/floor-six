import { createServer as createHttp } from "node:http";

export const counts = (input_tokens, output_tokens) => ({ input_tokens, output_tokens, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null });
export const message = (more) => ({ model: "claude-opus-5-6", content: [], stop_reason: "end_turn", stop_details: null, usage: { ...counts(1000, 100), inference_geo: null, iterations: null }, ...more });

/**
 * Stands in for all three APIs, each in its own dialect: every call reads 1000 tokens, 200 of them from the cache where a maker says so, and writes 100.
 * `trouble` gets every call and may spoil it: a status, "cut" to break off halfway, or "refuse".
 */
export function fakeApi({ trouble = () => undefined } = {}) {
  const asked = [];
  let sentBack = false;
  const api = createHttp(async (request, response) => {
    // Asking whether a model exists is how the server tries a key.
    if (request.method === "GET") { response.writeHead(200, { "content-type": "application/json" }); return response.end(JSON.stringify({ id: "model", name: "models/model" })); }
    let body = "";
    for await (const part of request) body += part;
    const maker = request.url.includes("/interactions") ? "gemini" : request.url.includes("/responses") ? "gpt" : "claude";
    const sent = JSON.parse(body);
    const { model } = sent;
    const system = sent.system ?? sent.instructions ?? sent.system_instruction;
    const task = (who, title, file, needs) => ({ who, type: "text", tier: who === "gather" ? "haiku" : "sonnet", title, goal: "It is there", doing: title, file, brief: title, needs, reads: [] });
    const step = system.includes("Split the request") ? "plan" : system.includes("You are the checker") ? "check" : system.includes("makes them one result") ? "merge" : "make";
    const wrong = trouble({ maker, step, nth: asked.filter((call) => call.maker === maker && call.step === step).length });
    asked.push({ maker, model, step, sent, wrong });
    if (typeof wrong === "number") {
      response.writeHead(wrong, { "content-type": "application/json" });
      const text = wrong === 402 ? "Your credit balance is too low" : "Something is wrong";
      return response.end(JSON.stringify({ type: "error", error: { type: "error", code: wrong, status: "X", message: text } }));
    }
    const cuts = wrong === "cut";
    const answer = JSON.stringify(step === "plan" ? { question: null, plan: "Two parts", assumed: [], careful: false, tasks: [task("gather", "Facts", "facts.md", []), task("make", "Letter", "letter.md", ["facts.md"])] }
      : step === "check" ? { seen: "all of it", problem: sentBack ? null : "Wrong day" } : step === "merge" ? { title: "Done", summary: "Done", review: [] } : { title: "Part", body: "Text" });
    if (step === "check" && !wrong) sentBack = true;
    response.writeHead(200, { "content-type": "text/event-stream" });
    const send = (type, more, name = "type") => response.write(`event: ${type}\ndata: ${JSON.stringify({ [name]: type, ...more })}\n\n`);
    const cut = () => setTimeout(() => response.destroy(), 50);
    if (maker === "gpt") {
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
  return { api, asked };
}
