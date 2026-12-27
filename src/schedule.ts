/** A small model of the floor, to show when a team pays off. It is arithmetic, not a measurement. */
export const STEPS = { plan: 1, part: 4, check: 1, merge: 1 };
export type Slot = { lane: number; from: number; to: number; kind: "plan" | "work" | "check"; part?: number };
/** Lane 0 is the lead, then the workers, and the checker comes last. */
export type Day = { slots: Slot[]; total: number; used: number };

/** `needs[i]` lists the earlier parts that have to be checked before part i can start. */
export function schedule(needs: number[][], workers: number): Day {
  const slots: Slot[] = [{ lane: 0, from: 0, to: STEPS.plan, kind: "plan" }];
  const free = Array<number>(workers).fill(STEPS.plan);
  const ends = Array<number>(needs.length).fill(Infinity);
  const checked = Array<number>(needs.length).fill(Infinity);
  const queued = new Set<number>();
  let checker = 0;
  let t = STEPS.plan;
  for (; checked.some((at) => at > t); t++) {
    needs.forEach((_, i) => {
      if (ends[i] > t || queued.has(i)) return;
      queued.add(i);
      const from = Math.max(t, checker);
      checker = checked[i] = from + STEPS.check;
      slots.push({ lane: workers + 1, from, to: checker, kind: "check", part: i });
    });
    needs.forEach((before, i) => {
      if (ends[i] < Infinity || before.some((id) => id < i && checked[id] > t)) return;
      const who = free.findIndex((at) => at <= t);
      if (who < 0) return;
      free[who] = ends[i] = t + STEPS.part;
      slots.push({ lane: who + 1, from: t, to: ends[i], kind: "work", part: i });
    });
  }
  slots.push({ lane: 0, from: t, to: t + STEPS.merge, kind: "work" }, { lane: workers + 1, from: t + STEPS.merge, to: t + STEPS.merge + STEPS.check, kind: "check" });
  return { slots, total: t + STEPS.merge + STEPS.check, used: new Set(slots.filter((slot) => slot.part !== undefined && slot.kind === "work").map((slot) => slot.lane)).size };
}
export const alone = (parts: number) => parts * STEPS.part;
/** What this floor asks of the model: the split, each part, each check, the merge and the last check. */
export const requests = (parts: number) => 2 * parts + 3;
