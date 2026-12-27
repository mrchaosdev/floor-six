const PAINT = "first-contentful-paint";
/** When the first thing is on the screen. Whatever can wait, waits for this. A browser that does not tell gets a moment. */
export const painted = () => new Promise<void>((go) => {
  if (performance.getEntriesByName(PAINT).length) return go();
  setTimeout(go, 1500);
  try { new PerformanceObserver((list, watch) => { if (list.getEntriesByName(PAINT).length) { watch.disconnect(); go(); } }).observe({ type: "paint", buffered: true }); } catch { /* The moment it is. */ }
});
