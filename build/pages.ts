import type { Plugin } from "vite";
import { examples } from "../src/content/examples";
import { JOB_PLACES, jobAddress, otherTongue } from "../src/content/job-addresses";
import { aboutJob } from "../src/content/job-pages";
import { PAGES, aboutPage, addressOf } from "../src/content/pages";
import type { Lang } from "../src/team/jobs";
import { fromLibrary } from "../src/team/library";
import { person } from "../src/team/staff";
import { painter, type Preview } from "./previews";

export const SITE = "https://mrchaosdev.github.io/floor-six/";
const ALT: Record<Lang, (title: string) => string> = { en: (title) => `${title}, with the team of Floor Six`, vi: (title) => `${title}, cùng đội Floor Six` };

type File = { address: string; lang: Lang; /** In the tab. */ tab: string; title: string; about: string; /** Null for the first page, which has a picture of its own in index.html. */ image: string | null; parts?: Preview["parts"]; /** The same page in the other language. */ twin?: { lang: Lang; address: string } };

/** Everything that gets a file of its own. */
export function everyFile(): File[] {
  const pages = PAGES.map((page): File => {
    const { title, about } = aboutPage(page, "en");
    return { address: addressOf(page, ""), lang: "en", tab: title, title: title.replace(" | Floor Six", ""), about, image: page === "work" ? null : `images/previews/${page}.png` };
  });
  const jobs = JOB_PLACES.map((place): File => {
    const { title, about, tab } = aboutJob(place);
    const address = jobAddress(place, "");
    const ask = examples(place.lang).flat().find(([kind]) => kind === place.kind)?.[1];
    const parts = place.kind && ask ? fromLibrary(place.kind, ask, place.lang).tasks.map(({ who, title: part }) => ({ who, name: person(who).name, row: person(who).row, title: part })) : undefined;
    const twin = otherTongue(place);
    return { address, lang: place.lang, tab, title, about, image: `images/previews/${address.slice(0, -1).replace("/", "-")}.png`, parts, twin: { lang: twin.lang, address: jobAddress(twin, "") } };
  });
  return [...pages, ...jobs];
}

const safe = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The first page, dressed as another one. Throws when index.html no longer has what is replaced here. */
export function dress(html: string, { address, lang, tab, title, about, image, twin }: File): string {
  const put = (page: string, what: RegExp, value: string) => {
    if (!what.test(page)) throw Error(`index.html has nothing like ${what}`);
    return page.replace(what, (_, before: string, after: string) => before + safe(value) + after);
  };
  let page = put(html, /(<html lang=")[^"]*(")/, lang);
  page = put(page, /(<title>)[^<]*(<)/, tab);
  page = put(page, /(name="description" content=")[^"]*(")/, about);
  page = put(page, /(rel="canonical" href=")[^"]*(")/, SITE + address);
  page = put(page, /(property="og:url" content=")[^"]*(")/, SITE + address);
  page = put(page, /(property="og:title" content=")[^"]*(")/, tab);
  page = put(page, /(property="og:description" content=")[^"]*(")/, about);
  if (image) page = put(page, /(property="og:image" content=")[^"]*(")/, SITE + image);
  if (image) page = put(page, /(property="og:image:alt" content=")[^"]*(")/, ALT[lang](title));
  if (twin) page = page.replace("</head>", `${[{ lang, address }, twin].map((one) => `  <link rel="alternate" hreflang="${one.lang}" href="${SITE}${one.address}" />\n  `).join("")}</head>`);
  return page;
}

export const sitemap = (files: File[]) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${files.map(({ address }) => `  <url><loc>${SITE}${address}</loc></url>\n`).join("")}</urlset>\n`;

/** One file for each page, so its address also works when it is opened directly, and shows its own title and picture when it is sent. */
export function everyPage(): Plugin {
  let root = ".";
  /** The program people install at home. Nobody sends links to it, so it goes without the pictures and the sitemap. */
  let home = false;
  return {
    name: "floor-six-pages",
    apply: "build",
    enforce: "post",
    configResolved(config) { root = config.root; home = /(^|[\\/])app[\\/]page$/.test(config.build.outDir); },
    generateBundle: {
      order: "post",
      async handler(_, bundle) {
        const first = bundle["index.html"];
        if (first?.type !== "asset") return;
        const html = String(first.source);
        const files = everyFile();
        const paint = home ? null : await painter(root);
        for (const file of files) {
          if (file.address) this.emitFile({ type: "asset", fileName: `${file.address}index.html`, source: dress(html, file) });
          if (paint && file.image) this.emitFile({ type: "asset", fileName: file.image, source: paint(file) });
        }
        if (!home) this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap(files) });
        // What a static host shows for an address that is not there: the page itself, which goes to the start.
        this.emitFile({ type: "asset", fileName: "404.html", source: html });
      },
    },
  };
}
