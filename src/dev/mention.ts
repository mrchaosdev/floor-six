/** What is being typed behind an `@`, up to the cursor. An address such as an@home.vn is none. */
export function mentionAt(text: string, at: number): { from: number; name: string } | null {
  const [, name] = text.slice(0, at).match(/(?:^|[\s(])@([^\s@]*)$/) ?? [];
  return name === undefined ? null : { from: at - name.length - 1, name };
}

const FILES = 14, FOLDERS = 6;
/** A folder ends in `/`, here and on the way to the server. */
export const isFolder = (path: string) => path.endsWith("/");
export const bare = (path: string) => path.replace(/\/$/, "");

/** What to offer behind an `@`, the best first. A folder comes before the files only when it is the very name that was typed. */
export function offered(typed: string, found: { paths: string[]; folders: string[] }): string[] {
  const wanted = bare(typed.toLowerCase());
  const same = (path: string) => { const all = path.toLowerCase(); return Boolean(wanted) && (all === wanted || all.endsWith(`/${wanted}`)); };
  const folders = found.folders.slice(0, FOLDERS);
  return [...folders.filter(same).map((path) => `${path}/`), ...found.paths.slice(0, FILES), ...folders.filter((path) => !same(path)).map((path) => `${path}/`)];
}
