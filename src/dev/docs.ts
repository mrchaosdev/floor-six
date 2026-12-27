import type { Eol, Event, FileText, Saved } from "./wire.ts";
import { errorOf, type DevError, type Link } from "./client.ts";
import { movedTo } from "./tabs.ts";

export type Doc = {
  path: string;
  state: "loading" | "text" | "binary" | "tooLarge" | "failed";
  /** As it was last read from disk or saved. */
  text: string;
  stamp: string | null;
  size: number;
  eol: Eol;
  /** Goes up when the text came from disk again, so the editor takes it over. */
  turn: number;
  dirty: boolean;
  saving: boolean;
  /** Somebody else changed it while you did. `text` is null when it is gone from disk. */
  clash: { text: string | null; stamp: string | null } | null;
  error: DevError | null;
};

/** The files that are open. A file changed by someone else is never written over without asking. */
export class Docs {
  private link: Link;
  private project: string;
  private docs = new Map<string, Doc>();
  /** How to get what is in the editor now. Only asked for when it is needed. */
  private live = new Map<string, () => string>();
  private listeners = new Set<() => void>();
  /** Room for the editor to keep its own things about a file, such as what can be undone. */
  readonly kept = new Map<string, unknown>();
  /** When the person last saved a file here. */
  private saves = new Map<string, number>();

  constructor(link: Link, project: string) { this.link = link; this.project = project; }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  get = (path: string) => this.docs.get(path);
  dirty = () => [...this.docs.values()].filter((doc) => doc.dirty).map(({ path }) => path);
  savedAt = (path: string) => this.saves.get(path) ?? null;
  /** What the person saved, and when. */
  saved = () => [...this.saves].map(([path, at]) => ({ path, at }));
  /** What you have now, saved or not. */
  now = (path: string) => this.live.get(path)?.() ?? this.docs.get(path)?.text ?? "";

  private set(path: string, change: Partial<Doc>) {
    const doc = this.docs.get(path);
    if (!doc) return;
    this.docs.set(path, { ...doc, ...change });
    for (const listener of [...this.listeners]) listener();
  }
  private at = (path: string) => `/projects/${this.project}/file?path=${encodeURIComponent(path)}`;

  async open(path: string): Promise<Doc> {
    if (!this.docs.has(path)) {
      this.docs.set(path, { path, state: "loading", text: "", stamp: null, size: 0, eol: "lf", turn: 0, dirty: false, saving: false, clash: null, error: null });
      await this.read(path);
    }
    return this.docs.get(path)!;
  }
  /** Reads it again after it failed. */
  again(path: string) { this.set(path, { state: "loading", error: null }); return this.read(path); }

  private async read(path: string) {
    try {
      const file = await this.link.call<FileText>("GET", this.at(path));
      const doc = this.docs.get(path);
      if (!doc || (doc.stamp === file.stamp && !doc.clash && doc.state !== "loading")) return;
      if (doc.dirty && file.state === "text") {
        const text = file.text ?? "";
        // The same words from two sides are no quarrel.
        if (text === this.now(path)) this.set(path, { text, stamp: file.stamp, dirty: false, clash: null });
        else this.set(path, { clash: file.stamp === doc.stamp ? null : { text, stamp: file.stamp } });
        return;
      }
      this.set(path, { state: file.state, text: file.text ?? "", stamp: file.stamp, size: file.size, eol: file.eol, turn: doc.turn + 1, dirty: false, clash: null, error: null });
    } catch (error) {
      const problem = errorOf(error);
      const doc = this.docs.get(path);
      if (problem.code === "notFound" && doc?.dirty) this.set(path, { clash: { text: null, stamp: null } });
      else if (problem.code !== "offline" || doc?.state === "loading") this.set(path, { state: "failed", error: problem });
    }
  }

  /** From the editor, for every change. */
  edited(path: string, dirty: boolean, now: () => string) {
    this.live.set(path, now);
    if (this.docs.get(path)?.dirty !== dirty) this.set(path, { dirty });
  }

  /** Gives back whether it is on disk now. When somebody else changed the file it is not, and `clash` says so. */
  async save(path: string): Promise<boolean> {
    const doc = this.docs.get(path);
    if (!doc || doc.state !== "text" || doc.saving || doc.clash) return false;
    if (!doc.dirty) return true;
    const text = this.now(path);
    this.set(path, { saving: true });
    try {
      const { stamp, size } = await this.link.call<Saved>("PUT", `/projects/${this.project}/file`, { path, text, stamp: doc.stamp });
      this.saves.set(path, Date.now());
      this.set(path, { saving: false, text, stamp, size, dirty: this.now(path) !== text });
      return true;
    } catch (error) {
      this.set(path, { saving: false });
      const problem = errorOf(error);
      if (!["changed", "notFound", "exists"].includes(problem.code)) throw problem;
      await this.read(path);
      return false;
    }
  }

  /** Yours goes over what is on disk. Only after the person said so. */
  keepMine(path: string) {
    const clash = this.docs.get(path)?.clash;
    if (!clash) return Promise.resolve(false);
    this.set(path, { stamp: clash.stamp, clash: null, dirty: true });
    return this.save(path);
  }
  /** What is on disk goes over yours. */
  takeTheirs(path: string) {
    const doc = this.docs.get(path);
    if (!doc?.clash || doc.clash.text === null) return;
    this.set(path, { text: doc.clash.text, stamp: doc.clash.stamp, clash: null, dirty: false, turn: doc.turn + 1 });
  }

  close(path: string) { this.docs.delete(path); this.live.delete(path); this.kept.delete(path); }
  moved(from: string, to: string) {
    for (const [path, doc] of [...this.docs]) {
      const next = movedTo(path, from, to);
      if (!next) continue;
      for (const map of [this.live, this.kept] as Map<string, unknown>[]) if (map.has(path)) { map.set(next, map.get(path)); map.delete(path); }
      this.docs.delete(path);
      this.docs.set(next, { ...doc, path: next });
    }
    for (const listener of [...this.listeners]) listener();
  }

  hear({ body }: Event) {
    if (body.kind !== "disk" || (body.project && body.project !== this.project)) return;
    const touched = new Set(body.paths);
    // While a file is being saved the news is about that very save.
    for (const [path, doc] of this.docs) if ((body.all || touched.has(path)) && !doc.saving) void this.read(path);
  }
}
