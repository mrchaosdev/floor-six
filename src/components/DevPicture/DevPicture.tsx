import { useEffect, useState, type ReactNode } from "react";
import { useDesk, useDoc } from "@/dev/desk";
import type { Picture } from "@/dev/wire";

/** A picture of the project as it is, on squares so that you see what is empty. `none` is there for a file that is no picture. */
export function DevPicture({ path, none }: { path: string; none: ReactNode }) {
  const { link, project, docs, words } = useDesk();
  // Another stamp means that somebody painted it anew.
  const stamp = useDoc(docs, path)?.stamp;
  const [shown, setShown] = useState<Picture | null | undefined>(undefined);
  const [size, setSize] = useState("");
  useEffect(() => {
    const stop = new AbortController();
    link.call<Picture>("GET", `/projects/${project.id}/picture?path=${encodeURIComponent(path)}`, undefined, stop.signal).then(setShown, () => { if (!stop.signal.aborted) setShown(null); });
    return () => stop.abort();
  }, [link, project.id, path, stamp]);
  if (shown === undefined) return null;
  if (shown === null) return <>{none}</>;
  return (
    <figure className="dev-picture flex h-full min-h-0 flex-col">
      <div className="dev-picture-room grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center p-4">
        <img src={`data:${shown.kind};base64,${shown.data}`} alt={path} onLoad={({ currentTarget: { naturalWidth: w, naturalHeight: h } }) => setSize(`${w} × ${h}`)} onError={() => setShown(null)} className="max-h-full max-w-full object-contain bg-[length:16px_16px] bg-[repeating-conic-gradient(#1b2142_0_25%,#232b55_0_50%)]" />
      </div>
      <figcaption className="flex h-6 flex-none items-center gap-4 border-t px-3 text-[12px] text-[var(--dim)]"><span className="code truncate text-[11px]">{path}</span><span className="ml-auto whitespace-nowrap tabular-nums">{size}</span><span className="uppercase">{shown.kind.split("/")[1]}</span><span className="sr-only">{words.preview.show}</span></figcaption>
    </figure>
  );
}
