import { useEffect, useState } from "react";
import { Director, type View } from "@/team/director";
import { keepTime } from "@/team/clock";
import { useStill } from "@/lib/still";

export function useDirector() {
  const still = useStill();
  const [director] = useState(() => new Director());
  const [view, setView] = useState<View>(director.view);
  useEffect(() => {
    director.still = still;
    director.onView = setView;
  }, [director, still]);
  useEffect(() => keepTime(director), [director]);
  return [director, view] as const;
}
