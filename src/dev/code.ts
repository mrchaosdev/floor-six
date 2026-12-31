import type { Link } from "./client";
import type { ApiError, CodeHelp, CodeLanguage, CodePlace, CodePlaces, CodeProblem, CodeProblems, CodeWish } from "./wire";

export type Spot = { path: string; text: string; line: number; column: number };
type State = {
  /** Nothing before it was asked for, and in the demo. */
  help: CodeHelp | null;
  /** What is wrong in the files that are open, as they are on the screen. */
  found: Record<string, CodeProblem[]>;
  /** The last list of places, for the panel below. */
  list: { name: string } & CodePlaces | null;
  /** Somebody waits for an answer. The first one can take a while. */
  busy: boolean;
  /** Why the language server went away by itself. */
  broken: string | null;
};

/** After the last letter. */
const SOON = 500;
/** While it still reads the project. */
const LATER = 3000, TURNS = 40;

/** The word around a place in a line. */
export function wordAt(line: string, column: number) {
  const at = column - 1;
  for (const { index, 0: word } of line.matchAll(/[\p{L}\p{N}_$]+/gu)) if (index <= at && at <= index + word.length) return word;
  return "";
}

/** What the language servers of one project know. The server only starts one after the person said yes. */
export class CodeDesk {
  #link: Link;
  #at: string;
  #state: State = { help: null, found: {}, list: null, busy: false, broken: null };
  #ears = new Set<() => void>();
  #turns = new Map<string, number>();
  #timers = new Map<string, ReturnType<typeof setTimeout>>();
  #loading: Promise<void> | null = null;
  /** Where the cursor is, in the editor that was used last. */
  spot: (() => Spot) | null = null;

  constructor(link: Link, project: string) { this.#link = link; this.#at = `/projects/${project}/code`; }
  subscribe = (ear: () => void) => { this.#ears.add(ear); return () => { this.#ears.delete(ear); }; };
  get = () => this.#state;
  #set(change: Partial<State>) { this.#state = { ...this.#state, ...change }; for (const ear of [...this.#ears]) ear(); }

  /** Which languages there are, and whether the person said yes. */
  load(again = false): Promise<void> {
    if (this.#link.demo) return Promise.resolve();
    if (again || !this.#loading) this.#loading = this.#link.call<CodeHelp>("GET", this.#at).then((help) => this.#set({ help }), () => { this.#loading = null; });
    return this.#loading;
  }

  async allow(on: boolean) {
    await this.#link.call("PUT", this.#at, { on });
    if (this.#state.help) this.#set({ help: { ...this.#state.help, on }, broken: null, ...(on ? {} : { found: {}, list: null }) });
  }

  languageOf(path: string): CodeLanguage | null {
    const end = /\.([^./\\]+)$/.exec(path)?.[1].toLowerCase();
    return this.#state.help?.languages.find(({ files }) => end && files.includes(end)) ?? null;
  }
  /** Whether it can be asked about this file right now. */
  speaks = (path: string) => Boolean(this.#state.help?.on && !this.#state.broken && this.languageOf(path)?.program);

  async where({ path, text, line, column }: Spot, wish: CodeWish): Promise<CodePlaces> {
    this.#set({ busy: true });
    try { return await this.#link.call<CodePlaces>("POST", `${this.#at}/places`, { path, text, line, column, wish }); }
    finally { this.#set({ busy: false }); }
  }
  show(name: string, places: CodePlace[], outside: number) { this.#set({ list: { name, places, outside } }); }
  hide() { this.#set({ list: null }); }

  /** Looks what is wrong in a file, once the person stops typing. `text` is asked for as late as that. */
  check(path: string, text: () => string, wait = SOON, left = TURNS) {
    if (!this.speaks(path)) return;
    clearTimeout(this.#timers.get(path));
    const turn = (this.#turns.get(path) ?? 0) + 1;
    this.#turns.set(path, turn);
    this.#timers.set(path, setTimeout(() => {
      this.#link.call<CodeProblems>("POST", `${this.#at}/check`, { path, text: text() }).then(({ ready, problems }) => {
        if (this.#turns.get(path) !== turn) return;
        if (ready) this.#set({ found: { ...this.#state.found, [path]: problems } });
        else if (left > 0) this.check(path, text, LATER, left - 1);
      }, (error: ApiError) => {
        // Otherwise it would start again with every letter, only to go away again.
        if (error.code === "notFound" && this.#turns.get(path) === turn) this.#set({ broken: error.detail ?? error.message, found: {} });
      });
    }, wait));
  }
  /** The file is closed. */
  forget(path: string) {
    clearTimeout(this.#timers.get(path));
    this.#turns.set(path, (this.#turns.get(path) ?? 0) + 1);
    if (this.#state.found[path]) { const { [path]: _, ...found } = this.#state.found; this.#set({ found }); }
  }
}
