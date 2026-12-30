import { memo, useSyncExternalStore } from "react";
import { File, Folder, FolderOpen } from "lucide-react";
import { cn } from "@/lib/cn";
import { iconOf, iconsNow, onIcons } from "@/dev/icons";
import { nameOf } from "@/dev/tree";
import type { EntryKind } from "@/dev/wire";

/** The sign of a file or a folder, by its name. Drawn by Catppuccin and thang-nm, see src/dev/icons.json. */
export const DevIcon = memo(function DevIcon({ path, kind = "file", open = false, size = 16, className }: { path: string; kind?: EntryKind; open?: boolean; size?: number; className?: string }) {
  const icons = useSyncExternalStore(onIcons, iconsNow);
  const look = cn("shrink-0 text-[var(--t4)]", className);
  if (!icons) { const Plain = kind !== "folder" ? File : open ? FolderOpen : Folder; return <Plain size={size} aria-hidden className={look} />; }
  // Our own file, which build/icons.mjs lets nothing but shapes into.
  return <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden className={look} dangerouslySetInnerHTML={{ __html: icons.icons[iconOf(icons, nameOf(path), kind, open)] }} />;
});
