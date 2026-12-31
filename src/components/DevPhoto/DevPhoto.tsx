import { useEffect, useRef, useState } from "react";
import { Check, Clapperboard, ClipboardCopy, Download } from "lucide-react";
import { CLIP } from "@/dev/clip";
import { filmOf } from "@/dev/film";
import { bragOf } from "@/dev/brag";
import { money, useDesk } from "@/dev/desk";
import { faceOf, inkOf } from "@/dev/faces";
import { outfitOf } from "@/dev/clothes";
import { settings } from "@/dev/settings";
import type { Book } from "@/dev/store";
import { dressDev } from "@/scene/night";
import { SHEETS } from "@/scene/world";
import { HIGH, WIDE, drawClip, drawPhoto, type Photo } from "./draw";
import { canRecord, record } from "./record";

const load = (src: string) => new Promise<HTMLImageElement>((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = fail; image.src = src; });

/** A picture or a short clip of a finished job to show to others. It is seen here first, as a whole, and goes nowhere by itself. */
export function DevPhoto({ book, onClose }: { book: Book; onClose: () => void }) {
  const { words, lang, demo, say: speak } = useDesk();
  const { photo: say } = words;
  const box = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  const [copied, setCopied] = useState(false);
  /** Whether the clip is being made. It plays here meanwhile. */
  const [films, setFilms] = useState(false);
  const art = useRef<{ city: HTMLImageElement; photo: Photo } | null>(null);
  const stop = useRef(new AbortController());
  useEffect(() => { const now = stop.current = new AbortController(); return () => now.abort(); }, []);
  useEffect(() => { box.current?.showModal(); }, []);
  useEffect(() => {
    let live = true;
    const fonts = ["700 104px Handjet", "500 20px 'Bai Jamjuree'", "600 20px 'Bai Jamjuree'"].map((font) => document.fonts.load(font, "ăẵ1a").catch(() => []));
    void Promise.all([load(SHEETS.city), ...fonts]).then(([city]) => {
      const ink = canvas.current?.getContext("2d");
      if (!live || !ink) return;
      const brag = bragOf(book);
      const photo = { brag, say, demo, price: money(brag.usd, lang), hands: book.agents.map((agent) => ({ id: agent.id, name: agent.name, face: faceOf(agent), ink: inkOf(agent), outfit: outfitOf(settings(), agent.id) })) };
      art.current = { city, photo };
      drawPhoto(ink, city, photo);
      setDone(true);
    }, () => { if (live) speak(say.failed); });
    return () => { live = false; };
  }, [book, say, demo, lang, speak]);

  const picture = () => new Promise<Blob>((go, fail) => canvas.current!.toBlob((blob) => (blob ? go(blob) : fail(new Error("no picture"))), "image/png"));
  // Safari only takes a promise that is there before the first pause.
  const copy = () => void (async () => navigator.clipboard.write([new ClipboardItem({ "image/png": picture() })]))().then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => speak(say.noCopy));
  const keep = (file: Blob, name: string) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  const save = async () => keep(await picture(), "3am.png");
  const clip = async () => {
    const ink = canvas.current?.getContext("2d"), here = art.current, { signal } = stop.current;
    if (!ink || !here) return;
    const film = filmOf(book), dev = dressDev(here.city);
    setFilms(true);
    try {
      const made = await record(ink.canvas, CLIP, (ms) => drawClip(ink, here.city, dev, film, here.photo, ms), signal);
      if (made) keep(made.file, `3am.${made.end}`);
    } catch { if (!signal.aborted) speak(say.noClip); }
    if (!signal.aborted) { drawPhoto(ink, here.city, here.photo); setFilms(false); }
  };
  return (
    <dialog ref={box} aria-label={say.title} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} className="dev-photo m-auto w-[min(56rem,calc(100vw/var(--zoom)-1.5rem))] border border-[var(--t3)] bg-[var(--t0)] text-[var(--t4)] shadow-2xl backdrop:bg-black/60">
      <div className="dev-photo-box grid gap-3 p-3">
        <canvas ref={canvas} width={WIDE} height={HIGH} role="img" aria-label={say.label} className="w-full bg-[#0d1230]" />
        <div className="dev-photo-keys flex flex-wrap items-center gap-2">
          <p role="status" className="mr-auto min-w-48 flex-1">{films ? say.films : say.what}</p>
          <button type="button" onClick={onClose} className="soft">{say.close}</button>
          <button type="button" disabled={!done || films} onClick={copy} className="soft">{copied ? <Check size={13} aria-hidden /> : <ClipboardCopy size={13} aria-hidden />}{copied ? say.copied : say.copy}</button>
          {canRecord() ? <button type="button" disabled={!done || films} onClick={() => void clip()} className="soft"><Clapperboard size={13} aria-hidden />{say.clip}</button> : null}
          <button type="button" autoFocus disabled={!done || films} onClick={() => void save()} className="key"><Download size={14} aria-hidden />{say.save}</button>
        </div>
      </div>
    </dialog>
  );
}
