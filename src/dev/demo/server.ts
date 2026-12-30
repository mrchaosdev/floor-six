import type { Agent, ApiError, Approve, ChangedLines, ChangeLines, Picture, Control, Crew, DayLimit, Diff, Entry, ErrorCode, Event, EventBody, FileText, GitFile, GitMark, GitStatus, HitsPart, Hunk, Job, Makers, Model, NewJob, NewNotes, Note, Project, Home, Pace, ProjectRules, PutCrew, PutLimit, PutRules, Terminal } from "../wire.ts";
import { diffOf, eolOf, withPart } from "../diff.ts";
import { RECORDED, UNKNOWN, repaired } from "./inline.ts";
import { recordedTests } from "./tests.ts";
import { cast, story, type Beat, type Lang } from "./story.ts";

type Text = Record<string, string>;
export type Reply = { status: number; body?: unknown };
type Options = { files: Text; lang?: Lang; name?: string; /** 2 is twice as fast. */ rate?: number; /** The maker says no to the key. */ badKey?: boolean; /** Where the team is kept from one visit to the next. */ kept?: { read(): string | null; write(text: string): void } };

const ERRORS: Partial<Record<ErrorCode, number>> = { badRequest: 400, outside: 403, notFound: 404, changed: 409, exists: 409, noGit: 409, gitRefused: 409, notNow: 409, notText: 415, notAllowed: 403, internal: 500 };
class Refused extends Error {
  code: ErrorCode;
  constructor(code: ErrorCode, message: string) { super(message); this.code = code; }
}
const stampOf = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16); };
/** With the prices of `src/team/cost.ts`, which a test compares. */
const MODELS: Model[] = ([["claude-haiku-5-5", 0.1, 0.5, 0.01], ["claude-sonnet-5-6", 2, 10, 0.1], ["claude-opus-5-6", 4, 20, 0.2], ["claude-fable-5-2", 8, 40, 0.2]] as const).map(([name, input, output, cached]) => ({ name, maker: "claude", price: { input, output, cached } }));
/** Pictures lie in the same place as the text of the other files, in base64. */
const isPicture = (path: string) => /\.png$/i.test(path);
const sizeOf = (path: string, text: string) => (isPicture(path) ? Math.floor((text.replace(/=+$/, "").length * 3) / 4) : new TextEncoder().encode(text).length);
const NONE = { input: 0, cached: 0, output: 0, usd: 0 };

/**
 * The server of `docs/dev-api.md` without a computer behind it: the sample project in memory and one job played from a script.
 * The page uses it for the demo, and `test/dev-fake.mjs` puts it behind real addresses.
 */
export class DemoServer {
  events: Event[] = [];
  readonly run = `demo-${Math.random().toString(36).slice(2, 8)}`;
  private listeners = new Set<(event: Event) => void>();
  private lang: Lang;
  private rate: number;
  private badKey: boolean;
  /** The last commit, what is staged, and what is on disk. */
  private head: Text;
  private index: Text;
  private disk: Text;
  private folders = new Set<string>();
  private first: Text;
  private commits = [
    { id: "9c41e7b2", subject: "Test that tax is rounded to the nearest cent", author: "An", at: Date.now() - 3 * 36e5 },
    { id: "5e0f63ad", subject: "Print the receipt", author: "An", at: Date.now() - 26 * 36e5 },
    { id: "c27d90f8", subject: "Let two coupons be used together", author: "Bình", at: Date.now() - 50 * 36e5 },
    { id: "a1b2c3d4", subject: "Open the shop", author: "An", at: Date.now() - 74 * 36e5 },
  ];
  private readonly pushed = this.commits.length;
  private branch = "main";
  private branches = ["main"];
  private project: Project;
  private job: Job | null = null;
  private jobs = new Map<string, Job>();
  private agents = new Map<string, Agent>();
  private beats: Beat[] = [];
  private work: Record<string, Record<string, string | null>> = {};
  private kept: Text = {};
  private accepted: Text | null = null;
  /** The files that were accepted with it. */
  private taken: string[] = [];
  /** The changes of jobs that are over, to look at again. */
  private past = new Map<string, Diff>();
  private whose = new Map<string, Record<string, string[]>>();
  private opened = new Set<string>();
  private stopped = new Set<string>();
  private held = new Set<string>();
  private paused = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private terminals = new Map<string, Terminal>();
  private count = 0;

