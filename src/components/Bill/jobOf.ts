import type { View } from "@/team/director";

export const jobOf = (view: View) => view.spends.filter((spend) => spend.job === view.job);
