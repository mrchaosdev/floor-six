import type { Place } from "./desk";

/** A file name in what a program prints, with the line and the column behind it when they are there. */
const PLACE = /(?:[A-Za-z]:[\\/]|\.{0,2}[\\/])?(?:[\p{L}\p{N}_@.+-]+[\\/])*[\p{L}\p{N}_@+-][\p{L}\p{N}_@.+-]*\.[A-Za-z][A-Za-z0-9]{0,7}(?::(\d+)(?::(\d+))?|\((\d+),(\d+)\))?/gu;
/** Names that end like this are files often enough to be worth a press. */
const KNOWN = /\.(?:[cm]?[jt]sx?|json|md|rs|toml|py|go|java|kt|c|cc|cpp|h|hpp|cs|rb|php|swift|html?|css|scss|less|vue|svelte|ya?ml|xml|sql|sh|ps1|bat|txt|lock|env|ini|cfg|svg|lua|dart|zig)$/i;

export type Found = { from: number; to: number; path: string; place?: Place };
export function placesIn(text: string): Found[] {
  return [...text.matchAll(PLACE)].flatMap((hit): Found[] => {
    const before = text.slice(Math.max(0, hit.index - 3), hit.index);
    const path = hit[0].replace(/(?::\d+){1,2}$|\(\d+,\d+\)$/, "");
    if (!KNOWN.test(path) || /(?::\/{0,2}|\/\/|@)$/.test(before)) return [];
    const line = Number(hit[1] ?? hit[3]), column = Number(hit[2] ?? hit[4]);
    return [{ from: hit.index, to: hit.index + hit[0].length, path: path.replaceAll("\\", "/").replace(/^\.\//, ""), place: line ? { line, column: column || undefined } : undefined }];
  });
}