  constructor({ files, lang = "en", name = "corner-shop", rate = 1, badKey = false, kept }: Options) {
    // What was kept goes through the same checks, and is forgotten when it does not pass.
    try { const text = kept?.read(); if (text) this.putCrew(JSON.parse(text) as PutCrew); } catch { /* the usual team */ }
    this.shelf = kept;
    this.lang = lang; this.rate = rate; this.badKey = badKey;
    this.first = { ...files }; this.head = { ...files }; this.index = { ...files }; this.disk = { ...files };
    this.project = { id: "p1", name, path: `/demo/${name}`, languages: ["JavaScript"], test: "npm test", guide: null, git: { branch: "main", dirty: 0 }, team: true };
  }

  /** Everything after `after`, then whatever comes. Gives back how to stop listening. */
  listen(after: number, hear: (event: Event) => void): () => void {
    hear({ seq: 0, at: Date.now(), job: null, agent: null, body: { kind: "hello", run: this.run, latest: this.events.length } });
    for (const event of this.events.slice(after)) hear(event);
    this.listeners.add(hear);
    return () => { this.listeners.delete(hear); };
  }

  /** From here on in another language. A job that is going keeps the one it started with. */
  speak(lang: Lang) { this.lang = lang; }

  close() { clearTimeout(this.timer); this.listeners.clear(); }

  /** One call of `docs/dev-api.md`. `path` comes with its query and without `/api/dev`. */
  private limit: number | null = null;
  private pace: Pace = { agents: 3, jobs: 3 };
  private rules: PutRules = { test: null, run: [], ask: [], never: [], show: [] };
  private shelf: Options["kept"];
  private crew: PutCrew = { mates: ["hai", "teo", "tun", "ti", "bom"].map((id) => { const { name, role, model } = cast[id]; return { id, name, role, model, skills: [] }; }), skills: [] };
  private team(): Crew { return { ...this.crew, models: MODELS }; }

  private putCrew({ mates, skills }: PutCrew): Crew {
    const no = (why: string) => new Refused("badRequest", why);
    const of = (role: string) => mates.filter((mate) => mate.role === role).length;
    if (of("lead") !== 1 || of("checker") !== 1 || of("coder") < 1 || of("coder") > 6 || of("scout")) throw no("This team cannot work.");
    if (new Set(mates.map(({ id }) => id)).size < mates.length || new Set(mates.map(({ name }) => name.trim().toLowerCase())).size < mates.length || mates.some(({ id, name }) => !/^[a-z0-9-]{1,40}$/.test(id) || !name.trim() || [...name.trim()].length > 12)) throw no("Everybody needs an id and a name of their own.");
    if (skills.some(({ id, name, text }) => !/^[a-z0-9-]{1,40}$/.test(id) || !name.trim() || !text.trim())) throw no("A skill needs a name and some words.");
    const { models } = this.team(), known = new Set(skills.map(({ id }) => id));
    if (mates.some((mate) => !models.some(({ name }) => name === mate.model) || mate.skills.some((id) => !known.has(id)))) throw no("There is no such model or skill.");
    this.crew = { mates: mates.map((mate) => ({ ...mate, name: mate.name.trim() })), skills: skills.filter(({ from }) => from === "own") };
    this.shelf?.write(JSON.stringify(this.crew));
    return this.team();
  }

  handle(method: string, path: string, body?: unknown): Reply {
    try {
      const url = new URL(path, "http://demo");
      const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      const answer = this.answer(method, parts, url.searchParams, body);
      return answer === undefined ? { status: 204 } : { status: 200, body: answer };
    } catch (error) {
      const code = error instanceof Refused ? error.code : "badRequest";
      const problem: ApiError = { code, message: error instanceof Error ? error.message : String(error), detail: null };
      return { status: ERRORS[code] ?? 400, body: problem };
    }
  }

