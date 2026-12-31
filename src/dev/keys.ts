/** What can be done with one key, and the key it has until you give it another one. */
export const KEYS = { palette: "Ctrl+K", board: "F4", problem: "F8", mine: "F9", search: "Ctrl+Shift+F", terminal: "Ctrl+`", settings: "Ctrl+,", definition: "Ctrl+B", uses: "Alt+F7" } as const;
export type KeyId = keyof typeof KEYS;

type Pressed = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;
/** `Ctrl+Shift+F`. Command on a Mac counts as Ctrl. Nothing while only Ctrl or Shift is down. */
export function keyName({ key, code, ctrlKey, metaKey, altKey, shiftKey }: Pressed): string | null {
  if (["Control", "Shift", "Alt", "Meta", "AltGraph", "Dead", "Process", "Unidentified"].includes(key)) return null;
  // The place on the keyboard, because a Vietnamese keyboard may give another letter with Ctrl.
  const name = /^Key[A-Z]$/.test(code) ? code.slice(3) : /^Digit\d$/.test(code) ? code.slice(5) : code === "Backquote" ? "`" : key === " " ? "Space" : key.length === 1 ? key.toUpperCase() : key;
  return [(ctrlKey || metaKey) && "Ctrl", altKey && "Alt", shiftKey && "Shift", name].filter(Boolean).join("+");
}

/** Keys that belong to the browser or to typing. Nobody may give them to something else. */
const TAKEN = /^(?:F(?:1|2|3|5|6|7|10|11|12)|Alt\+(?:Left|Right|Home|D|E|F|F4|Arrow\w+)|Ctrl\+(?:[TNWRLDPHJUOFGSCVXZYAEI0-9+=-]|Tab|F\d+|Enter|Space|Home|End|Arrow\w+|Page\w+|Backspace|Delete)|Ctrl\+Shift\+(?:[TNWRBOIJCPDZVA0-9+=-]|Tab|Delete|Arrow\w+))$/;
/** A single letter is typing. A key with Ctrl, or one of the row at the top, is not. */
export const freeKey = (name: string) => !TAKEN.test(name) && (/^F\d+$/.test(name) || /^(?:Ctrl|Alt)\+/.test(name));
