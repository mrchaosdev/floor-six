/** What every chat takes comes first. */
const KINDS = [["video/mp4;codecs=avc1.640028", "mp4"], ["video/mp4", "mp4"], ["video/webm;codecs=vp9", "webm"], ["video/webm", "webm"]] as const;
const kind = () => KINDS.find(([type]) => MediaRecorder.isTypeSupported(type));
export const canRecord = () => typeof MediaRecorder === "function" && "captureStream" in HTMLCanvasElement.prototype && kind() !== undefined;

/** Pictures in a second. */
const RATE = 30;
/** Films a canvas for `length` milliseconds while `draw` paints it. Nothing when somebody went away meanwhile. */
export async function record(canvas: HTMLCanvasElement, length: number, draw: (ms: number) => void, signal: AbortSignal): Promise<{ file: Blob; end: string } | null> {
  const [type, end] = kind()!, pieces: Blob[] = [];
  draw(0);
  const stream = canvas.captureStream(RATE);
  const tape = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6_000_000 });
  tape.ondataavailable = ({ data }) => { if (data.size) pieces.push(data); };
  const ended = new Promise<void>((done, fail) => { tape.onstop = () => done(); tape.onerror = () => fail(new Error("no clip")); });
  try {
    tape.start();
    // The clock of the clip only goes on while it is drawn, so a window behind another one leaves no gap in it.
    await new Promise<void>((done, fail) => {
      let ms = 0, last = performance.now();
      const next = (now: number) => {
        if (signal.aborted) return done();
        ms += Math.min(100, Math.max(0, now - last));
        last = now;
        try { draw(Math.min(ms, length)); } catch (error) { return fail(error); }
        if (ms < length) requestAnimationFrame(next); else setTimeout(done, 200);
      };
      requestAnimationFrame(next);
    });
  } finally {
    if (tape.state !== "inactive") tape.stop();
    for (const track of stream.getTracks()) track.stop();
  }
  await ended;
  return signal.aborted ? null : { file: new Blob(pieces, { type: type.split(";")[0] }), end };
}