  private answer(method: string, [what, id, sub, more]: string[], query: URLSearchParams, body: unknown): unknown {
    const at = `${method} ${what}${sub ? `/${sub}` : ""}`;
    if (at === "GET health") return { version: "demo", os: "demo", git: true, node: true, sandbox: { available: false, network: false, how: "Nothing runs in the demo." } };
    if (at === "POST projects") { this.say({ kind: "project", project: this.now() }); return this.now(); }
    if (at === "GET projects") return [this.now()];
    if (what === "projects") {
      if (id !== "p1") throw new Refused("notFound", "There is no such project.");
      return this.inProject(method, sub, more, query, body);
    }
    if (what === "terminals") return this.terminal(method, id, body as { project: string; shell: string | null });
    if (at === "GET limit") return { usd: this.limit, spend: { input: 0, cached: 0, output: 0, usd: 0 } } satisfies DayLimit;
    if (at === "PUT limit") {
      const { usd } = body as PutLimit;
      if (usd !== null && !(usd > 0)) throw new Refused("badRequest", "The limit has to be more than nothing.");
      this.limit = usd;
      return undefined;
    }
    if (at === "GET pace") return this.pace;
    if (at === "PUT pace") {
      const { agents, jobs } = body as Pace;
      if ([agents, jobs].some((one) => !Number.isInteger(one) || one < 1 || one > 6)) throw new Refused("badRequest", "Between 1 and 6 can work at the same time.");
      this.pace = { agents, jobs };
      return undefined;
    }
    if (at === "GET home") return { path: "/demo" } satisfies Home;
    if (at === "GET crew") return this.team();
    if (at === "PUT crew") return this.putCrew(body as PutCrew);
    if (at === "POST practice") return this.now();
    if (what === "makers") { if (method === "GET") return { safe: null, script: true, claude: "none", own: null } satisfies Makers; throw new Refused("notAllowed", "The demo asks no real model."); }
    if (at === "POST jobs") return this.start(body as NewJob);
    if (at === "GET jobs") return [...this.jobs.values()].reverse();
    if (at === "POST asks") {
      const { answer } = body as { answer: "once" | "job" | "no" };
      const asked = this.events.some((event) => event.job === this.job?.id && event.body.kind === "ask" && event.body.ask.id === id);
      if (this.opened.has(id) || !asked || this.stopped.has(this.parts.get("teo") ?? "teo")) throw new Refused("notNow", "This was answered already.");
      this.opened.add(id);
      this.say({ kind: "answered", ask: id, answer }, this.parts.get("teo") ?? "teo");
      this.next();
      return undefined;
    }
    if (what === "jobs") {
      const job = this.job, over = this.past.get(id);
      if (over && sub === "diff") { const files = this.whose.get(id)?.[query.get("agent") ?? ""]; return query.get("agent") ? { files: over.files.filter(({ path }) => files?.includes(path)) } satisfies Diff : over; }
      if (!job || job.id !== id) throw new Refused("notFound", "There is no such job.");
      return this.inJob(job, sub, more, query, body);
    }
    throw new Refused("notFound", "There is nothing at this address.");
  }

  // ---- the project ----

  private now(): Project { return { ...this.project, git: { branch: this.branch, dirty: this.status().files.length } }; }

  private safe(path: string): string {
    const parts = path.split("/").filter((part) => part && part !== ".");
    if (parts.includes("..") || /^([a-z]:|\/|\\)/i.test(path)) throw new Refused("outside", "The path leads out of the project.");
    return parts.join("/");
  }

  private touched(...paths: string[]) { this.known = null; this.say({ kind: "disk", project: "p1", paths, all: false }); this.say({ kind: "project", project: this.now() }); }

