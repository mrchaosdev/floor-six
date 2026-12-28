import type { Lang } from "../jobs";

/** What can be read from a request without understanding it: how many, how long, how much and when. */
export type Money = { value: number; sign: "đ" | "$" | "€" | "£" | ""; each: boolean };
export type Facts = {
  /** The request on one line, and the same without accents or capitals. Letter n of one is letter n of the other. */
  raw: string; text: string; lang: Lang;
  people?: number; days?: number; weeks?: number; hours?: number; money?: Money; date?: string; time?: string;
  /** The same date for counting with, when there is no doubt which one is meant. */
  day?: Date;
};

/** Words that mean something else once the accents are gone. */
const LOOKALIKES = /chuyện|chuyển đi|mưa|múa|mùa|tiếc|bàn|bản|bẩn|quần|quân|quận|thủ|thư|thuế/gi;
export const plain = (text: string) => text.replace(/[^\x00-\x7f]/g, (c) => (c === "đ" || c === "Đ" ? "d" : c.normalize("NFD")[0])).toLowerCase().replace(/[^\x00-\x7f]/g, (c) => c[0]);
export const tidy = (ask: string) => ask.normalize("NFC").replace(/\s+/g, " ").trim();
export const bare = (raw: string) => plain(raw.replace(LOOKALIKES, (word) => "_".repeat(word.length)));
export const short = (text: string, max: number) => {
  const line = tidy(text);
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  // Half a pair would show up as a box.
  return `${(cut.includes(" ") && cut.lastIndexOf(" ") > max / 2 ? cut.slice(0, cut.lastIndexOf(" ")) : cut).replace(/[\ud800-\udbff]$/, "")}…`;
};

const VIET = /\b(cho|nguoi|ngay|khong|minh|cua|mot|viet|mua|hoc|tuan|trieu|nha|quan|tiec|sinh nhat|du lich|ke hoach|viec|chuyen|thang|tiem|khach|lich|lam|bao cao|thuyet trinh|chi tieu|ngan sach|tim|chon|tiet kiem|thiet ke|on thi|dang bai)\b/g;
const ENGLISH = /\b(the|for|my|and|with|of|a|our|is|how|plan|make|buy|open|write|find)\b/g;
/** Vietnamese typed without accents is still Vietnamese. */
export const tongue = (ask: string, lang: Lang): Lang => {
  const text = bare(tidy(ask));
  return lang === "vi" || (text.match(VIET)?.length ?? 0) > (text.match(ENGLISH)?.length ?? 0) ? "vi" : "en";
};

const NUMBER = "\\d+(?:[.,]\\d+)*";
const UNITS: Record<string, number> = { mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, eighty: 80 };
const WORD = `(?:${Object.keys(UNITS).join("|")}|muoi (?:lam|tu)|muoi|chuc|tram|hundred)`;
const COUNT = `(?<![\\w.,])(${NUMBER}|${WORD}(?:[ -]${WORD})*)`;
/** “1.500.000”, “1,500” and “1,5” all mean what they say. */
export function numberOf(text: string): number {
  if (/^\d/.test(text)) return /^\d{1,3}([.,]\d{3})+$/.test(text) ? Number(text.replace(/[.,]/g, "")) : /,.*\./.test(text) ? Number(text.replaceAll(",", "")) : Number(text.replace(",", ".")) || 0;
  let [all, now] = [0, 0];
  for (const word of text.split(/[ -]/)) {
    if (word === "tram" || word === "hundred") { all += (now || 1) * 100; now = 0; } else if (word === "muoi" || word === "chuc") now = (now || 1) * 10; else now += UNITS[word] ?? ({ lam: 5, tu: 4 }[word] ?? 0);
  }
  return all + now;
}

