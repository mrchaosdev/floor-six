import type { Line } from "@/team/director";
import { Name } from "./Name";

export function Entry({ line, sentBack }: { line: Line; sentBack: string }) {
  const { kind, who, to, text } = line;
  const [command, ...rest] = text.split(" ");
  return (
    <p className="grid grid-cols-[var(--who)_minmax(0,1fr)] gap-x-2">
      <Name id={who} />
      {kind === "run" ? <span>$ <span className="text-white">{command}</span> {rest.join(" ")}</span>
        : kind === "pass" ? <span>-&gt; <Name id={to!} /> {text}</span>
          : kind === "ok" ? <span className="text-[#7be3a2]">ok: {text}</span>
            : kind === "bad" ? <span className="text-[#ff8d85]">{sentBack} {text}</span>
              : <span className="text-[#ffdc5e]">{text}</span>}
    </p>
  );
}
