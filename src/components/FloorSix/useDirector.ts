import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Director, type View } from "@/team/director";
import { keepTime } from "@/team/clock";

export function useDirector() {
  const still = useReducedMotion() ?? false;
  const [director] = useState(() => new Director());
  const [view, setView] = useState<View>(director.view);
  useEffect(() => {
    director.still = still;
    director.onView = setView;
  }, [director, still]);
  useEffect(() => keepTime(director), [director]);
  return [director, view] as const;
}
