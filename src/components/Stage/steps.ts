import type { Drill } from "@/content/course";

/** Where the show is: a lesson, and how many of its lines have been answered. One step past the last line is what to remember. */
export type Step = { lesson: number; shown: number };
export const stepsOf = (drills: Pick<Drill, "lines">[]): Step[] => drills.flatMap(({ lines }, lesson) => Array.from({ length: lines.length + 2 }, (_, shown) => ({ lesson, shown })));
