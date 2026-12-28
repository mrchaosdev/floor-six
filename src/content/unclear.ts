import type { Lang } from "@/team/jobs";

/** Where the project keeps what people tell it. Everybody can read it there. */
const ISSUES = "https://github.com/mrchaosdev/floor-six/issues/new";
/** Longer than this and the address gets too long for a browser or for GitHub. */
export const UNCLEAR_LENGTH = 600;

type Words = { button: string; ask: string; hint: string; shown: string; open: string; how: string; title: (page: string) => string; page: string; look: string; screen: string };
const EN: Words = {
  button: "This is hard to follow", ask: "What did you not understand?", hint: "For example: I do not know what to press after the result.", shown: "This is all that goes along", open: "Go on at GitHub",
  how: "Nothing is sent from here. GitHub opens with this text already in it, and you press the button there. You need a free account, and everybody can read it, so leave out names and phone numbers.",
  title: (page) => `Hard to follow: ${page}`, page: "Page", look: "Look", screen: "Window",
};
const VI: Words = {
  button: "Chỗ này khó hiểu", ask: "Bạn chưa hiểu chỗ nào?", hint: "Ví dụ: có kết quả rồi, mình không biết bấm gì tiếp.", shown: "Chỉ gửi kèm chừng này", open: "Sang GitHub để gửi",
  how: "Trang này không tự gửi gì cả. GitHub mở ra với đoạn chữ này điền sẵn, bạn bấm gửi ở đó. Cần một tài khoản miễn phí, và ai cũng đọc được, nên đừng ghi tên hay số điện thoại.",
  title: (page) => `Khó hiểu: ${page}`, page: "Trang", look: "Giao diện", screen: "Cỡ cửa sổ",
};
export const unclearWords = (lang: Lang) => (lang === "vi" ? VI : EN);

/** `path` is the address without what comes after ? or #, because a plan or a result can be in there. */
export type Unclear = { lang: Lang; title: string; path: string; look: string; size: string; text: string };
export function unclearNote({ lang, title, path, look, size, text }: Unclear) {
  const words = unclearWords(lang);
  return { title: words.title(title), body: `${text.trim().slice(0, UNCLEAR_LENGTH)}\n\n${words.page}: ${path}\n${words.look}: ${look}\n${words.screen}: ${size}` };
}
export const unclearLink = (it: Unclear) => `${ISSUES}?${new URLSearchParams(unclearNote(it))}`;
