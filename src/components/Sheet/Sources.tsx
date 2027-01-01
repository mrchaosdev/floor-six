import { sourceWords } from "@/content/sources";
import { sourcesOf, type Job } from "@/team/jobs";
import { connection } from "@/team/live";
import { Links } from "./Links";

/** What a real part rests on. Without anything to rest on, it says so. */
export function Sources({ job, part }: { job: Job; part: string }) {
  const words = sourceWords(job.lang);
  const names = sourcesOf(job, part);
  if (!names.length) return <p className="border-b-2 border-dashed border-[#26283a] bg-[#ffe7a3] px-4 py-1 text-[.9em] leading-snug text-[#26283a]"><b className="font-semibold">{words.none}</b> {words.why}</p>;
  return (
    <div className="sources border-b-2 border-dashed border-[#26283a] px-4 py-1 text-[.9em] leading-snug text-[#26283a]">
      <b className="font-semibold">{words.from}:</b>
      <ul>
        {names.map((name) => {
          const file = connection.files.find((one) => one.name === name);
          const url = connection.sources.find((one) => one.name === name)?.url;
          // An address with a place for a search word leads nowhere by itself.
          return <li key={name} className="[overflow-wrap:anywhere]">{file ? <details><summary className="cursor-pointer" title={words.see}>{name}</summary><div tabIndex={0} className="sources-text max-h-48 overflow-auto border border-[#26283a]/40 p-2 whitespace-pre-wrap">{file.text}</div></details> : <>{name}{url && !url.includes("{q}") ? <>: <Links>{url}</Links></> : null}</>}</li>;
        })}
      </ul>
    </div>
  );
}
