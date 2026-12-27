import { clsx, type ClassValue } from "clsx";

/** Joins class names. Two names for the same thing do not cancel each other out, so give only one. */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}
