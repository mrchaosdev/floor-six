import type { EntryKind } from "./wire.ts";

export type Icons = { licence: string; icons: Record<string, string>; files: Record<string, string>; ends: Record<string, string>; folders: Record<string, string> };

const own = (all: Record<string, string>, name: string): string | undefined => (Object.hasOwn(all, name) ? all[name] : undefined);

/** Which sign belongs to a name: the whole name first, then its longest ending. */
export function iconOf({ icons, files, ends, folders }: Icons, name: string, kind: EntryKind, open = false): string {
  const small = name.toLowerCase();
  if (kind === "folder") { const icon = own(folders, small) ?? "folder"; return open && own(icons, `${icon}__open`) ? `${icon}__open` : icon; }
  const whole = own(files, small);
  if (whole) return whole;
  for (let dot = small.indexOf("."); dot >= 0; dot = small.indexOf(".", dot + 1)) { const icon = own(ends, small.slice(dot + 1)); if (icon) return icon; }
  return "file";
}

let icons: Icons | null = null, asked = false;
const listeners = new Set<() => void>();
export const iconsNow = () => icons;
/** The signs come after the page is there. Until then, or without them, there are plain ones. */
export function onIcons(listener: () => void) {
  listeners.add(listener);
  if (!asked) { asked = true; import("./icons.json?raw").then(({ default: text }) => { icons = JSON.parse(text) as Icons; for (const one of [...listeners]) one(); }, () => { asked = false; }); }
  return () => { listeners.delete(listener); };
}
