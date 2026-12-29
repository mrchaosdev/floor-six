/** What is being typed behind an `@`, up to the cursor. An address such as an@home.vn is none. */
export function mentionAt(text: string, at: number): { from: number; name: string } | null {
  const [, name] = text.slice(0, at).match(/(?:^|[\s(])@([^\s@]*)$/) ?? [];
  return name === undefined ? null : { from: at - name.length - 1, name };
}
