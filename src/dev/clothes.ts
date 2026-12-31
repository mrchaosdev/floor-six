/** What the wardrobe holds. It is only looks: nothing of it reaches a model or a job. */
export const SHIRTS = ["usual", "brown", "black", "white", "sailor", "check", "star"] as const;
export const HATS = ["none", "leaf", "scarf", "helmet", "wool", "phones", "crown", "flower"] as const;
export type Shirt = (typeof SHIRTS)[number];
export type Hat = (typeof HATS)[number];
export type Outfit = { shirt: Shirt; hat: Hat };
export const PLAIN: Outfit = { shirt: "usual", hat: "none" };
/** By the id of who wears it. */
export type Wardrobe = Record<string, Outfit>;
/** More than ever work here at once, and old ones do not pile up. */
const MOST = 40;

/** Only clothes that there are, and nobody who wears what they always wear. The newest stay. */
export function cleanClothes(given: unknown): Wardrobe {
  if (!given || typeof given !== "object" || Array.isArray(given)) return {};
  const good = Object.entries(given).flatMap(([id, one]): [string, Outfit][] => {
    const { shirt, hat } = (one && typeof one === "object" ? one : {}) as Partial<Record<keyof Outfit, unknown>>;
    const outfit = { shirt: SHIRTS.find((name) => name === shirt) ?? PLAIN.shirt, hat: HATS.find((name) => name === hat) ?? PLAIN.hat };
    return id.length <= 60 && !isPlain(outfit) ? [[id, outfit]] : [];
  });
  return Object.fromEntries(good.slice(-MOST));
}
export const isPlain = ({ shirt, hat }: Outfit) => shirt === PLAIN.shirt && hat === PLAIN.hat;
/** Somebody changes. The last one to change is the last one in the list. */
export function dressed(all: Wardrobe, id: string, change: Partial<Outfit>): Wardrobe {
  const { [id]: old = PLAIN, ...rest } = all;
  return cleanClothes({ ...rest, [id]: { ...old, ...change } });
}
/** Without the fun everybody is plain. */
export const outfitOf = ({ fun, clothes }: { fun: boolean; clothes: Wardrobe }, id: string): Outfit => (fun ? clothes[id] : undefined) ?? PLAIN;

const INKS: Record<string, string> = { y: "#f0d58a", d: "#c9a35f", w: "#f4f4f8", k: "#1c1e2c", g: "#5d7a45", h: "#7c9a5c", r: "#e0483e", b: "#4f8dff", o: "#ffd84d", c: "#8fd8ff", p: "#ff9fc4", m: "#fff0a3" };
/** Sixteen wide, as wide as a person. `sit` is how many of the rows, from the bottom, lie over the head. */
export const HAT_ART: Record<Exclude<Hat, "none">, { sit: number; rows: string[] }> = {
  leaf: { sit: 2, rows: [".......yy.......", "......yydy......", ".....yydyyy.....", "....yydyyydy....", "..yydyyyydyyyy..", "yydyyyydyyyydyyy", ".dddddddddddddd."] },
  scarf: { sit: 4, rows: ["..kwkwkwkwkwkw..", "..wkwkwkwkwkwk..", ".............kw.", "............wk.."] },
  helmet: { sit: 2, rows: ["......gggg......", "....ghhggggg....", "...ghhgggggggg..", "...ggggggggggg..", "...kkkkkkkkkkk..", ".gggggggggggggg."] },
  wool: { sit: 3, rows: ["......wwww......", ".......ww.......", "....rrrrrrrr....", "...rrrrrrrrrr...", "..rwrwrwrwrwrw..", "..wwwwwwwwwwww.."] },
  phones: { sit: 6, rows: ["...wwwwwwwwww...", "..ww........ww..", ".ww..........ww.", ".bb..........bb.", "bbb..........bbb", "bbb..........bbb", ".bb..........bb."] },
  crown: { sit: 1, rows: ["...o...oo...o...", "...oo.oooo.oo...", "...oooooooooo...", "...oroocoooro..."] },
  flower: { sit: 3, rows: ["..........p.p...", ".........pppppp.", "..........pmp...", ".........pppp..."] },
};
export type Bit = { x: number; y: number; color: string };
/** The hat, dot by dot. `y` counts from the top of the head, so most of it is below nought. */
export const hatBits = (hat: Hat): Bit[] => (hat === "none" ? [] : HAT_ART[hat].rows.flatMap((row, y) => [...row].flatMap((letter, x) => (INKS[letter] ? [{ x, y: y - HAT_ART[hat].rows.length + HAT_ART[hat].sit, color: INKS[letter] }] : []))));

/** The colour of a new shirt at a place: `shade` where the old one was dark. `front` is seen from the front. */
export function dye(shirt: Exclude<Shirt, "usual">, x: number, y: number, shade: boolean, front: boolean): string {
  if (shirt === "sailor") return y % 2 ? (shade ? "#24366e" : "#31498f") : shade ? "#c9cbd8" : "#f4f4f8";
  if (shirt === "check") return x % 3 === 0 || y % 3 === 0 ? (shade ? "#7a1f2a" : "#a32c38") : shade ? "#24252f" : "#33353f";
  if (shirt === "star" && front && y === 11 && (x === 7 || x === 8)) return "#ffd84d";
  const [light, dark] = { brown: ["#8a5a3a", "#6b4329"], black: ["#3a3d4d", "#282a36"], white: ["#f4f4f8", "#c9cbd8"], star: ["#dd2c2c", "#ac1f22"] }[shirt];
  return shade ? dark : light;
}
