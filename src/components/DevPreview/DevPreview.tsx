import { useEffect, useState, useSyncExternalStore } from "react";
import { FileCode2 } from "lucide-react";
import { useDesk } from "@/dev/desk";
import { toHtml } from "@/dev/markdown";

/** Neither the page nor the server of Floor Six can be reached from in here: another origin, no key, and nothing on this computer may be called. */
const rules = (more: string) => `<meta http-equiv="content-security-policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:${more}">`;
const LOOK = `<style>:root{color-scheme:dark}body{margin:0;padding:1.5rem 2rem;max-width:76ch;font:15px/1.6 "Bai Jamjuree",system-ui,sans-serif;background:#11162f;color:#d5dcfa}h1,h2,h3,h4{color:#fff;line-height:1.25;margin:1.4em 0 .5em}h1:first-child,h2:first-child{margin-top:0}code,pre{font-family:"JetBrains Mono",Consolas,monospace;font-size:13px}code{background:#232b55;padding:1px 4px}pre{background:#0b0f22;padding:.8rem 1rem;overflow:auto}pre code{background:none;padding:0}a{color:#8fb8ff}blockquote{margin:0;padding-left:1rem;border-left:3px solid #54609c;color:#aab4de}table{border-collapse:collapse}td,th{border:1px solid #333c6b;padding:4px 10px;text-align:left}hr{border:0;border-top:1px solid #333c6b}.image{border:1px dashed #54609c;padding:2px 8px}svg{max-width:100%;height:auto}</style>`;
export const canPreview = (path: string) => /\.(md|markdown|svg|html?)$/i.test(path);

/** A file as it is meant to be read, up to date while you type. */
export function DevPreview({ path }: { path: string }) {
  const { docs, words, openFile } = useDesk();
  const { preview: say } = words;
  const doc = useSyncExternalStore(docs.subscribe, () => docs.get(path));
  const [html, setHtml] = useState<string | null>(null);
  const kind = /\.svg$/i.test(path) ? "svg" : /\.html?$/i.test(path) ? "html" : "text";
  useEffect(() => { void docs.open(path); }, [docs, path]);
  useEffect(() => {
    let live = true, last: string | null = null;
    // What is in the editor changes without the file changing.
    const look = async () => {
      if (docs.get(path)?.state !== "text") return;
      const text = docs.now(path);
      if (text === last) return;
      last = text;
      const made = kind === "text" ? rules("") + LOOK + await toHtml(text) : kind === "svg" ? `${rules("")}${LOOK}${text}` : `<meta http-equiv="content-security-policy" content="default-src 'unsafe-inline' 'unsafe-eval' data: blob: https:; form-action 'none'">${text}`;
      if (live && text === last) setHtml(made);
    };
    void look();
    const timer = setInterval(() => void look(), 400);
    return () => { live = false; clearInterval(timer); };
  }, [docs, path, kind, doc?.state]);
  if (doc && !["loading", "text"].includes(doc.state)) return <p className="p-4">{doc.state === "failed" ? words.errors[doc.error?.code ?? "internal"][0] : say.noPicture}</p>;
  return (
    <div className="dev-preview flex h-full min-h-0 flex-col">
      <div className="dev-preview-top flex h-7 flex-none items-center gap-3 border-b px-3 text-[12px] text-[var(--dim)] pointer-coarse:h-11"><span className="code truncate">{path}</span>{kind === "html" ? <span className="truncate">{say.alone}</span> : null}<button type="button" onClick={() => openFile(path)} title={words.diff.open} aria-label={words.diff.open} className="icon ml-auto"><FileCode2 size={14} /></button></div>
      {/* A frame that starts out empty stays empty in some browsers, so it comes with its text. */}
      {html === null ? null : <iframe title={say.of(path)} srcDoc={html} sandbox={kind === "html" ? "allow-scripts" : kind === "text" ? "allow-popups allow-popups-to-escape-sandbox" : ""} referrerPolicy="no-referrer" className={`min-h-0 w-full flex-1 border-0 ${kind === "html" ? "bg-white" : "bg-[var(--t0)]"}`} />}
    </div>
  );
}
