import { Minus, Plus } from "lucide-react";

const MOST = 6;

export function Count({ label, value, fewer, more, onChange }: { label: string; value: number; fewer: string; more: string; onChange: (value: number) => void }) {
  const button = "grid size-11 place-items-center border-[3px] border-[var(--ink)] bg-white enabled:hover:bg-[var(--cool)] disabled:opacity-40";
  return (
    <div className="count" role="group" aria-label={label}>
      <p className="font-semibold">{label}</p>
      <div className="count-buttons mt-1 flex items-center">
        <button type="button" aria-label={fewer} disabled={value <= 1} onClick={() => onChange(value - 1)} className={button}><Minus size={18} /></button>
        <output className="f6-big w-14 text-center text-4xl">{value}</output>
        <button type="button" aria-label={more} disabled={value >= MOST} onClick={() => onChange(value + 1)} className={button}><Plus size={18} /></button>
      </div>
    </div>
  );
}