const DAY_MONTH = "(?:0?[1-9]|[12]\\d|3[01])/(?:0?[1-9]|1[0-2])(?:/\\d{2,4})?(?![\\d/])";
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const WEEKDAY = "(?:(?:sang |chieu |toi )?(?:thu (?:hai|ba|tu|nam|sau|bay)|chu nhat)(?: tuan (?:nay|sau|toi))?|(?:next |this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day(?: (?:morning|afternoon|evening|night))?)";
const DATES = [
  `${WEEKDAY},? (?:ngay )?${DAY_MONTH}`, `(?<![\\d/])(?!24/7)${DAY_MONTH}`, "ngay \\d{1,2} thang \\d{1,2}(?: nam \\d{4})?", "(?<![\\d/])\\d{4}-\\d{2}-\\d{2}",
  `\\d{1,2}(?:st|nd|rd|th)? (?:of )?${MONTH}(?![a-z])`, `${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?!\\d| people| guests)`, WEEKDAY, "ngay \\d{1,2}(?=$|[,.;])", "cuoi tuan(?: (?:nay|sau|toi))?", "(?:this|next) (?:weekend|week|month)", "ngay mai", "tomorrow",
].map((one) => new RegExp(`\\b${one}(?![a-z])`.replace("\\b(?<!", "(?<!")));
const TIMES = [/\b\d{1,2}(?::\d{2})? ?[ap]m\b/, /\b\d{1,2}(?:h\d{0,2}|:\d{2}| gio(?: ruoi| \d{2})?) ?(?:sang|trua|chieu|toi|dem)\b/, /\b(?:luc|vao|at) (\d{1,2}(?:h\d{0,2}|:\d{2}| gio(?: ruoi| \d{2})?))\b/, /\b\d{1,2}:\d{2}\b/, /\b\d{1,2}h\d{2}\b/, /\b(?:1\d|2[0-3]|[5-9])h\b(?! ?(?:\/|moi|mot|hoc|ngay))/];

