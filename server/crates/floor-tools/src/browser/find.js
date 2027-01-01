(wanted, types) => {
  const seen = (one) => one.getClientRects().length > 0 && getComputedStyle(one).visibility !== "hidden";
  const plain = (text) => (text ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const want = plain(wanted);
  const names = (one) => [one.getAttribute("aria-label"), one.innerText, one.getAttribute("placeholder"), one.getAttribute("title"), one.getAttribute("name"), one.id, ...[...(one.labels ?? [])].map((label) => label.innerText), one.type === "submit" || one.type === "button" ? one.value : ""].map(plain).filter(Boolean);
  const kinds = types ? "input,textarea,[contenteditable=true],[contenteditable='']" : "button,a,input,select,textarea,summary,label,[role],[onclick],[tabindex]";
  const all = [...document.querySelectorAll(kinds)].filter(seen);
  let one = all.find((it) => names(it).includes(want)) ?? all.find((it) => names(it).some((name) => name.includes(want)));
  if (!one) try { one = [...document.querySelectorAll(wanted)].find(seen); } catch { /* Not a selector. */ }
  if (!one) return { found: false, there: all.map((it) => names(it)[0]).filter(Boolean).slice(0, 40) };
  one.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
  if (types) { one.focus(); one.select?.(); }
  const { x, y, width, height } = one.getBoundingClientRect();
  return { found: true, x: x + width / 2, y: y + height / 2 };
}
