import { useEffect, useRef } from "react";
import { useDesk } from "@/dev/desk";
import { useSettings } from "@/dev/settings";
import { openAsks, waitsFor } from "@/dev/store";
import type { Book } from "@/dev/store";

/** What is worth a word of somebody who is not looking: something waits, is done, or went wrong. */
const newsOf = (books: Book[]) => new Map(books.flatMap((book): [string, { book: Book; what: "approval" | "ready" | "failed" | "ask"; more: string }][] => {
  const { job } = book;
  const state = job.state === "approval" || job.state === "ready" || job.state === "failed" ? [[`${job.id} ${job.state}`, { book, what: job.state, more: job.text }] as [string, { book: Book; what: "approval" | "ready" | "failed"; more: string }]] : [];
  return [...state, ...openAsks(book).map((ask): [string, { book: Book; what: "ask"; more: string }] => [`${job.id} ${ask.id}`, { book, what: "ask", more: ask.command }])];
}));

/** Tells when it is your turn: in the title of the tab always, and through the computer when you asked for that and look at something else. */
export function DevAlert({ jobs }: { jobs: Book[] }) {
  const { words, project, chooseJob, goTo } = useDesk();
  const { alerts: say } = words;
  const { notify, news: wanted } = useSettings();
  const known = useRef<Set<string> | null>(null);
  const waiting = jobs.reduce((sum, book) => sum + waitsFor(book), 0);
  useEffect(() => {
    const news = newsOf(jobs);
    const fresh = known.current && [...news].filter(([key]) => !known.current!.has(key));
    known.current = new Set(news.keys());
    if (!fresh || !notify || (document.hasFocus() && !document.hidden) || typeof Notification === "undefined" || Notification.permission !== "granted") return;
    for (const [key, { book, what, more }] of fresh) {
      if (!wanted.includes(what)) continue;
      const one = new Notification(say[what], { body: more, tag: key, icon: `${import.meta.env.BASE_URL}favicon.svg` });
      one.onclick = () => { window.focus(); chooseJob(book.job.id); goTo("you"); one.close(); };
    }
  }, [jobs]);
  const usual = useRef(document.title);
  useEffect(() => { document.title = `${waiting ? `(${waiting}) ` : ""}${project.name} · Floor Six`; }, [waiting, project.name]);
  useEffect(() => { const { current } = usual; return () => { document.title = current; }; }, []);
  return <p role="status" className="sr-only">{waiting ? words.status.waiting(waiting) : ""}</p>;
}
