import { cn } from "@/lib/cn";
import { person, type Role } from "@/team/staff";
import { SHEETS, T } from "@/scene/world";

/** One person from the sheet, standing still. */
export const Portrait = ({ id, ...how }: { id: Role; size?: number; off?: boolean }) => <Figure row={person(id).row} {...how} />;

/** The same, before it is somebody. */
export function Figure({ row, size = 5, off }: { row: number; size?: number; off?: boolean }) {
  return (
    <span aria-hidden className={cn("block shrink-0", off && "opacity-35 grayscale")} style={{
      width: T * size, height: T * size, imageRendering: "pixelated", backgroundImage: `url(${SHEETS.city})`,
      backgroundSize: `${432 * size}px ${288 * size}px`, backgroundPosition: `${-24 * T * size}px ${-row * T * size}px`,
    }} />
  );
}
