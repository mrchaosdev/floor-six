import { useRef, useState } from "react";
import { Copy, Paperclip, X } from "lucide-react";
import { fileWords } from "@/content/files";
import type { Why } from "@/team/files/read";
import type { Lang } from "@/team/jobs";
import { connection, type Source } from "@/team/live";

/** With more the request would be too long for the server. */
const MOST = 3;

/** Files for a job. They are read here, and you see exactly which words leave this computer, and when. */
export function Files({ lang, live, request }: { lang: Lang; live: boolean; /** What you typed so far. */ request: string }) {
  const words = fileWords(lang);
  const [files, setFiles] = useState<Source[]>(connection.files);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const keep = (list: Source[]) => { connection.files = list; setFiles(list); setCopied(""); };
  const take = async (list: File[]) => {
    if (!list.length || busy) return;
    setBusy(true);
    const problems: string[] = [];
    for (const file of list) {
      const name = file.name.slice(0, 120);
      const others = connection.files.filter((one) => one.name !== name);
      if (others.length >= MOST) { problems.push(words.many(MOST)); break; }
      try {
        const { readFile } = await import("@/team/files/read");
        const { text, count, cut } = await readFile(file);
        const what = [count ? (/\.xls/i.test(name) ? words.sheets(count) : words.pages(count)) : "", words.letters(text.length), cut ? words.cut : ""].filter(Boolean).join(", ");
        keep([...others, { name, url: "", about: words.about(what), text }]);
      } catch (error) {
        problems.push(`${name}: ${words.why[(error as { why?: Why }).why ?? "broken"]}`);
      }
    }
    setProblem(problems.join(" "));
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText([request.trim(), ...files.map(({ name, text }) => `--- ${name} ---\n${text}`)].filter(Boolean).join("\n\n")); setCopied(words.copied); } catch { setCopied(words.failed); }
  };
  return (
    <section aria-label={words.list} className="files grid gap-1.5 leading-snug" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void take([...event.dataTransfer.files]); }}>
      <div className="files-add flex flex-wrap items-center gap-x-3 gap-y-1">
        <button type="button" disabled={busy} onClick={() => picker.current?.click()} className="flex min-h-11 items-center gap-2 border-2 border-[var(--ink)] px-3 font-semibold hover:bg-[var(--cool)] disabled:opacity-60 lg:min-h-9"><Paperclip aria-hidden size={18} />{busy ? words.reading : words.add}</button>
        <input ref={picker} type="file" multiple hidden accept=".pdf,.docx,.docm,.xlsx,.xlsm,.csv,.tsv,.txt,.md,.json,.html,.xml" onChange={(event) => { const list = [...(event.target.files ?? [])]; event.target.value = ""; void take(list); }} />
        <span className="min-w-0 flex-1 basis-60 text-[15px]">{words.kinds}</span>
      </div>
      <p role="status" className="font-semibold empty:hidden">{problem}</p>
      {files.length ? (
        <>
          <ul className="border-t-2 border-[var(--ink)]">
            {files.map((file) => (
              <li key={file.name} className="relative border-b-2 border-[var(--ink)]/40 py-1 pr-11">
                <details>
                  <summary className="cursor-pointer py-1.5"><b className="font-semibold [overflow-wrap:anywhere]">{file.name}</b> <span className="text-[15px]">{file.about.split(", ").slice(1).join(", ")}. {words.show}</span></summary>
                  <pre tabIndex={0} className="max-h-52 overflow-auto border-2 border-[var(--ink)] bg-white p-2 font-sans text-[15px] whitespace-pre-wrap text-[var(--ink)] [overflow-wrap:anywhere]">{file.text}</pre>
                </details>
                <button type="button" aria-label={`${words.remove} ${file.name}`} title={words.remove} onClick={() => keep(files.filter((one) => one !== file))} className="absolute top-0 right-0 grid size-11 place-items-center hover:bg-[var(--cool)]"><X aria-hidden size={18} /></button>
              </li>
            ))}
          </ul>
          <p className="text-[15px]">{live ? words.sent : words.free}</p>
          {live ? null : <p className="flex flex-wrap items-center gap-3"><button type="button" onClick={() => void copy()} className="f6-key plain mb-1 flex min-h-11 items-center gap-2 px-4"><Copy aria-hidden size={18} />{words.copy}</button><span role="status" className="font-semibold">{copied}</span></p>}
        </>
      ) : null}
    </section>
  );
}
