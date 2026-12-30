import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type PageProps = {
  /** Token overrides. Scoped to this page, so library components follow them. */
  theme: Record<`--${string}`, string>;
  scheme?: "light" | "dark";
  className?: string;
  children: ReactNode;
};

/**
 * Colour tokens for the whole page.
 */
export function Page({ theme, scheme = "light", className, children }: PageProps) {
  return (
    <div
      className={cn("page", "min-h-screen bg-[var(--background)] text-[var(--foreground)]", className)}
      style={{ colorScheme: scheme, ...theme } as CSSProperties}
    >
      {children}
    </div>
  );
}
