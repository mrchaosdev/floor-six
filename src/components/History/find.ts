import type { Finished } from "@/team/past";

/** Without capitals and accents, so “da lat” finds “Đà Lạt”. */
export const plain = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll("đ", "d");

/** The jobs with every one of these words in the request, the result or the names of the parts. */
export function findJobs(jobs: Finished[], text: string): Finished[] {
  const wanted = plain(text).split(/\s+/).filter(Boolean);
  return jobs.filter((job) => {
    const all = plain([job.ask, "title" in job.final ? job.final.title : "", ...job.parts.flatMap(({ file, output }) => [file, "title" in output ? output.title : ""])].join(" "));
    return wanted.every((word) => all.includes(word));
  });
}
