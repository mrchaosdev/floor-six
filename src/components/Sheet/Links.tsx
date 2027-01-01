/** Addresses in a text, to press. What you see is where it goes, so nothing can hide behind a friendly name. */
export function Links({ children }: { children: string }) {
  if (!/https?:\/\//i.test(children)) return children;
  return children.split(/(https?:\/\/[^\s<>"'“”]*[^\s<>"'“”.,;:!?)\]])/i).map((piece, i) => (i % 2 ? <a key={i} href={piece} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 [overflow-wrap:anywhere] hover:no-underline">{piece}</a> : piece));
}
