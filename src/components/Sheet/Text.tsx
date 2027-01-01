import { createContext, useContext, useState, type ReactNode } from "react";
import { Links } from "./Links";
import { BLANK, pieces, type Path } from "@/team/fill";

type Edit = { base: Path; set: (path: Path, text: string, para?: number) => void; label: string };
const Editing = createContext<Edit | null>(null);
/** Everything written on the sheets in here can be written over. */
export const Editable = Editing.Provider;
/** The sheets of the parts lie inside the one of the result. */
export function Within({ at, children }: { at: Path; children: ReactNode }) {
  const edit = useContext(Editing);
  return edit ? <Editing.Provider value={{ ...edit, base: at }}>{children}</Editing.Provider> : children;
}

/** An open gap is picked whole, so typing takes its place. */
const mark = (box: HTMLElement) => { if (box.dataset.gap === "open") getSelection()?.selectAllChildren(box); };

/** Text on a sheet. While you fill it in, every gap is a place of its own. */
export function Text({ children, at, para }: { children: string; at: Path; para?: number }) {
  const edit = useContext(Editing);
  return edit ? <Fields key={edit.base.join()} edit={edit} at={at} para={para}>{children}</Fields> : <Links>{children}</Links>;
}

function Fields({ edit, at, para, children }: { edit: Edit; at: Path; para?: number; children: string }) {
  // The browser keeps what you type. React only puts the first version there, so the cursor never jumps.
  const [first] = useState(() => pieces(children || " "));
  const [now] = useState(() => [...first]);
  return first.map((piece, i) => {
    const gap = i % 2 === 1;
    if (!piece) return null;
    return (
      <span key={i} role="textbox" tabIndex={0} aria-label={gap ? edit.label : undefined} data-gap={gap ? "open" : undefined} contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false}
        className={gap ? "f6-gap" : "f6-free"}
        onFocus={(event) => mark(event.currentTarget)}
        // A press puts the cursor beside the dots after the focus came in.
        onClick={(event) => mark(event.currentTarget)}
        onInput={(event) => {
          const box = event.currentTarget;
          const typed = (box.textContent ?? "").replace(/\s+/g, " ");
          const text = gap ? typed.replaceAll(BLANK, "") : typed;
          const empty = !text.trim();
          if (gap) box.dataset.gap = empty ? "open" : "full";
          now[i] = gap && empty ? piece : text;
          edit.set([...edit.base, ...at], now.join("").trim(), para);
        }}
        onBlur={(event) => { if (gap && !event.currentTarget.textContent?.trim()) event.currentTarget.textContent = piece; }}>{piece}</span>
    );
  });
}
