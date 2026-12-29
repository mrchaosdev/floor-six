import { LONGEST_NAME, withMate } from "@/dev/crew";
import { useDesk } from "@/dev/desk";
import { inkOf } from "@/dev/faces";
import type { Mate } from "@/dev/wire";

/** The name of somebody, which you can write over. */
export function DevName({ mate }: { mate: Mate }) {
  const { words: { crew: say }, crew: { change } } = useDesk();
  const rename = (name: string) => { const next = name.trim(); if (next && next !== mate.name) change((old) => withMate(old, mate.id, (one) => ({ ...one, name: next }))); };
  return <input key={mate.name} defaultValue={mate.name} maxLength={LONGEST_NAME} size={Math.max(4, mate.name.length)} aria-label={say.name} title={say.name} spellCheck={false} onBlur={(event) => rename(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} className="-mx-1 min-w-0 border-b border-dashed border-[var(--t3)] bg-transparent px-1 text-[15px] font-semibold hover:bg-[var(--t5)]" style={{ color: inkOf(mate) }} />;
}
