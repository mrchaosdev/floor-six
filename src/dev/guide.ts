import type { Now } from "./stage.ts";

/** What somebody new hears on the way through a first job. */
export const GUIDE = ["connect", "give", "splits", "plan", "works", "asks", "take", "commit", "end"] as const;
export type GuideStep = (typeof GUIDE)[number];

/** Nothing when the usual line under the steps says it better, such as after a job that failed. `connected` is only false when it is known. */
export function guideOf({ word }: Now, connected: boolean): GuideStep | null {
  switch (word) {
    case "write": return connected ? "give" : "connect";
    case "plans": return "splits";
    case "plan": return "plan";
    case "works": case "merges": return "works";
    case "asks": return "asks";
    case "ready": return "take";
    case "commit": return "commit";
    case "again": return "end";
    default: return null;
  }
}
