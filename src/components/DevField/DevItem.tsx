import { dotsOf } from "./items";

/** One tool from the shed. */
export const DevItem = ({ id, size = 16 }: { id: string; size?: number }) => <svg aria-hidden width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" className="shrink-0">{dotsOf(id).map(({ x, y, color }) => <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={color} />)}</svg>;
