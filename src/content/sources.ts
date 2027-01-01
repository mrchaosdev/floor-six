import type { Lang } from "@/team/jobs";

const EN = { from: "Sources", none: "Not verified.", why: "Whoever made this read no source, only your request.", review: (files: string) => `Not verified, made without any source: ${files}`, see: "See what was read", reads: "reads" };
const VI: typeof EN = { from: "Nguồn", none: "Chưa kiểm chứng.", why: "Người làm phần này không đọc nguồn nào, chỉ có yêu cầu của bạn.", review: (files) => `Chưa kiểm chứng, làm mà không có nguồn nào: ${files}`, see: "Xem phần đã đọc", reads: "đọc" };
export const sourceWords = (lang: Lang) => (lang === "vi" ? VI : EN);
