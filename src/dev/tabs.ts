/**
 * `file:src/cart.js`, `compare:src/cart.js` for yours next to the one on disk, `git:src/cart.js` for what changed since the commit, `preview:README.md`,
 * and the ones there is only one of: `plan`, `diff`, `papers`, `film`, `board`, `search`, `web`, `settings`.
 */
export type TabId = string;
export type Group = { tabs: TabId[]; at: TabId | null };
/** What is open in the middle: one group, or two next to each other. `on` is the one you were last in. */
export type Layout = { groups: Group[]; on: number };

export const EMPTY: Layout = { groups: [{ tabs: [], at: null }], on: 0 };
export const fileOf = (id: TabId) => (id.startsWith("file:") ? id.slice(5) : null);
/** The file a tab is about, whatever it shows of it. */
export const aboutOf = (id: TabId) => id.match(/^(?:file|git|preview|compare):(.+)$/)?.[1] ?? null;
export const kindOf = (id: TabId) => id.match(/^\w+/)?.[0] ?? "";
export const comparedOf = (id: TabId) => (id.startsWith("compare:") ? id.slice(8) : null);

const withGroup = (layout: Layout, n: number, group: Group): Layout => ({ ...layout, groups: layout.groups.map((one, i) => (i === n ? group : one)) });

/** Shows a tab: where it is open already, or behind the one you are at. `quiet` leaves what you look at alone. */
export function openTab(layout: Layout, id: TabId, { group, quiet }: { group?: number; quiet?: boolean } = {}): Layout {
  const there = group ?? [layout.on, 1 - layout.on].find((n) => layout.groups[n]?.tabs.includes(id)) ?? layout.on;
  const one = layout.groups[there] ?? layout.groups[0];
  const n = layout.groups.indexOf(one);
  const at = one.tabs.indexOf(one.at ?? "");
  const tabs = one.tabs.includes(id) ? one.tabs : [...one.tabs.slice(0, at + 1), id, ...one.tabs.slice(at + 1)];
  const next = withGroup(layout, n, { tabs, at: quiet && one.at ? one.at : id });
  return quiet ? next : { ...next, on: n };
}

/** Shows a tab in the other half, and makes that half when there is none. */
export function openBeside(layout: Layout, id: TabId): Layout {
  if (layout.groups.length === 1 && layout.groups[0].tabs.length) return { groups: [layout.groups[0], { tabs: [id], at: id }], on: 0 };
  return { ...openTab(layout, id, { group: 1 - layout.on }), on: layout.on };
}

export function closeTab(layout: Layout, n: number, id: TabId): Layout {
  const group = layout.groups[n];
  if (!group?.tabs.includes(id)) return layout;
  const tabs = group.tabs.filter((one) => one !== id);
  const at = group.at === id ? tabs[Math.min(group.tabs.indexOf(id), tabs.length - 1)] ?? null : group.at;
  if (!tabs.length && layout.groups.length > 1) return { groups: layout.groups.filter((_, i) => i !== n), on: 0 };
  return withGroup(layout, n, { tabs, at });
}

/** Puts the tab you are at in the other half as well, or closes that half again and keeps its tabs. */
export function split(layout: Layout): Layout {
  const [first, second] = layout.groups;
  if (second) return { groups: [{ tabs: [...new Set([...first.tabs, ...second.tabs])], at: layout.groups[layout.on].at }], on: 0 };
  return first.at ? { groups: [first, { tabs: [first.at], at: first.at }], on: 1 } : layout;
}

const change = (layout: Layout, how: (id: TabId) => TabId | null): Layout => {
  const groups = layout.groups.map(({ tabs, at }): Group => {
    const kept = [...new Set(tabs.map(how).filter((id) => id !== null))];
    const now = at === null ? null : how(at);
    return { tabs: kept, at: now ?? kept[Math.min(tabs.indexOf(at ?? ""), kept.length - 1)] ?? null };
  });
  const full = groups.filter(({ tabs }, n) => tabs.length || (n === 0 && groups.every((one) => !one.tabs.length)));
  return { groups: full, on: Math.min(layout.on, full.length - 1) };
};
/** The path after a file or its folder was moved, or null when it has nothing to do with it. */
export const movedTo = (path: string, from: string, to: string) => (path === from ? to : path.startsWith(`${from}/`) ? to + path.slice(from.length) : null);
export const renameTabs = (layout: Layout, from: string, to: string) => change(layout, (id) => { const path = aboutOf(id); const next = path && movedTo(path, from, to); return next ? `${kindOf(id)}:${next}` : id; });
export const dropTabs = (layout: Layout, gone: (id: TabId) => boolean) => change(layout, (id) => (gone(id) ? null : id));

/** What may be open again the next time. */
const KNOWN = /^(?:(?:file|git|preview):.+|plan|diff|papers|film|board|search|web|settings)$/;
/** What was kept, when it still makes sense. */
export function readLayout(kept: string | null): Layout | null {
  try {
    const { groups, on } = JSON.parse(kept ?? "") as Layout;
    const good = groups.slice(0, 2).map(({ tabs, at }) => { const known = tabs.filter((id) => typeof id === "string" && KNOWN.test(id)); return { tabs: known, at: known.includes(at ?? "") ? at : known[0] ?? null }; }).filter(({ tabs }) => tabs.length);
    return good.length ? { groups: good, on: on === 1 && good.length > 1 ? 1 : 0 } : null;
  } catch { return null; }
}
