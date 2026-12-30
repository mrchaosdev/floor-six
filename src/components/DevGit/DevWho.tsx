import type { DevWords } from "@/content/dev";
import type { GitWho } from "@/dev/wire";

/** The first commit on a new computer: git wants a name and an address, and nobody has to type a command for it. */
export function DevWho({ words, busy, onDone, onCancel }: { words: DevWords; busy: boolean; onDone: (who: GitWho) => void; onCancel: () => void }) {
  const { who: say } = words.git;
  return (
    <form
      aria-label={say.title} onKeyDown={(event) => { if (event.key === "Escape") onCancel(); }}
      onSubmit={(event) => { event.preventDefault(); const given = new FormData(event.currentTarget); onDone({ name: String(given.get("name")).trim(), email: String(given.get("email")).trim(), everywhere: given.has("everywhere") }); }}
      className="dev-who mx-3 mb-2 grid flex-none gap-2 border border-[var(--sun)] bg-[var(--t1)] p-2.5"
    >
      <h3 className="font-semibold text-white">{say.title}</h3>
      <p className="text-[12px]">{say.what}</p>
      <label className="grid gap-0.5 text-[12px]">{say.name}<input name="name" autoFocus required pattern=".*\S.*" autoComplete="name" className="field w-full" /></label>
      <label className="grid gap-0.5 text-[12px]">{say.email}<input name="email" type="email" required autoComplete="email" className="field w-full" /></label>
      <label className="flex items-center gap-1.5 text-[12px]"><input name="everywhere" type="checkbox" defaultChecked className="accent-[var(--sun)]" />{say.everywhere}</label>
      <div className="dev-who-keys flex gap-2"><button type="submit" disabled={busy} className="key">{say.go}</button><button type="button" onClick={onCancel} className="soft">{words.middle.cancel}</button></div>
    </form>
  );
}
