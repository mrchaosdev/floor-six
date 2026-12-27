import { firstDevLang } from "@/content/dev";
import { DevChecker } from "../DevChecker";
import { DevLessons } from "../DevLessons";

/** Lessons about code, in the language of the desk at 3AM, which has one of its own. */
export default function CodeLessons() {
  const lang = firstDevLang();
  return <><DevLessons lang={lang} /><DevChecker lang={lang} /></>;
}
