import { BookOpen, FileText, Gift, Hammer, HeartPulse, House, Mail, PiggyBank, Scale, School, Store, Tag, UserPlus, Utensils, type LucideIcon } from "lucide-react";
import type { LibraryKind } from "@/team/library/match";

export { ROLES, roles } from "@/content/roles";
/** Signs for the jobs that are only there once you look by what you need. */
export const MORE: Partial<Record<LibraryKind, LucideIcon>> = { shop: Store, report: FileText, menu: Utensils, letter: Mail, quotes: Scale, school: School, hire: UserPlus, health: HeartPulse, debt: PiggyBank, rent: House, repair: Hammer, tet: Gift, read: BookOpen, sell: Tag };
