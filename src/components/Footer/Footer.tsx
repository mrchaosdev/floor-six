import type { Look } from "@/content/looks";

/** The bottom of the page: links, address and credits. */
export function Footer({ ui }: { ui: Look["ui"] }) {
  return (
    <footer className="footer border-t-[3px] border-[var(--ink)] bg-[var(--t0)] text-white">
      <div className="footer-body grid gap-10 px-5 pt-14 pb-28 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <p className="f6-big max-w-[14ch] text-5xl sm:text-6xl">{ui.foot}</p>
        <nav className="footer-links" aria-label="Footer"><ul className="grid gap-1">{ui.links.map(([id, label]) => <li key={id}><a href={`#${id}`} className="underline-offset-4 hover:underline">{label}</a></li>)}</ul></nav>
        <address className="not-italic">Floor Six, 6 Sample Street<br /><a href="mailto:hello@example.com" className="underline underline-offset-4">hello@example.com</a><br /><span className="mt-3 block text-[var(--t4)]">{ui.made} <a href="https://kenney.nl" className="underline underline-offset-4">Kenney</a>.</span></address>
      </div>
    </footer>
  );
}
