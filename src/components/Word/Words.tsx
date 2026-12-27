import { Fragment } from "react";
import { help } from "@/content/help";
import type { Lang } from "@/team/jobs";
import { wordsIn } from "./find";
import { Word } from "./Word";

/** A sentence in which the hard words can be touched. */
export function Words({ children, lang }: { children: string; lang: Lang }) {
  const { list } = help(lang);
  return wordsIn(children).map(({ text, word }, i) => {
    const found = word && list.find(([name]) => name === word);
    return found ? <Word key={i} name={found[0]} meaning={found[1]}>{text}</Word> : <Fragment key={i}>{text}</Fragment>;
  });
}
