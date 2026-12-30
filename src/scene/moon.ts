/** Where the moon is on its way: 0 is new, a half is full. Counted from a new moon in January 2000. */
export const moonOf = (time: number) => { const days = (time - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000; return ((days / 29.530588) % 1 + 1) % 1; };
/** Whether a place on it, from -1 to 1 each way, has light. It grows from the right, as it does north of the equator. */
export const isLit = (x: number, y: number, phase: number) => { const edge = Math.cos(phase * 2 * Math.PI) * Math.sqrt(Math.max(0, 1 - y * y)); return phase < 0.5 ? x > edge : x < -edge; };
