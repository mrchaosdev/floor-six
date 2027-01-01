import type { Finished } from "../past";
import { short } from "../library/facts";

/** Only letters that every computer takes in a name. */
export const slug = (text: string, most: number) => short(text, most).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll("đ", "d").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/** The name of a file, from what was asked: “Đi Huế 4 ngày” becomes “di-hue-4-ngay-ban-mau”. */
export function fileName(job: Finished, end: string): string {
  return `${slug(job.ask, 50) || "floor-six"}${job.real ? "" : job.lang === "vi" ? "-ban-mau" : "-sample"}.${end}`;
}
export function save(name: string, data: string | Uint8Array, type: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
