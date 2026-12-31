import type { Lang } from "./story.ts";

/** What the demo asks the team for. In a file of its own, because the first steps with a real project use it as well. */
export const task = (lang: Lang) => (lang === "vi" ? "Tổng tiền sai khi dùng hai mã giảm giá. Sửa và thêm test." : "The total is wrong when two coupons are used. Fix it and add tests.");