  private inProject(method: string, sub: string, more: string | undefined, query: URLSearchParams, body: unknown): unknown {
    const at = `${method} ${sub}${more ? `/${more}` : ""}`;
    const given = (body ?? {}) as Record<string, string>;
    if (at === "GET rules") return { ...this.rules, found: "npm test" } satisfies ProjectRules;
    if (at === "PUT rules") {
      const { test, run, ask, never, show } = body as PutRules;
      const tidy = (all: string[]) => [...new Set(all.map((one) => one.trim()).filter(Boolean))];
      this.rules = { test: test?.trim() || null, run: tidy(run), ask: tidy(ask), never: tidy(never), show: tidy(show).map((path) => this.safe(path)) };
      this.project = { ...this.project, test: this.rules.test ?? "npm test" };
      this.say({ kind: "project", project: this.now() });
      return undefined;
    }
    if (at === "GET tree") {
      const path = this.safe(query.get("path") ?? "");
      const inside = path ? `${path}/` : "";
      const marks = new Map(this.status().files.map((file) => [file.path, file.unstaged ?? file.staged]));
      const seen = new Map<string, Entry>();
      for (const folder of this.folders) if (folder.startsWith(inside) && folder !== path) { const name = folder.slice(inside.length).split("/")[0]; seen.set(name, { name, path: inside + name, kind: "folder", size: 0, git: null }); }
      for (const [file, text] of Object.entries(this.disk)) {
        if (!file.startsWith(inside)) continue;
        const [name, ...deeper] = file.slice(inside.length).split("/");
        const git = marks.get(file) ?? null;
        if (deeper.length) seen.set(name, { name, path: inside + name, kind: "folder", size: 0, git: git ? "changed" : seen.get(name)?.git ?? null });
        else seen.set(name, { name, path: file, kind: "file", size: sizeOf(file, text), git });
      }
      if (path && !seen.size && !this.folders.has(path)) throw new Refused("notFound", "There is no such folder.");
      const entries = [...seen.values()].sort((a, b) => Number(b.kind === "folder") - Number(a.kind === "folder") || (a.name < b.name ? -1 : 1));
      return { path, entries, cut: false };
    }
    if (at === "GET find") {
      const wanted = (query.get("q") ?? "").toLowerCase();
      const paths = Object.keys(this.disk).filter((path) => { let n = 0; for (const letter of path.toLowerCase()) if (letter === wanted[n]) n++; return n >= wanted.length; });
      return { paths: paths.sort((a, b) => Number(b.toLowerCase().includes(wanted)) - Number(a.toLowerCase().includes(wanted)) || a.length - b.length).slice(0, 100), folders: [...new Set(Object.keys(this.disk).flatMap((path) => path.split("/").slice(0, -1).map((_, n, all) => all.slice(0, n + 1).join("/"))))].filter((path) => path.toLowerCase().includes(wanted)), cut: paths.length > 100 };
    }
    if (at === "GET file") return this.read(this.safe(query.get("path") ?? ""));
    if (at === "PUT file") {
      const path = this.safe(given.path), there = this.disk[path];
      if (given.stamp === null && there !== undefined) throw new Refused("exists", "There is such a file already.");
      if (given.stamp !== null && there === undefined) throw new Refused("notFound", "The file is gone.");
      if (given.stamp !== null && stampOf(there) !== given.stamp) throw new Refused("changed", "The file changed after it was read.");
      this.disk[path] = there !== undefined && eolOf(there) === "crlf" ? given.text.replace(/\n/g, "\r\n") : given.text;
      this.touched(path);
      return { path, stamp: stampOf(this.disk[path]), size: new TextEncoder().encode(this.disk[path]).length };
    }
    if (at === "POST entries" && !more) {
      const path = this.safe(given.path);
      if (!path) throw new Refused("badRequest", "A name is needed.");
      if (path in this.disk || this.folders.has(path)) throw new Refused("exists", "That name is taken.");
      if (given.kind === "folder") this.folders.add(path); else this.disk[path] = "";
      this.touched(path);
      return undefined;
    }
    if (at === "POST entries/move") {
      const from = this.safe(given.from), to = this.safe(given.to);
      if (to in this.disk || this.folders.has(to)) throw new Refused("exists", "That name is taken.");
      const moved = Object.keys(this.disk).filter((path) => path === from || path.startsWith(`${from}/`));
      if (!moved.length && !this.folders.has(from)) throw new Refused("notFound", "There is no such file.");
      for (const path of moved) { this.disk[to + path.slice(from.length)] = this.disk[path]; delete this.disk[path]; }
      if (this.folders.delete(from)) this.folders.add(to);
      this.touched(from, to);
      return undefined;
    }
    if (at === "POST entries/trash") {
      const path = this.safe(given.path);
      const gone = Object.keys(this.disk).filter((file) => file === path || file.startsWith(`${path}/`));
      if (!gone.length && !this.folders.has(path)) throw new Refused("notFound", "There is no such file.");
      for (const file of gone) delete this.disk[file];
      this.folders.delete(path);
      this.touched(path);
      return undefined;
    }
    if (at === "GET picture") {
      const path = this.safe(query.get("path") ?? ""), data = this.disk[path];
      if (data === undefined) throw new Refused("notFound", "There is no such file.");
      if (!isPicture(path) || !data) throw new Refused("notText", "This is no picture.");
      return { kind: "image/png", data } satisfies Picture;
    }
    if (at === "POST change") {
      const { path, text, from, to, wish } = body as ChangeLines;
      const lines = text.split("\n");
      if (this.disk[this.safe(path)] === undefined) throw new Refused("notFound", "There is no such file.");
      if (!wish.trim() || !(from >= 1 && from <= to && to <= lines.length)) throw new Refused("badRequest", "These lines are not in the file.");
      const next = repaired(lines.slice(from - 1, to).join("\n"));
      return { text: next, said: next === null ? UNKNOWN[this.lang] : "", model: RECORDED[this.lang], spend: { ...NONE } } satisfies ChangedLines;
    }
    if (at === "GET search/live") { const { hits, cut } = this.search(query); return [{ hits, done: true, cut }] satisfies HitsPart[]; }
    if (at === "GET search") return this.search(query);
    if (method === "POST" && sub === "git") return this.git(more ?? "", (body ?? {}) as Record<string, never>);
    throw new Refused("notFound", "There is nothing at this address.");
  }