function moneyOf(text: string, vi: boolean): Money | undefined {
  const times = (unit = "") => (/^(ty|ti)$/.test(unit) ? 1e9 : /^(tr|trieu|cu|m|million)$/.test(unit) ? 1e6 : /^(k|nghin|ngan|thousand|grand)$/.test(unit) ? 1e3 : 1);
  const found = (hit: RegExpExecArray, value: number, sign: Money["sign"]): Money | undefined => {
    const [before, after] = [text.slice(0, hit.index), text.slice(hit.index + hit[0].length)];
    const each = /^ ?(?:\/|per |moi |mot |cho moi |a )? ?(?:nguoi|person|head|khach|guest)\b|^ ?each\b/.test(after) || /\b(?:moi|mot) (?:nguoi|khach)(?: \w+)? $/.test(before);
    return value > 0 && value < 1e13 ? { value: Math.round(value * 100) / 100, sign, each } : undefined;
  };
  let hit = new RegExp(`([$€£]) ?(${NUMBER}) ?(k|m|million|thousand|grand)?\\b`).exec(text);
  if (hit) return found(hit, numberOf(hit[2]) * times(hit[3]), hit[1] as Money["sign"]);
  hit = new RegExp(`(?<![\\w.,])(${NUMBER}) ?(k|m|million|thousand|grand)? ?(usd|dollars?|bucks|do la|euros?|eur|pounds?|gbp)\\b`).exec(text);
  if (hit) return found(hit, numberOf(hit[1]) * times(hit[2]), /^(e)/.test(hit[3]) ? "€" : /^(p|g)/.test(hit[3]) ? "£" : "$");
  hit = /(?<![\w.,])(\d+) ?(?:tr|trieu)(?: ruoi|(\d)(?!\d)| (\d)(?=$|,(?!\d)|[.;)]| ?\/| (?:mot|moi|hang) ))/.exec(text);
  if (hit) return found(hit, (Number(hit[1]) + (Number(hit[2] ?? hit[3] ?? 5) / 10)) * 1e6, "đ");
  hit = new RegExp(`(?<![\\w.,])(${NUMBER}|${WORD}(?: ${WORD})*) ?(ty|ti(?! vi)|trieu|tr|cu|nghin|ngan(?! sach))\\b`).exec(text);
  if (hit) return found(hit, numberOf(hit[1]) * times(hit[2]), "đ");
  hit = new RegExp(`(?<![\\w.,])(${NUMBER}) ?(k|million)\\b(?! ?(?:run|race|steps|people|users|followers))`).exec(text);
  if (hit) return found(hit, numberOf(hit[1]) * times(hit[2]), vi ? "đ" : "");
  hit = /(?<![\w.,])(\d{4,}|\d{1,3}(?:[.,]\d{3})+) ?(?:d|vnd|dong)\b/.exec(text);
  if (hit) return found(hit, numberOf(hit[1]), "đ");
  hit = new RegExp(`\\b(?:budget|ngan sach|chi phi|earn|income|salary|thu nhap)(?: (?:of|is|la|khoang|about|under|toi da|chi))*:? (${NUMBER})(?! ?(?:%|/|\\d|nguoi|people|ngay|days?|thang|months?|weeks?|tuan|khach|guests))\\b`).exec(text);
  return hit && numberOf(hit[1]) >= 50 ? found(hit, numberOf(hit[1]), "") : undefined;
}

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** The next time this date comes round, unless a year was given. “6/5” is only clear in Vietnamese. */
function dayOf(date: string, vi: boolean, today = new Date()): Date | undefined {
  const text = plain(date);
  const [, d, m, y] = (vi && (/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(text) ?? /(\d{1,2}) thang (\d{1,2})(?: nam (\d{4}))?/.exec(text))) || [];
  const [, before, name, after] = d ? [] : /(\d{1,2})?(?:st|nd|rd|th)? ?(?:of )?\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* ?(\d{1,2})?/.exec(text) ?? [];
  const month = d ? Number(m) - 1 : MONTHS.indexOf(name ?? "");
  const day = Number(d ?? before ?? after);
  if (month < 0 || !day) return;
  const begin = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const at = (year: number) => new Date(year, month, day);
  const found = y ? at(Number(y) < 100 ? 2000 + Number(y) : Number(y)) : at(today.getFullYear()) < begin ? at(today.getFullYear() + 1) : at(today.getFullYear());
  return found.getMonth() === month && found >= begin ? found : undefined;
}

