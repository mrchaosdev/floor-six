import type { Entry, Event, Tree } from "./wire.ts";
import type { Link } from "./client.ts";

export type Row = { entry: Entry; depth: number; open: boolean; /** Its place among its brothers, and how many there are. */ at: number; of: number };
export type TreeState = { rows: Row[]; cut: Set<string>; failed: unknown; ready: boolean };

export const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/** The folders that were opened, read one by one as they are needed. */
export class TreeModel {
  private link: Link;
  private project: string;
  private folders = new Map<string, Entry[]>();
  private opened = new Set<string>([""]);
  private cut = new Set<string>();
  private old = new Set<string>();
  private git = "";
  private timer: ReturnType<typeof setTimeout> | undefined;
  private state: TreeState = { rows: [], cut: new Set(), failed: null, ready: false };
  private listeners = new Set<() => void>();

  constructor(link: Link, project: string) { this.link = link; this.project = project; void this.load(""); }

  get = () => this.state;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };

  private show(failed: unknown = null) {
    const rows: Row[] = [];
    const walk = (path: string, depth: number) => {
      const inside = this.folders.get(path) ?? [];
      inside.forEach((entry, n) => {
        const open = entry.kind === "folder" && this.opened.has(entry.path);
        rows.push({ entry, depth, open, at: n + 1, of: inside.length });
        if (open) walk(entry.path, depth + 1);
      });
    };
    walk("", 0);
    this.state = { rows, cut: new Set(this.cut), failed, ready: this.state.ready || this.folders.has("") };
    for (const listener of [...this.listeners]) listener();
  }

  private async load(path: string, quiet = false) {
    try {
      const { entries, cut } = await this.link.call<Tree>("GET", `/projects/${this.project}/tree?path=${encodeURIComponent(path)}`);
      this.folders.set(path, entries);
      if (cut) this.cut.add(path); else this.cut.delete(path);
      if (!quiet) this.show();
    } catch (error) {
      // A folder that is gone is closed; only the project itself is worth a word.
      this.folders.delete(path);
      if (path) this.opened.delete(path);
      if (!quiet || !path) this.show(path ? null : error);
    }
  }

  async open(path: string) { if (this.opened.has(path) && this.folders.has(path)) return; this.opened.add(path); if (this.folders.has(path)) this.show(); else await this.load(path); }
  shut(path: string) { if (this.opened.delete(path)) this.show(); }
  shutAll() { this.opened = new Set([""]); this.show(); }
  toggle(path: string) { if (this.opened.has(path)) this.shut(path); else void this.open(path); }
  /** Opens every folder on the way to a file. */
  async reveal(path: string) { const parts = path.split("/").slice(0, -1); for (let n = 1; n <= parts.length; n++) await this.open(parts.slice(0, n).join("/")); }
  moved(from: string, to: string) { for (const path of [...this.opened]) if (path === from || path.startsWith(`${from}/`)) { this.opened.delete(path); this.opened.add(to + path.slice(from.length)); } }

  /** Reads again what something changed in, a moment later and once for many changes. */
  hear({ body }: Event) {
    // A commit or another branch changes the marks without a file changing.
    if (body.kind === "project" && body.project.id === this.project) { const git = JSON.stringify(body.project.git); if (git !== this.git) this.stale(null); this.git = git; }
    if (body.kind !== "disk" || (body.project && body.project !== this.project)) return;
    this.stale(body.all || body.paths.length > 200 ? null : body.paths);
  }
  again() { this.stale(null); }

  private stale(paths: string[] | null) {
    if (!paths) for (const path of this.folders.keys()) this.old.add(path);
    // The marks of the folders above change as well.
    else for (const path of paths) for (let up = path; up; ) { up = parentOf(up); this.old.add(up); }
    this.timer ??= setTimeout(() => void this.renew(), 150);
  }

  /** A few at a time, so that hundreds of open folders do not hold up a file you want to read, and shown once. */
  private async renew() {
    const old = [...this.old].filter((path) => this.folders.has(path));
    this.old.clear();
    // What is closed is read again when it is opened.
    const open = old.filter((path) => { const seen = this.seen(path); if (!seen) this.folders.delete(path); return seen; });
    const next = async () => { for (let path = open.shift(); path !== undefined; path = open.shift()) await this.load(path, true); };
    await Promise.all([next(), next(), next()]);
    this.show();
    this.timer = undefined;
    if (this.old.size) this.stale([]);
  }
  private seen(path: string): boolean { return this.opened.has(path) && (path === "" || this.seen(parentOf(path))); }
}