  private read(path: string): FileText {
    const raw = this.disk[path];
    if (raw === undefined) throw new Refused("notFound", "There is no such file.");
    if (isPicture(path)) return { path, state: "binary", text: null, stamp: stampOf(raw), size: sizeOf(path, raw), eol: "lf", encoding: "utf8" };
    return { path, state: "text", text: raw.replace(/\r\n/g, "\n"), stamp: stampOf(raw), size: new TextEncoder().encode(raw).length, eol: eolOf(raw), encoding: "utf8" };
  }

  private search(query: URLSearchParams) {
    const on = (name: string) => query.get(name) === "1";
    const wanted = query.get("q") ?? "";
    if (!wanted) return { hits: [], files: 0, cut: false };
    let source = on("regex") ? wanted : wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (on("word")) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
    const pattern = new RegExp(source, on("case") ? "gu" : "giu");
    const hits = Object.entries(this.disk).filter(([path]) => !isPicture(path)).flatMap(([path, text]) => text.split(/\r?\n/).flatMap((line, n) => [...line.matchAll(pattern)].filter((hit) => hit[0]).map((hit) => ({ path, line: n + 1, column: hit.index + 1, length: hit[0].length, text: line.slice(0, 400) }))));
    return { hits: hits.slice(0, 2000), files: new Set(hits.map(({ path }) => path)).size, cut: hits.length > 2000 };
  }

  // ---- git ----

  /** Kept until something changes: with 50,000 files it takes a while. */
  private known: GitStatus | null = null;
  private status(): GitStatus { return (this.known ??= this.compare()); }
  private compare(): GitStatus {
    const compare = (a: Text, b: Text, path: string): GitMark | null => (a[path] === b[path] ? null : a[path] === undefined ? "added" : b[path] === undefined ? "deleted" : "changed");
    const files = [...new Set([...Object.keys(this.head), ...Object.keys(this.index), ...Object.keys(this.disk)])].sort().flatMap((path): GitFile[] => {
      const staged = compare(this.head, this.index, path);
      const mark = compare(this.index, this.disk, path);
      const unstaged = mark === "added" ? "untracked" : mark;
      return staged || unstaged ? [{ path, from: null, staged, unstaged }] : [];
    });
    return { branch: this.branch, branches: [...this.branches], ahead: this.commits.length - this.pushed, behind: 0, files };
  }

  private git(what: string, given: { paths?: string[]; message?: string; branch?: string; create?: boolean; path?: string | null; staged?: boolean; limit?: number; hunk?: Hunk }): unknown {
    const put = (from: Text, to: Text) => { for (const path of given.paths ?? []) if (from[path] === undefined) delete to[path]; else to[path] = from[path]; };
    if (what === "stage") put(this.disk, this.index);
    else if (what === "unstage") put(this.head, this.index);
    else if (what === "part") {
      const path = given.path ?? "", from = given.staged ? this.head : this.index, to = given.staged ? this.index : this.disk;
      const file = diffOf(path, from[path] ?? null, to[path] ?? null);
      if (file && file.mark !== "changed") throw new Refused("badRequest", "This file can only go as a whole, not in pieces.");
      const same = JSON.stringify(given.hunk), text = file?.hunks.some((hunk) => JSON.stringify(hunk) === same) ? withPart(this.index[path], given.hunk!, Boolean(given.staged)) : null;
      if (text === null) throw new Refused("changed", "The file changed since this piece was shown.");
      this.index[path] = text;
    } else if (what === "commit") {
      if (!given.message?.trim()) throw new Refused("badRequest", "A commit needs a message.");
      if (!this.status().files.some(({ staged }) => staged)) throw new Refused("gitRefused", "Nothing is staged.");
      this.head = { ...this.index };
      this.commits.unshift({ id: stampOf(given.message + this.commits.length).padStart(8, "0"), subject: given.message.split("\n")[0], author: "You", at: Date.now() });
    } else if (what === "switch") {
      const branch = given.branch ?? "";
      if (given.create === this.branches.includes(branch)) throw new Refused("gitRefused", given.create ? "That branch exists already." : "There is no such branch.");
      if (given.create) this.branches.push(branch);
      this.branch = branch;
    } else if (what === "log") return { commits: this.commits.slice(0, given.limit ?? 50), cut: false };
    else if (what === "diff") {
      const path = given.path ?? "";
      const [a, b] = given.staged ? [this.head, this.index] : [this.index, this.disk];
      const file = diffOf(path, a[path] ?? null, b[path] ?? null);
      return { files: file ? [file] : [] } satisfies Diff;
    } else if (what !== "status") throw new Refused("notFound", "There is nothing at this address.");
    if (what !== "status") { this.known = null; this.say({ kind: "project", project: this.now() }); }
    return this.status();
  }

