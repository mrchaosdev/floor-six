import type { Look } from "@/content/looks";
import { to } from "@/lib/address";

/** The bottom of every page: the pages again, the address and the credits. Low, because the bar at the top is always there. */
export function Footer({ ui }: { ui: Look["ui"] }) {
  return (
    <footer className="footer border-t-[3px] border-[var(--ink)] bg-[var(--t0)] text-white">
      <div className="footer-body flex flex-wrap items-center gap-x-12 gap-y-4 px-5 py-6 sm:px-8">
        <p className="f6-big text-3xl">{ui.foot}</p>
        <nav className="footer-links" aria-label="Footer"><ul className="flex flex-wrap gap-x-6">{ui.links.map(([id, label]) => <li key={id}><a href={to(id)} className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{label}</a></li>)}</ul></nav>
        <address className="text-base text-[var(--t4)] not-italic min-[90rem]:ml-auto min-[90rem]:text-right">Floor Six, 6 Sample Street, <a href="mailto:hello@example.com" className="underline underline-offset-4">hello@example.com</a><br />{ui.made} <a href="https://kenney.nl" className="underline underline-offset-4">Kenney</a>.</address>
      </div>
    </footer>
  );
}
