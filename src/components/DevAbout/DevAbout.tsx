import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Copy, ExternalLink, RefreshCw } from "lucide-react";
import { useDesk } from "@/dev/desk";
import type { Health, Home, Update } from "@/dev/wire";

/** What this 3AM is and where it keeps its things. */
export function DevAbout() {
  const { words: { settings: { about: say }, open: { locked, offline, unlocked } }, link, say: speak } = useDesk();
  const [health, setHealth] = useState<Health | null>(null);
  const [home, setHome] = useState("");
  const [found, setFound] = useState<Update | "looking" | "failed" | null>(null);
  const look = () => { setFound("looking"); link.call<Update>("GET", "/update?again=true").then(setFound, () => setFound("failed")); };
  useEffect(() => {
    let here = true;
    link.call<Health>("GET", "/health").then((one) => { if (here) setHealth(one); }, () => {});
    link.call<Home>("GET", "/home").then(({ path }) => { if (here) setHome(path); }, () => {});
    return () => { here = false; };
  }, [link]);
  const there = (is: boolean) => <span className={is ? "text-[var(--green)]" : "text-[var(--red)]"}>{is ? say.there : say.missing}</span>;
  const rows: [string, ReactNode][] = health ? [
    [say.version, `${health.version} (${health.os})`],
    [say.newer, <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <button type="button" disabled={found === "looking"} onClick={look} title={say.lookWhat} className="soft"><RefreshCw size={13} aria-hidden />{say.look}</button>
      <span role="status">{found === "looking" ? say.looking : found === "failed" ? say.lookFailed : !found ? "" : found.newer ? <a href={found.page} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--sun)] underline">{say.get(found.latest!)}<ExternalLink size={12} aria-hidden /></a> : found.latest ? say.newest : say.noRelease}</span>
    </span>],
    ["Git", there(health.git)], ["Node.js", there(health.node)],
    [say.lock, health.sandbox.available ? (health.sandbox.network ? offline : locked) : unlocked],
    [say.data, <span className="flex items-start gap-2"><span className="code min-w-0 text-[12px] break-all">{home}</span><button type="button" disabled={!home} onClick={() => void navigator.clipboard.writeText(home).then(() => speak(say.copied), () => {})} title={say.copy} aria-label={say.copy} className="icon -mt-0.5"><Copy size={13} /></button></span>],
  ] : [];
  return <dl className="dev-about grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 [&_dt]:text-[var(--dim)]">{rows.map(([name, what]) => <Fragment key={name}><dt>{name}</dt><dd>{what}</dd></Fragment>)}</dl>;
}