  // ---- terminals: they open and close here, and whoever carries the bytes plays the shell ----

  private terminal(method: string, id: string | undefined, body: { project: string; shell: string | null }): unknown {
    if (method === "GET") return [...this.terminals.values()];
    if (method === "POST") {
      const one: Terminal = { id: `t${++this.count}`, project: body.project, shell: body.shell ?? "demo" };
      this.terminals.set(one.id, one);
      return one;
    }
    if (!id || !this.terminals.delete(id)) throw new Refused("notFound", "There is no such terminal.");
    this.say({ kind: "terminalClosed", id });
    return undefined;
  }

  /** What the demo shell prints for one line. Nothing is run: it only reads the files in memory. */
  shell(line: string): string {
    const [command, ...rest] = line.trim().split(/\s+/);
    const vi = this.lang === "vi";
    if (!command) return "";
    if (command === "ls" || command === "dir") return this.handle("GET", `/projects/p1/tree?path=${encodeURIComponent(rest[0] ?? "")}`).status === 200
      ? (this.inProject("GET", "tree", undefined, new URLSearchParams({ path: rest[0] ?? "" }), null) as { entries: Entry[] }).entries.map(({ name, kind }) => (kind === "folder" ? `\x1b[34m${name}/\x1b[0m` : name)).join("  ") : `ls: ${rest[0]}?`;
    if (command === "cat" || command === "type") return isPicture(rest[0] ?? "") ? "PNG" : this.disk[rest[0]]?.replace(/\n$/, "") ?? `cat: ${rest[0] ?? ""}?`;
    if (line.trim() === "git status") return [`On branch ${this.branch}`, ...this.status().files.map(({ path, staged, unstaged }) => `  ${unstaged ? "\x1b[31m" : "\x1b[32m"}${unstaged ?? staged}: ${path}\x1b[0m`)].join("\n");
    if (command === "help") return "npm test, ls, cat, git status, help";
    if (/^(npm (run )?test|npm t|node --test)$/.test(line.trim().replace(/\s+/g, " "))) return recordedTests(this.disk, this.first, this.project.name) ?? (vi ? "Bản diễn thử chỉ phát lại kết quả đã ghi, và chưa ai chạy test cho cách sửa này. Cài về máy thì chạy được thật." : "The demo plays recorded results, and nobody has run the tests on this version of the files. With the app on your computer they really run.");
    return vi ? `Đây là bản diễn thử, lệnh "${command}" không chạy được. Thử: npm test, ls, cat README.md, git status` : `This is a demo, so "${command}" does not run. Try: npm test, ls, cat README.md, git status`;
  }

  // ---- the job ----

  private say(body: EventBody, agent: string | null = null) {
    const inJob = this.job && !["project", "disk", "terminalClosed"].includes(body.kind);
    const event: Event = { seq: this.events.length + 1, at: Date.now(), job: inJob ? this.job!.id : null, agent, body };
    this.events.push(event);
    for (const hear of [...this.listeners]) hear(event);
  }

  private set(state: Job["state"]) {
    if (!this.job) return;
    const spent = [...this.agents.values()].map(({ spend }) => spend);
    const sum = (pick: "input" | "cached" | "output" | "usd") => spent.reduce((all, one) => all + (one[pick] ?? 0), 0);
    this.job = { ...this.job, state, spend: { input: sum("input"), cached: sum("cached"), output: sum("output"), usd: Number(sum("usd").toFixed(3)) } };
    this.jobs.set(this.job.id, this.job);
    this.say({ kind: "job", job: this.job });
  }

