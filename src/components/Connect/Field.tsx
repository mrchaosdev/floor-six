import type { InputHTMLAttributes } from "react";

export const Field = ({ label, ...rest }: { label: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className="block min-w-0 font-semibold">{label}<input autoComplete="off" spellCheck={false} {...rest} className="mt-1 block w-full border-[3px] border-[var(--ink)] bg-white px-3 py-2 font-normal text-[var(--ink)] placeholder:text-[#5d6078] disabled:bg-[#e4e4ea]" /></label>
);
