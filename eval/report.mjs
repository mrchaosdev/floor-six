const middle = (all) => { const sorted = all.filter((one) => one != null).sort((a, b) => a - b); return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null; };
const sum = (all) => all.reduce((total, one) => total + (one ?? 0), 0);

/**
 * Where the real share lies when `good` of `all` were right, with 95 percent certainty (Wilson).
 * Twenty jobs are few, and a difference inside of this says nothing.
 */
export function between(good, all) {
  if (!all) return [0, 1];
  const z = 1.96, share = good / all, low = 1 + z * z / all, mid = share + z * z / (2 * all), wide = z * Math.sqrt(share * (1 - share) / all + z * z / (4 * all * all));
  return [Math.max(0, (mid - wide) / low), Math.min(1, (mid + wide) / low)];
}

/** Tables in Markdown. A run that broke because of the server or the network counts neither as right nor as wrong, and is named. */
export function report(rows) {
  const good = rows.filter(({ broken }) => !broken), broken = rows.length - good.length;
  const names = [...new Set(good.map(({ model, coders }) => `${model}, ${coders} writing`))], of = (name) => good.filter(({ model, coders }) => `${model}, ${coders} writing` === name);
  const money = (usd) => (usd == null ? "not known" : `$${usd.toFixed(3)}`), percent = (share) => `${Math.round(share * 100)}%`;
  const line = (what, all) => { const right = all.filter(({ passed }) => passed).length, [low, high] = between(right, all.length); return `| ${what} | ${right} of ${all.length} | ${percent(low)} to ${percent(high)} | ${money(middle(all.map(({ usd }) => usd)))} | ${middle(all.map(({ seconds }) => seconds)) ?? "-"} s | ${sum(all.map(({ back }) => back))} |`; };
  const top = "| | Right | Likely between | Cost, the middle one | Time, the middle one | Sent back |\n|---|---|---|---|---|---|";
  const parts = [top, ...names.map((name) => line(name, of(name)))];
  for (const [size, title] of [["one", "Jobs with one place to work in"], ["many", "Jobs that can be split"]]) if (good.some((row) => row.size === size)) parts.push("", `${title}:`, "", top, ...names.map((name) => line(name, of(name).filter((row) => row.size === size))));
  const tasks = [...new Set(good.map(({ task }) => task))];
  parts.push("", `| Job | ${names.join(" | ")} |`, `|---|${names.map(() => "---|").join("")}`, ...tasks.map((task) => `| ${task} | ${names.map((name) => { const all = of(name).filter((row) => row.task === task); return all.length ? `${all.filter(({ passed }) => passed).length} of ${all.length}` : "-"; }).join(" | ")} |`));
  if (broken) parts.push("", `${broken} more broke off and are not counted.`);
  return parts.join("\n");
}