  private start(given: NewJob): Job {
    // A result that nobody wanted.
    if (this.job?.state === "ready") this.set("stopped");
    if (this.job && !["accepted", "stopped", "failed"].includes(this.job.state)) throw new Refused("notNow", "Another job is still going.");
    if (this.job) {
      this.past.set(this.job.id, this.changes(null));
      this.whose.set(this.job.id, Object.fromEntries(Object.entries(this.work).map(([id, files]) => [id, Object.keys(files)])));
      this.rewind();
    }
    this.job = { id: `j${++this.count}`, project: "p1", text: given.text, state: "planning", trust: given.trust, budget: given.budget, spend: { ...NONE }, created: Date.now() };
    this.agents.clear(); this.stopped.clear(); this.held.clear(); this.opened.clear();
    this.work = {}; this.kept = { ...this.disk }; this.accepted = null; this.paused = false;
    this.beats = this.played();
    this.set("planning");
    if (this.badKey) {
      this.beats = [];
      this.say({ kind: "trouble", code: "badKey", message: "The maker did not accept the key.", retryIn: null });
      this.set("failed");
    } else this.next();
    return this.job;
  }

  /** Who plays whom. Somebody who was sent home does not come back for the recording as long as somebody new can take their place. */
  private parts = new Map<string, string>();
  private played(): Beat[] {
    const coders = this.crew.mates.flatMap(({ id, role }) => (role === "coder" ? [id] : [])), free = coders.filter((id) => !(id in cast));
    this.parts = new Map(Object.keys(cast).filter((id) => cast[id].role === "coder" && !coders.includes(id)).flatMap((id) => { const other = free.shift(); return other ? [[id, other] as const] : []; }));
    const swap = (it: unknown): unknown => {
      if (typeof it === "string") return this.parts.get(it) ?? it.replace(/^(floors\/j\d+-)(\w+)$/, (_, floor: string, id: string) => floor + (this.parts.get(id) ?? id));
      if (Array.isArray(it)) return it.map(swap);
      return it && typeof it === "object" ? Object.fromEntries(Object.entries(it).map(([name, value]) => [name, swap(value)])) : it;
    };
    return this.parts.size ? swap(story(this.lang)) as Beat[] : story(this.lang);
  }

  /** The one job repairs a mistake, so to play it again the mistake has to be there again. What you changed yourself stays. */
  private rewind() {
    const before = this.accepted, made = this.made(null);
    if (!before) return;
    for (const text of [this.head, this.index, this.disk]) for (const [path, now] of Object.entries(made)) if (text[path] === (now ?? undefined)) { if (before[path] === undefined) delete text[path]; else text[path] = before[path]; }
    this.touched(...Object.keys(made));
  }

  private next() {
    clearTimeout(this.timer);
    if (this.paused) return;
    let beat = this.beats[0];
    // Nothing more comes from somebody who was sent home.
    while (beat?.agent && this.stopped.has(beat.agent)) { this.beats.shift(); beat = this.beats[0]; }
    if (!beat) { this.finish(); return; }
    if (beat.gate) {
      const skipped = beat.gate !== "approve" && this.stopped.has(this.parts.get("teo") ?? "teo");
      if (!skipped && !this.opened.has(beat.gate)) { if (beat.gate === "approve") this.set("approval"); return; }
      this.beats.shift();
      this.next();
      return;
    }
    if (beat.agent && this.held.has(beat.agent)) {
      // Everybody else goes on until they need the one who rests.
      const other = this.beats.findIndex(({ agent, gate }) => gate || !agent || agent === "bom" || !this.held.has(agent));
      const found = this.beats[other];
      if (!found || found.gate || !found.agent || found.agent === "bom") return;
      this.beats.splice(other, 1);
      this.beats.unshift(found);
      beat = found;
    }
    this.timer = setTimeout(() => {
      this.beats.shift();
      if (beat.files && beat.agent) this.work[beat.agent] = { ...this.work[beat.agent], ...beat.files };
      // The names are yours, the rest is as it was recorded.
      if (beat.body?.kind === "agent") { const { agent } = beat.body; beat.body = { kind: "agent", agent: { ...agent, name: this.crew.mates.find(({ id }) => id === agent.id)?.name ?? agent.name } }; }
      if (beat.body?.kind === "agent") this.agents.set(beat.body.agent.id, beat.body.agent);
      if (beat.body?.kind === "merge" && this.job?.state === "working") this.set("merging");
      if (beat.body) this.say(beat.body, beat.agent ?? null);
      this.next();
    }, (beat.wait ?? 0) / this.rate);
  }

  private finish() { if (this.job && ["working", "merging"].includes(this.job.state)) this.set("ready"); }

  /** The files of one agent, or of everyone together, on top of what was there. */
  private made(agent: string | null): Record<string, string | null> {
    return Object.assign({}, ...Object.entries(this.work).filter(([id]) => (agent ? id === agent : !this.stopped.has(id))).map(([, files]) => files));
  }

