import type { Director } from "./director";

/**
 * Browsers stop drawing a tab nobody looks at, and the office runs on the drawing. Real agents should not stop with it,
 * so while the tab is hidden the missed time is made up in small steps. The scripted demo just waits for you.
 */
export function keepTime(director: Director): () => void {
  let last = performance.now();
  let catching = false;
  const timer = setInterval(async () => {
    const now = performance.now();
    // Browsers may wake a hidden tab only once a minute.
    let missed = Math.min(90, (now - last) / 1000);
    if (catching) return;
    last = now;
    if (!document.hidden || !director.view.live) return;
    catching = true;
    for (; missed > 0 && document.hidden; missed -= 0.1) {
      director.tick(Math.min(0.1, missed));
      // Whoever just finished walking gets to start the next thing before the clock moves on.
      await breathe();
    }
    catching = false;
  }, 1000);
  return () => clearInterval(timer);
}

/** A turn of the event loop. Timers are slowed down in hidden tabs, messages are not. */
const breathe = () => new Promise<void>((go) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); go(); };
  port2.postMessage(0);
});
