import type { Status } from "@/team/director";

export const MARK: Record<Status, string> = { todo: "[ ]", waiting: "[.]", doing: "", checking: "[?]", fixing: "[!]", done: "[x]" };
