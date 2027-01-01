// A small program that speaks the Model Context Protocol, for the tests.
import { createInterface } from "node:readline";

const how = process.argv[2];
if (how === "broken") { console.error("no shelf today"); process.exit(3); }
const say = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
const shape = { type: "object", properties: {} };
const text = (text, more) => ({ content: [{ type: "text", text }], ...more });
const tools = {
  add: ({ a, b }) => text(String(a + b)),
  "see.env": () => text(Object.entries(process.env).map(([name, value]) => `${name}=${value}`).join("\n")),
  bad: () => text("It did not work.", { isError: true }),
};
let ready = false;
for await (const line of createInterface({ input: process.stdin })) {
  if (how === "silent") continue;
  const { id, method, params } = JSON.parse(line);
  if (method === "notifications/initialized") ready = true;
  if (id === undefined || !method) continue;
  if (method === "initialize") { console.log("Some say hello like this."); say({ id: "q1", method: "ping" }); say({ id, result: { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "shelf", version: "1" } } }); }
  else if (!ready) say({ id, error: { code: -32600, message: "Too early." } });
  else if (method === "tools/list") say({ id, result: params.cursor ? { tools: [{ name: "bad", description: "Fails.", inputSchema: shape }, { name: "odd" }] } : { tools: [{ name: "add", description: "Adds two numbers.", inputSchema: { type: "object", properties: { a: { type: "number" }, b: { type: "number" } } } }, { name: "see.env", inputSchema: shape }], nextCursor: "2" } });
  else if (method === "tools/call") say({ id, result: tools[params.name](params.arguments) });
  else say({ id, error: { code: -32601, message: "No." } });
}
