import { useStill } from "@/lib/still";
import { useSettings } from "./settings";

/** Nothing moves for whoever asked their computer or this desk for that. */
export function useCalm() {
  const still = useStill(), { calm } = useSettings();
  return still || calm;
}