/** `today` is the day it was asked, for a job that is opened again later. */
export function readFacts(ask: string, lang: Lang, today?: Date): Facts {
  // Nobody describes a job in more than this, and the patterns below stay quick.
  const raw = tidy(ask).slice(0, 1200);
  const text = bare(raw);
  const vi = lang === "vi";
  const count = (unit: string, max: number) => {
    const hit = new RegExp(`${COUNT} ?(?:${unit})\\b`).exec(text);
    const value = hit ? Math.round(numberOf(hit[1]) * 10) / 10 : 0;
    return value > 0 && value <= max ? value : undefined;
  };
  const whole = (value?: number) => (value ? Math.max(1, Math.round(value)) : undefined);
  const cut = (patterns: RegExp[]) => {
    for (const pattern of patterns) {
      const hit = pattern.exec(text);
      if (!hit) continue;
      const part = hit[1] ?? hit[0];
      const at = hit.index + hit[0].lastIndexOf(part);
      return raw.slice(at, at + part.length);
    }
  };
  const grown = count("nguoi lon|adults?", 1e5);
  const called = /(\d+) (?:bạn|bé|đứa|cháu)(?!\p{L})/iu.exec(raw);
  const small = count("tre em|tre|em be|children|kids|child", 1e5) ?? (called ? Number(called[1]) || undefined : undefined);
  const WHO = "(?:nguoi|khach|hoc sinh|sinh vien|nhan vien|thanh vien|dong nghiep|people|persons?|guests?|friends|adults|students|pupils|colleagues|employees|members|children|kids|attendees)";
  const nearly = new RegExp(`(?<![\\w.,/])(${NUMBER}) (?!ngay|days?|dem|nights?|tuan|weeks?|thang|months?|trieu|nghin|ngan|gio|hours?)\\w+ ${WHO}\\b`).exec(text);
  const people = grown && small ? grown + small : count(WHO, 1e5) ?? (called ? Number(called[1]) || undefined : undefined) ?? (nearly ? numberOf(nearly[1]) || undefined : undefined)
    ?? (/\b(vo chong|cap doi|couple|my (?:wife|husband|partner|girlfriend|boyfriend) and (?:i|me))\b/.test(text) ? 2 : undefined) ?? (/\b(?:family|party|group|table) of (\w+)/.exec(text)?.slice(1).map((it) => numberOf(it))[0] || undefined)
    ?? (Number(/\bfor (\d{1,3})(?=,|;|$|\.(?!\d))/.exec(text)?.[1]) || undefined);
  const nights = count("dem|nights?", 90);
  const packed = /\b(\d{1,2}) ?n ?\d{1,2} ?d\b/.exec(text);
  const weeks = count("tuan|weeks?", 104) ?? (count("thang|months?", 24) ? count("thang|months?", 24)! * 4 : undefined) ?? (/\b(?:a|one) month\b/.test(text) ? 4 : undefined);
  const days = count("ngay(?! nua)|days?", 366) ?? (packed ? Number(packed[1]) : undefined) ?? (nights ? nights + 1 : undefined);
  const daily = new RegExp(`${COUNT} ?(gio|tieng|h|hours?|hrs?|phut|minutes?|mins?) ?(?:/|moi|mot|a|per|every|each)? ?(?:ngay|day)\\b`).exec(text) ?? new RegExp(`\\b(?:moi|mot) ngay (?:hoc |ranh |duoc )?(${NUMBER}|${WORD}) ?(gio|tieng|h|phut)\\b`).exec(text);
  const hours = daily ? numberOf(daily[1]) / (/^(phut|min)/.test(daily[2]) ? 60 : 1) : undefined;
  const date = cut(DATES);
  return {
    raw, text, lang, people: whole(people), weeks: whole(weeks), days: whole(days), hours: hours && hours >= 0.25 && hours <= 12 ? hours : undefined,
    money: moneyOf(text, vi), date, day: date ? dayOf(date, vi, today) : undefined, time: cut(TIMES),
  };
}

const STOP = /\s*(?:\b(?:cho|voi|trong|vao|luc|cung|bang|tu|khoang|duoi|tren|hon|cua|de|nhe|nha|gia|tam|toi da|o|di|tai|ngan sach|tiet kiem|sap toi|cuoi|hom|dip|for|with|in|on|at|from|under|by|around|before|next|this|about|during|and|please|within|that|which|using|to|up|budget|as|website|web|von)\b|[\d,.;:!?$€£()<>{}[\]"“”\n/]|$)/;
/** The request up to a word, for reading a name without what is said after it: “trà sữa [gần trường]”. */
export function before(facts: Facts, word: RegExp): Facts {
  const at = facts.text.search(word);
  return at < 0 ? facts : { ...facts, raw: facts.raw.slice(0, at), text: facts.text.slice(0, at) };
}
/** What comes after a word, up to where something else starts: “đi [Đà Lạt] 3 ngày”. */
export function after(facts: Facts, word: RegExp, not?: RegExp, max = 5): string {
  for (const hit of facts.text.matchAll(new RegExp(word.source, "g"))) {
    const at = hit.index + hit[0].length;
    const rest = facts.text.slice(at).replace(/^ (?:a |an |the |my |our |mot |cai |chiec )*/, (skipped) => "\u0000".repeat(skipped.length));
    const lead = /^\u0000*/.exec(rest)![0].length;
    if (!lead) continue;
    const end = STOP.exec(rest.slice(lead))!.index;
    const found = facts.raw.slice(at + lead, at + lead + end).trim();
    if (found && found.length <= 48 && found.split(" ").length <= max && !not?.test(plain(found))) return found;
  }
  return "";
}
