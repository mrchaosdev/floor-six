() => {
  const wide = document.documentElement;
  return {
    title: document.title,
    path: location.pathname + location.search + location.hash,
    text: (document.body?.innerText ?? "").slice(0, 20000),
    over: Math.max(0, wide.scrollWidth - wide.clientWidth),
    tall: wide.scrollHeight,
    broken: [...document.images].filter((one) => one.complete && !one.naturalWidth).map((one) => one.getAttribute("src") ?? "").slice(0, 10),
  };
}
