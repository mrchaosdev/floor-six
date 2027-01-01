import { useEffect, useRef, useState } from "react";

/** Only what is used here: TypeScript does not know it, because no standard has it yet. */
type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Ears = {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((event: Heard) => void) | null; onerror: ((event: { error: string }) => void) | null; onend: (() => void) | null;
};
type Trouble = "blocked" | "silent" | "line" | "other";
const TROUBLE: Record<string, Trouble> = { "not-allowed": "blocked", "service-not-allowed": "blocked", "no-speech": "silent", "audio-capture": "other", network: "line" };

const ears = () => {
  const { SpeechRecognition, webkitSpeechRecognition } = globalThis as { SpeechRecognition?: new () => Ears; webkitSpeechRecognition?: new () => Ears };
  return SpeechRecognition ?? webkitSpeechRecognition;
};
/** Firefox has nothing to listen with. */
export const canListen = () => Boolean(ears());

/** What was there, and behind it what was said. */
export const join = (before: string, said: string) => {
  const words = said.replace(/\s+/g, " ").trim();
  return !words ? before : !before || /\s$/.test(before) ? before + words : `${before} ${words}`;
};

/** Writes what you say behind the words of a box. As soon as somebody types or sends, it stops listening. */
export function useVoice(lang: "vi" | "en", value: string, onChange: (text: string) => void) {
  const [on, setOn] = useState(false);
  /** Words came, so the box itself shows that it works. */
  const [heard, setHeard] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const now = useRef<{ ears: Ears; ours: Set<string> } | null>(null);
  const change = useRef(onChange);
  change.current = onChange;
  const end = () => {
    const old = now.current;
    now.current = null;
    setOn(false);
    if (old) { old.ears.onresult = old.ears.onerror = old.ears.onend = null; old.ears.abort(); }
  };
  useEffect(() => { if (now.current && !now.current.ours.has(value)) end(); }, [value]);
  useEffect(() => end, []);
  const start = () => {
    const Ears = ears();
    if (!Ears) return;
    const mine = { ears: new Ears(), ours: new Set([value]) };
    const { ears: listen } = mine;
    listen.lang = lang === "vi" ? "vi-VN" : "en-US";
    listen.interimResults = true;
    // Android repeats itself when it goes on by itself.
    listen.continuous = !/android/i.test(navigator.userAgent);
    listen.onresult = ({ results }) => {
      const text = join(value, Array.from(results, (one) => one[0].transcript).join(" "));
      mine.ours.add(text);
      setHeard(true);
      change.current(text);
    };
    listen.onerror = ({ error }) => { if (error !== "aborted") setTrouble(TROUBLE[error] ?? "other"); };
    listen.onend = () => { if (now.current === mine) { now.current = null; setOn(false); } };
    setTrouble(null);
    setHeard(false);
    now.current = mine;
    try { listen.start(); setOn(true); } catch { now.current = null; setTrouble("other"); }
  };
  // `stop` still brings the last words, unlike `end`.
  return { on, heard, trouble, press: () => (on ? now.current?.ears.stop() : start()) };
}
