import type { Lang } from "@/team/jobs";

type Term = "worktree" | "branch" | "diff" | "test" | "merge";

/** The hard words of the developer mode, as the desk and the help page say them. */
export const TERMS: Record<Lang, Record<Term, [word: string, meaning: string]>> = {
  en: {
    worktree: ["Worktree", "A copy of the project in a folder of its own. Each agent works in one, so your files stay as they are until you accept the result."],
    branch: ["Branch", "A line of versions next to the main one, to try something out. The main one does not notice."],
    diff: ["Diff", "The old and the new text together. Red lines with − go out, green lines with + come in."],
    test: ["Test", "A small program that checks whether the code does what it should. Green means it does, red means something is wrong."],
    merge: ["Merge", "Puts the work of several agents together. When two changed the same place, somebody has to choose."],
  },
  vi: {
    worktree: ["Worktree", "Một bản sao của dự án, nằm trong thư mục riêng. Agent làm trong đó nên file của bạn giữ nguyên tới khi bạn nhận kết quả."],
    branch: ["Branch (nhánh)", "Một dòng phiên bản riêng để thử, không đụng tới bản chính."],
    diff: ["Diff (bản sửa)", "Chữ cũ và chữ mới đặt cùng nhau. Dòng đỏ có dấu − bị bỏ, dòng xanh có dấu + được thêm."],
    test: ["Test", "Một chương trình nhỏ kiểm tra xem code chạy đúng chưa. Xanh là đúng, đỏ là còn chỗ sai."],
    merge: ["Merge (gộp)", "Ghép phần làm của nhiều agent lại với nhau. Hai người cùng sửa một chỗ thì phải chọn giữ bản nào."],
  },
};