  private changes(agent: string | null): Diff { return { files: Object.entries(this.made(agent)).flatMap(([path, text]) => diffOf(path, this.kept[path] ?? null, text) ?? []) }; }

  private inJob(job: Job, sub: string, more: string | undefined, query: URLSearchParams, body: unknown): unknown {
    if (sub === "approve") {
      if (job.state !== "approval") throw new Refused("notNow", "There is nothing to approve now.");
      const { plan } = body as Approve;
      const shown = this.events.findLast((event) => event.job === job.id && event.body.kind === "plan")?.body;
      if (shown?.kind === "plan" && shown.plan.version !== plan.version) throw new Refused("changed", "There is a newer plan.");
      if (JSON.stringify(shown?.kind === "plan" && shown.plan) !== JSON.stringify(plan)) this.say({ kind: "plan", plan: { ...plan, version: plan.version + 1 } });
      this.opened.add("approve");
      this.set("working");
      this.next();
      return undefined;
    }
    if (sub === "control") return this.control(job, body as Control);
    if (sub === "notes") {
      const all = (body as NewNotes).notes.map((note): Note => ({ id: `n${++this.count}`, note, reply: null }));
      for (const note of all) {
        this.say({ kind: "note", note }, note.note.agent);
        const text = this.lang === "vi" ? "Đây là bản diễn ghi sẵn nên tôi chưa sửa gì. Agent thật sẽ sửa rồi trả lời ở đây." : "This is a recorded demo, so nothing was changed. A real agent changes it and answers here.";
        setTimeout(() => this.say({ kind: "note", note: { ...note, reply: { changed: false, text, version: note.note.version } } }, note.note.agent), 1500 / this.rate);
      }
      return all;
    }
    if (sub === "diff") {
      return this.changes(query.get("agent"));
    }
    if (sub === "accept") {
      if (job.state !== "ready") throw new Refused("notNow", "It is not ready yet.");
      const made = this.made(null), wanted = (body as { files: string[] | null }).files ?? Object.keys(made);
      if (wanted.some((path) => this.disk[path] !== this.kept[path])) throw new Refused("changed", "The project changed in the meantime.");
      this.accepted = { ...this.disk }; this.taken = wanted;
      for (const path of wanted) { const text = made[path]; if (text === null) delete this.disk[path]; else if (text !== undefined) this.disk[path] = text; }
      this.touched(...wanted);
      this.set("accepted");
      return undefined;
    }
    if (sub === "undo") {
      if (!this.accepted || job.state !== "accepted") throw new Refused("notNow", "There is nothing to take back.");
      const before = this.accepted, made = Object.entries(this.made(null)).filter(([path]) => this.taken.includes(path));
      if (made.some(([path, text]) => this.disk[path] !== (text ?? undefined))) throw new Refused("changed", "The project changed in the meantime.");
      // Only what came in goes out. Whatever else was done since then stays.
      for (const [path] of made) { if (before[path] === undefined) delete this.disk[path]; else this.disk[path] = before[path]; }
      this.accepted = null;
      this.touched(...made.map(([path]) => path));
      this.set("ready");
      return undefined;
    }
    if (sub === "checkpoints" && more) throw new Refused("notNow", "The demo cannot go back to a checkpoint.");
    throw new Refused("notFound", "There is nothing at this address.");
  }

  private control(job: Job, { action, agent }: Control): undefined {
    if (["ready", "accepted", "stopped", "failed"].includes(job.state)) throw new Refused("notNow", "This job is not running.");
    const change = (id: string, state: Agent["state"]) => { const one = this.agents.get(id); if (one) { this.agents.set(id, { ...one, state }); this.say({ kind: "agent", agent: { ...one, state } }, id); } };
    if (agent) {
      if (!(agent in cast) && !this.agents.has(agent)) throw new Refused("notFound", "There is no such agent.");
      if (action === "stop") { this.stopped.add(agent); this.held.delete(agent); change(agent, "stopped"); }
      if (action === "pause") { this.held.add(agent); change(agent, "paused"); }
      if (action === "resume") { this.held.delete(agent); change(agent, "working"); }
      this.next();
    } else if (action === "stop") {
      clearTimeout(this.timer); this.beats = [];
      for (const [id, { state }] of this.agents) if (state !== "done") change(id, "stopped");
      this.set("stopped");
    } else if (action === "pause") { this.paused = true; clearTimeout(this.timer); this.set("paused"); }
    else { this.paused = false; this.set(this.opened.has("approve") ? "working" : "planning"); this.next(); }
    return undefined;
  }
}
