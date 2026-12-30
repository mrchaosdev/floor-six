import type { ApiError, ErrorCode, Event, Terminal, TerminalIn, TerminalOut } from "./wire.ts";
import type { DemoServer, Reply } from "./demo/server.ts";

/** What went wrong with a call. The page has its own words for every code. */
export class DevError extends Error {
  code: ErrorCode;
  detail: string | null;
  constructor({ code, message, detail }: ApiError) { super(message); this.code = code; this.detail = detail; }
}
export const errorOf = (error: unknown) => (error instanceof DevError ? error : new DevError({ code: "internal", message: error instanceof Error ? error.message : String(error), detail: null }));

export type Socket = { send(said: TerminalIn): void; close(): void };
export type Hearing = { print(data: string | Uint8Array): void; closed(code: number | null): void };

/** The way to a server: over the network, or to the demo in this page. Both keep to docs/dev-api.md. */
export type Link = {
  demo: boolean;
  /** `path` comes without `/api/dev`. */
  call<T = void>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T>;
  /** Hands over an answer that comes line by line. Comes back after the last one, and throws a `DevError` when it breaks off. */
  lines<T>(path: string, hear: (one: T) => void, signal: AbortSignal): Promise<void>;
  /** Hands over every event after `after`. Comes back when the line breaks, and throws a `DevError` when the server says no. */
  events(after: number, hear: (event: Event) => void, signal: AbortSignal): Promise<void>;
  /** Connects to a terminal that is open already. */
  socket(terminal: Terminal, hearing: Hearing): Socket;
};

const offline = (error: unknown) => new DevError({ code: "offline", message: error instanceof Error ? error.message : String(error), detail: null });

/** Takes server-sent events out of a stream of text. */
export function eventsIn(hear: (event: Event) => void) {
  let text = "";
  return (piece: string) => {
    text = (text + piece).replaceAll("\r\n", "\n");
    for (let end = text.indexOf("\n\n"); end >= 0; end = text.indexOf("\n\n")) {
      const data = text.slice(0, end).split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
      text = text.slice(end + 2);
      if (data) hear(JSON.parse(data) as Event);
    }
  };
}

/** The server says something at least every 15 seconds. After this long without a word the line is dead. */
const SILENCE = 40_000;

export function httpLink(base: string, token: string): Link {
  const ask = async (method: string, path: string, body?: unknown, signal?: AbortSignal) => {
    const headers: Record<string, string> = { "x-floor-six-token": token };
    if (body !== undefined) headers["content-type"] = "application/json";
    let answer: Response;
    try { answer = await fetch(`${base}/api/dev${path}`, { method, headers, signal, body: body === undefined ? undefined : JSON.stringify(body) }); } catch (error) { throw offline(error); }
    if (answer.ok) return answer;
    const problem = await answer.json().catch(() => null) as ApiError | null;
    throw problem?.code ? new DevError(problem) : new DevError({ code: answer.status === 404 ? "notFound" : "internal", message: `HTTP ${answer.status}`, detail: null });
  };
  return {
    demo: false,
    async call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal) {
      const answer = await ask(method, path, body, signal);
      return (answer.status === 204 ? undefined : await answer.json()) as T;
    },
    async lines<T>(path: string, hear: (one: T) => void, signal: AbortSignal) {
      const answer = await ask("GET", path, undefined, signal);
      const reader = answer.body!.pipeThrough(new TextDecoderStream()).getReader();
      let text = "";
      while (true) {
        let piece;
        try { piece = await reader.read(); } catch (error) { throw offline(error); }
        if (piece.done) return;
        const lines = (text + piece.value).split("\n");
        text = lines.pop()!;
        for (const line of lines) if (line) hear(JSON.parse(line) as T);
      }
    },
    async events(after, hear, signal) {
      const quiet = new AbortController();
      const stop = () => quiet.abort();
      signal.addEventListener("abort", stop);
      let timer = setTimeout(stop, SILENCE);
      try {
        const answer = await ask("GET", `/events?after=${after}`, undefined, quiet.signal);
        const read = eventsIn(hear);
        const reader = answer.body!.pipeThrough(new TextDecoderStream()).getReader();
        while (true) {
          let piece;
          try { piece = await reader.read(); } catch { return; }
          if (piece.done) return;
          clearTimeout(timer);
          timer = setTimeout(stop, SILENCE);
          read(piece.value);
        }
      } finally { clearTimeout(timer); signal.removeEventListener("abort", stop); quiet.abort(); }
    },
    socket({ id }, { print, closed }) {
      const socket = new WebSocket(`${base.replace(/^http/, "ws")}/api/dev/terminals/${id}/socket`, ["floor-six", `token.${token}`]);
      socket.binaryType = "arraybuffer";
      const waiting: string[] = [];
      let over = false;
      const end = (code: number | null) => { if (!over) { over = true; closed(code); } };
      socket.onopen = () => { for (const text of waiting.splice(0)) socket.send(text); };
      socket.onmessage = ({ data }) => {
        if (typeof data !== "string") return print(new Uint8Array(data as ArrayBuffer));
        const said = JSON.parse(data) as TerminalOut;
        if (said.kind === "exit") end(said.code);
      };
      socket.onclose = () => end(null);
      return {
        send(said) { const text = JSON.stringify(said); if (socket.readyState === WebSocket.OPEN) socket.send(text); else if (socket.readyState === WebSocket.CONNECTING) waiting.push(text); },
        close() { over = true; socket.close(); },
      };
    },
  };
}

