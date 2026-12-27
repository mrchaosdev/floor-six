/** Half written output can hold anything, so read it carefully. */
export const words = (value: unknown) => (typeof value === "string" ? value : "");
export const items = <T,>(value: unknown) => (Array.isArray(value) ? (value as T[]) : []);
