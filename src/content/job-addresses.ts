import type { Lang } from "../team/jobs";
import type { LibraryKind } from "../team/library/match";

/** Every ready-made job has a page in both languages, with an address people can read out loud. */
const NAMES: Record<LibraryKind, Record<Lang, string>> = {
  study: { vi: "on-thi", en: "study-plan" }, read: { vi: "doc-sach", en: "reading-plan" }, report: { vi: "thuyet-trinh", en: "presentation" }, school: { vi: "hop-phu-huynh", en: "parents-meeting" },
  menu: { vi: "len-thuc-don", en: "weekly-menu" }, rent: { vi: "thue-nha", en: "rent-a-home" }, move: { vi: "chuyen-nha", en: "moving-house" }, repair: { vi: "sua-nha", en: "home-renovation" },
  budget: { vi: "chia-tien-luong", en: "monthly-budget" }, debt: { vi: "tra-no", en: "pay-off-debt" }, health: { vi: "kham-suc-khoe", en: "health-check" }, buy: { vi: "mua-laptop", en: "buy-a-laptop" },
  shop: { vi: "mo-quan-ca-phe", en: "open-a-coffee-shop" }, social: { vi: "lich-dang-bai", en: "social-media-calendar" }, website: { vi: "lam-website", en: "small-website" }, sell: { vi: "ban-do-cu", en: "sell-used-things" },
  cv: { vi: "xin-viec", en: "find-a-job" }, letter: { vi: "viet-email-kho", en: "difficult-email" }, quotes: { vi: "so-sanh-bao-gia", en: "compare-quotes" }, hire: { vi: "tuyen-nhan-vien", en: "hire-staff" }, event: { vi: "team-building", en: "team-building" },
  party: { vi: "to-chuc-sinh-nhat", en: "birthday-party" }, trip: { vi: "len-lich-du-lich", en: "trip-plan" }, tet: { vi: "mua-qua-tet", en: "tet-gifts" }, baby: { vi: "don-em-be", en: "prepare-for-a-baby" },
};
/** How many ready-made jobs there are, for every text that says so. */
export const JOBS = Object.keys(NAMES).length;
const FOLDER: Record<Lang, string> = { vi: "viec/", en: "jobs/" };

/** The page of one job, or of the whole list when `kind` is null. There is one object for each, so they can be compared. */
export type JobPlace = { readonly lang: Lang; readonly kind: LibraryKind | null };
export const JOB_PLACES: readonly JobPlace[] = (["vi", "en"] as const).flatMap((lang) => [null, ...(Object.keys(NAMES) as LibraryKind[])].map((kind) => ({ lang, kind })));
export const jobPlace = (kind: LibraryKind | null, lang: Lang) => JOB_PLACES.find((place) => place.kind === kind && place.lang === lang)!;
export const jobAddress = ({ kind, lang }: JobPlace, base: string) => `${base}${FOLDER[lang]}${kind ? `${NAMES[kind][lang]}/` : ""}`;
/** The same page in the other language. */
export const otherTongue = ({ kind, lang }: JobPlace) => jobPlace(kind, lang === "vi" ? "en" : "vi");
