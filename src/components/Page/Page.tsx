import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type PageProps = {
  /** Google Fonts `family=` values, loaded only while the page is open. */
  fonts: string[];
  /** Token overrides. Scoped to this page, so library components follow them. */
  theme: Record<`--${string}`, string>;
  scheme?: "light" | "dark";
  className?: string;
  children: ReactNode;
};

/**
 * Fonts and colour tokens for the whole page.
 */
export function Page({ fonts, theme, scheme = "light", className, children }: PageProps) {
  const href = `https://fonts.googleapis.com/css2?${fonts.map((font) => `family=${font}`).join("&")}&display=swap`;

  return (
    <div
      className={cn("page", "min-h-screen bg-[var(--background)] text-[var(--foreground)]", className)}
      style={{ colorScheme: scheme, ...theme } as CSSProperties}
    >
      <link rel="stylesheet" href={href} precedence="default" />
      {children}
    </div>
  );
}
