export type Box = { left: number; top: number; right: number; bottom: number };
export type Side = "below" | "above" | "right" | "left";
export type Place = { left: number; top: number; side: Side };

const GAP = 14;
const EDGE = 8;
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/** Where a card of this size goes next to its target: never on it, and over as few other buttons as can be. Null when there is no room for that. */
export function placeFor(target: Box, card: { width: number; height: number }, screen: { width: number; height: number; top: number }, others: Box[]): Place | null {
  const held = (value: number, size: number, most: number, least = EDGE) => Math.max(least, Math.min(most - size - EDGE, value));
  const across = [target.left, (target.left + target.right - card.width) / 2, target.right - card.width].map((left) => held(left, card.width, screen.width));
  const down = [target.top, (target.top + target.bottom - card.height) / 2, target.bottom - card.height].map((top) => held(top, card.height, screen.height, screen.top + EDGE));
  const spots: Place[] = [
    ...across.map((left): Place => ({ left, top: target.bottom + GAP, side: "below" })), ...across.map((left): Place => ({ left, top: target.top - GAP - card.height, side: "above" })),
    ...down.map((top): Place => ({ left: target.right + GAP, top, side: "right" })), ...down.map((top): Place => ({ left: target.left - GAP - card.width, top, side: "left" })),
  ];
  let best: { place: Place; cost: number } | null = null;
  for (const place of spots) {
    const box = { left: place.left, top: place.top, right: place.left + card.width, bottom: place.top + card.height };
    if (box.left < EDGE - 1 || box.right > screen.width - EDGE + 1 || box.top < screen.top || box.bottom > screen.height - EDGE + 1 || shared(box, target)) continue;
    const cost = others.reduce((sum, other) => sum + shared(box, other), 0);
    if (!best || cost < best.cost) best = { place, cost };
  }
  return best?.place ?? null;
}