const PROMPT = "\x1b[33mcorner-shop\x1b[0m $ ";

/** Enough of a shell to type a line, take it back and get the last ones again. */
export function demoShell(answer: (line: string) => string, print: (text: string) => void) {
  let line = "", at = 0, seen = "";
  const past: string[] = [];
  const out = (text: string) => { seen = (seen + text).slice(-20_000); print(text); };
  const swap = (next: string) => { out(`\r\x1b[K${PROMPT}${next}`); line = next; };
  out(PROMPT);
  return {
    /** The last part of what it printed, for who connects later. */
    printed: () => seen,
    hear(text: string) {
      for (const [key] of text.replaceAll("\r\n", "\r").replaceAll("\n", "\r").matchAll(/\x1b\[[0-9;?]*[~A-Za-z]|\x1bO.|[\s\S]/gu)) {
        if (key === "\r") {
          const said = line.trim() === "clear" ? "\x1b[2J\x1b[3J\x1b[H" : answer(line).replaceAll("\n", "\r\n");
          if (line.trim() && past.at(-1) !== line) past.push(line);
          at = past.length;
          line = "";
          out(`\r\n${said}${said && !said.startsWith("\x1b[2J") ? "\r\n" : ""}${PROMPT}`);
        } else if (key === "\x7f" || key === "\b") { if (line) swap([...line].slice(0, -1).join("")); }
        else if (key === "\x03") { out(`^C\r\n${PROMPT}`); line = ""; }
        else if (key === "\x15") swap("");
        else if (key === "\f") out(`\x1b[2J\x1b[H${PROMPT}${line}`);
        else if (key === "\x1b[A" || key === "\x1bOA") { if (at > 0) swap(past[--at]); }
        else if (key === "\x1b[B" || key === "\x1bOB") { if (at < past.length) swap(past[++at] ?? ""); }
        else if (key >= " " && !key.startsWith("\x1b")) { line += key; out(key); }
      }
    },
  };
}

/** The demo: the same calls and the same events, without a network in between. */
export function demoLink(server: DemoServer): Link {
  type Slot = { shell: ReturnType<typeof demoShell>; hearing: Hearing | null };
  const slots = new Map<string, Slot>();
  return {
    demo: true,
    async call<T>(method: string, path: string, body?: unknown) {
      // What goes in and out is copied, as it would be on the way to a real server.
      const { status, body: answer } = server.handle(method, path, body === undefined ? undefined : structuredClone(body)) satisfies Reply;
      if (status >= 400) throw new DevError(answer as ApiError);
      return (answer === undefined ? undefined : structuredClone(answer)) as T;
    },
    async lines<T>(path: string, hear: (one: T) => void) { for (const one of await this.call<T[]>("GET", path)) hear(one); },
    events: (after, hear, signal) => new Promise((done) => {
      if (signal.aborted) return done();
      const stop = server.listen(after, hear);
      signal.addEventListener("abort", () => { stop(); done(); }, { once: true });
    }),
    socket({ id }, hearing) {
      let slot = slots.get(id);
      if (slot) { slot.hearing = hearing; hearing.print(slot.shell.printed()); }
      else {
        let first = "";
        const made: Slot = { hearing, shell: demoShell((line) => server.shell(line), (text) => { if (slot) made.hearing?.print(text); else first += text; }) };
        slot = made;
        slots.set(id, made);
        hearing.print(first);
      }
      const mine = slot;
      return {
        send(said) { if (said.kind === "input") mine.shell.hear(said.text); },
        close() { if (mine.hearing === hearing) mine.hearing = null; },
      };
    },
  };
}
