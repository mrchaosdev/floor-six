/** Where the words from the help page turn up in a text. “Câu lệnh” is what the page calls a prompt in Vietnamese. */
const FORMS: [RegExp, string][] = [[/^agents?$/i, "Agent"], [/^models?$/i, "Model"], [/^prompts?$|^câu lệnh$/i, "Prompt"], [/^tokens?$/i, "Token"], [/^APIs?$/, "API"], [/^keys?$/i, "Key"]];
const ANY = /(?<![\p{L}\d-])(agents?|models?|prompts?|câu lệnh|tokens?|APIs?|keys?)(?![\p{L}\d-])/giu;

/** The text in pieces. Only the first time a word comes up it gets its meaning, or the page would be full of dots. */
export function wordsIn(text: string): { text: string; word?: string }[] {
  const seen = new Set<string>();
  const pieces: { text: string; word?: string }[] = [];
  let from = 0;
  for (const hit of text.matchAll(ANY)) {
    const word = FORMS.find(([form]) => form.test(hit[0]))?.[1];
    if (!word || seen.has(word)) continue;
    seen.add(word);
    if (hit.index > from) pieces.push({ text: text.slice(from, hit.index) });
    pieces.push({ text: hit[0], word });
    from = hit.index + hit[0].length;
  }
  if (from < text.length) pieces.push({ text: text.slice(from) });
  return pieces;
}
