import { useCallback, useEffect, useState } from "react";
import type { Link } from "./client";
import type { Makers, OwnModel, PutKey, PutOwn } from "./wire";

/** Which makers of models are connected. Nothing until it is known, or when this server has no jobs. */
export type MakersDesk = {
  makers: Makers | null;
  /** Each of them throws what the server says against it. */
  putClaude(key: PutKey): Promise<void>;
  putOwn(own: PutOwn): Promise<void>;
  drop(which: "claude" | "own"): Promise<void>;
};

/** Whether an agent has anybody to ask. */
export const isConnected = (makers: Makers) => makers.script || makers.claude !== "none" || Boolean(makers.own?.ready);

export function useMakers(link: Link, onChange?: () => void): MakersDesk {
  const [makers, setMakers] = useState<Makers | null>(null);
  useEffect(() => { let here = true; link.call<Makers>("GET", "/makers").then((now) => { if (here) setMakers(now); }, () => {}); return () => { here = false; }; }, [link]);
  const send = useCallback(async (method: string, path: string, body?: unknown) => { setMakers(await link.call<Makers>(method, path, body)); onChange?.(); }, [link, onChange]);
  return { makers, putClaude: (key) => send("PUT", "/makers/claude", key), putOwn: (own) => send("PUT", "/makers/own", own), drop: (which) => send("DELETE", `/makers/${which}`) };
}

/** A model as it is typed: a price is text until it is sent. */
export type Row = { name: string; input: string; output: string; cached: string };
export const rowOf = ({ name, price }: OwnModel): Row => ({ name, input: price ? String(price.input) : "", output: price ? String(price.output) : "", cached: price ? String(price.cached) : "" });
const number = (text: string) => (text.trim() === "" ? null : Number(text.trim().replace(",", ".")));
const good = (n: number | null): n is number => n !== null && Number.isFinite(n) && n >= 0;
/** Half a price is a mistake, and none at all means that nobody knows it. What is read again costs as much as the first time when nobody says otherwise. */
export function modelOf({ name, input, output, cached }: Row): OwnModel | null {
  const [i, o, c] = [input, output, cached].map(number);
  if (i === null && o === null && c === null) return { name, price: null };
  return good(i) && good(o) && (c === null || good(c)) ? { name, price: { input: i, output: o, cached: c ?? i } } : null;
}
