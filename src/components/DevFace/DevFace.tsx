import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { isPlain, outfitOf, type Outfit } from "@/dev/clothes";
import { faceOf } from "@/dev/faces";
import { useSettings } from "@/dev/settings";
import type { Agent } from "@/dev/wire";
import type { Role } from "@/team/staff";
import { SHEETS, T } from "@/scene/world";
import { drawBody, drawHat } from "@/scene/dressed";
import { Portrait } from "../Portrait";

/** Room above the head for a hat, in pixels of the drawing. */
const ABOVE = 5;
let sheet: Promise<HTMLImageElement> | null = null;
const city = () => (sheet ??= new Promise<HTMLImageElement>((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = () => { sheet = null; fail(new Error("no picture")); }; image.src = SHEETS.city; }));

/** Somebody from the team, standing still, in the clothes you gave them. */
export function DevFace({ agent, size, off }: { agent: Pick<Agent, "id" | "role">; size: number; off?: boolean }) {
  const outfit = outfitOf(useSettings(), agent.id);
  return isPlain(outfit) ? <Portrait id={faceOf(agent)} size={size} off={off} /> : <Dressed face={faceOf(agent)} outfit={outfit} size={size} off={off} />;
}

function Dressed({ face, outfit, size, off }: { face: Role; outfit: Outfit; size: number; off?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    city().then((sheet) => {
      const ink = canvas.current?.getContext("2d");
      if (!live || !ink) return;
      ink.clearRect(0, 0, T, T + ABOVE);
      drawBody(ink, sheet, face, outfit, "down", 0, 0, ABOVE);
      drawHat(ink, outfit.hat, 0, ABOVE + 1);
    }, () => { /* Their name stands next to it. */ });
    return () => { live = false; };
  }, [face, outfit]);
  // The hat stands out above, so that nothing around it moves.
  return <canvas ref={canvas} aria-hidden width={T} height={T + ABOVE} style={{ width: T * size, height: (T + ABOVE) * size, marginTop: -ABOVE * size, imageRendering: "pixelated" }} className={cn("block shrink-0", off && "opacity-35 grayscale")} />;
}
