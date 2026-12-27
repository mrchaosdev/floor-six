import { plain, readFacts, short } from "../library/facts";
import type { Finished } from "../past";
import { originOf } from "./xml";

/** `minute` counts from midnight of that day. Without it the whole day is meant. */
export type Dated = { day: Date; minute?: number; days?: number; what: string };

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const DAY = 864e5;
/** “18h30”, “7 giờ rưỡi tối”, “6:30 pm” as minutes after midnight. */
export function minuteOf(time: string): number | undefined {
  const text = plain(time);
  const hit = /(\d{1,2})(?: ?(?:h|:|gio) ?(\d{2}|ruoi)?)?/.exec(text);
  if (!hit) return;
  let hour = Number(hit[1]);
  // “10 giờ đêm” is late, “1 giờ đêm” is early and “12 giờ đêm” is midnight.
  const night = /\bdem\b/.test(text);
  const late = /pm\b|chieu|toi/.test(text) || (/trua/.test(text) && hour < 10) || (night && hour > 5);
  if (late && hour < 12) hour += 12;
  if ((/am\b|sang/.test(text) || night) && hour === 12) hour = 0;
  const minute = hit[2] === "ruoi" ? 30 : Number(hit[2] ?? 0);
  return hour < 24 && minute < 60 ? hour * 60 + minute : undefined;
}
/** “Trước 3 giờ” is −180, “+1 giờ 15” is 75. */
function away(when: string): number | undefined {
  const text = plain(when);
  const sign = /\btruoc\b|\bbefore\b/.test(text) ? -1 : /^\+|\bsau\b|\bafter\b|\bin\b|\blater\b/.test(text) ? 1 : 0;
  const hours = /(\d+) ?(?:gio|h|hours?)\b(?: ?(\d+))?/.exec(text);
  const minutes = /(\d+) ?(?:phut|min(?:ute)?s?)\b/.exec(text);
  return sign && (hours || minutes) ? sign * (hours ? Number(hours[1]) * 60 + Number(hours[2] ?? 0) : Number(minutes![1])) : undefined;
}
/** “(13/3)” or “(4 May)”, in the year that is closest to the day itself. */
function dateIn(when: string, near: Date): Date | undefined {
  const hit = /\((\d{1,2})(?:\/(\d{1,2})| ([A-Za-z]{3,}))\)/.exec(when);
  if (!hit) return;
  const month = hit[2] ? Number(hit[2]) - 1 : MONTHS.indexOf(hit[3].slice(0, 3).toLowerCase());
  const all = [-1, 0, 1].map((more) => new Date(near.getFullYear() + more, month, Number(hit[1]))).filter((day) => day.getMonth() === month);
  return all.sort((a, b) => Math.abs(+a - +near) - Math.abs(+b - +near))[0];
}

/** Everything in a result that has a date: the day itself, and what is counted from it. Empty when nobody said which day. */
export function datesOf(job: Finished): Dated[] {
  const { day, time, days, text } = readFacts(job.ask, job.lang, new Date(job.at));
  if (!day) return [];
  const start = time ? minuteOf(time) : undefined;
  const away_ = /\b(?:du lich|trip|travel|vacation|holiday)\b|\bdi \w+/.test(text) && days && days < 60 ? days : undefined;
  const found: Dated[] = [{ day, minute: away_ ? undefined : start, days: away_, what: short(job.ask, 90) }];
  for (const { output } of job.parts) {
    if (output.type !== "table" || !/^(?:Khi nào|When|Lúc)$/.test(output.columns[0])) continue;
    for (const [when, what] of output.rows) {
      if (!what || what === "…") continue;
      const date = dateIn(when, day);
      const from = date || start === undefined ? undefined : away(when);
      if (date) found.push({ day: date, what });
      else if (from !== undefined) found.push({ day, minute: start! + from, what });
    }
  }
  return found;
}

const two = (n: number) => String(n).padStart(2, "0");
const date = (at: Date) => `${at.getFullYear()}${two(at.getMonth() + 1)}${two(at.getDate())}`;
/** The clock in Vietnam is always 7 hours ahead of UTC, so a time in UTC is right in every calendar. Other requests keep the time of whoever opens them. */
function clock(day: Date, minute: number, vi: boolean) {
  const at = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate(), 0, minute - (vi ? 420 : 0)));
  return `${at.getUTCFullYear()}${two(at.getUTCMonth() + 1)}${two(at.getUTCDate())}T${two(at.getUTCHours())}${two(at.getUTCMinutes())}00${vi ? "Z" : ""}`;
}
const safe = (text: string) => text.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").replace(/[\\;,]/g, "\\$&").replaceAll("\n", "\\n");
/** No line may be longer than 75 bytes. The rest goes on the next one, after a space. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  let out = "";
  let size = 0;
  for (const letter of line) {
    const more = bytes.encode(letter).length;
    if (size + more > 74) { out += "\r\n "; size = 1; }
    out += letter;
    size += more;
  }
  return out;
}

/** The dated things of a result as a calendar file. */
export function toIcs(job: Finished): Uint8Array {
  const vi = job.lang === "vi";
  const stamp = `${new Date(job.at).toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
  const note = safe(`${short(job.ask, 200)}\n${originOf(job)}`);
  const events = datesOf(job).flatMap(({ day, minute, days = 1, what }, i) => ["BEGIN:VEVENT", `UID:${job.at}-${i}@floor-six`, `DTSTAMP:${stamp}`,
    ...(minute === undefined ? [`DTSTART;VALUE=DATE:${date(day)}`, `DTEND;VALUE=DATE:${date(new Date(+day + days * DAY + DAY / 4))}`] : [`DTSTART:${clock(day, minute, vi)}`, `DURATION:PT30M`]),
    `SUMMARY:${safe(what)}`, `DESCRIPTION:${note}`, "END:VEVENT"]);
  return new TextEncoder().encode(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Floor Six//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", ...events, "END:VCALENDAR", ""].map(fold).join("\r\n"));
}
