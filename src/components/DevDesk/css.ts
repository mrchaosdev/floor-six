/** What the desk needs beyond Tailwind. The colours are those of the night, with a few more that are light enough to read. */
export const CSS = `
.dev-desk{--dim:#96a1d2;--line:#2a3362;--red:#ff938b;--green:#7fd08a;--blue:#8fb8ff;--sun:#f5c93b;--border:var(--line);--code:"JetBrains Mono","M PLUS 1 Code",ui-monospace,Consolas,monospace;
  color-scheme:dark;font-family:"Bai Jamjuree",ui-sans-serif,system-ui,sans-serif;font-size:13px;line-height:1.45;scrollbar-color:var(--t2) transparent;scrollbar-width:thin}
@layer components{
.dev-desk ::selection{background:#3d4b94;color:#fff}
.dev-desk .code{font-family:var(--code);font-variant-ligatures:none}
.dev-desk .key{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:28px;padding:3px 12px;font-weight:600;background:var(--sun);color:#14182f}
.dev-desk .key:hover{background:#ffdc6b}.dev-desk .key:disabled{opacity:.45}
.dev-desk .soft{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:28px;padding:3px 10px;font-weight:500;color:var(--t4);background:var(--t5)}
.dev-desk .soft:hover{background:var(--t2);color:#fff}.dev-desk .soft:disabled{opacity:.45}
.dev-desk .icon{display:inline-grid;place-items:center;width:24px;height:24px;flex:none;color:var(--dim)}
.dev-desk .icon:hover{color:#fff;background:var(--t5)}.dev-desk .icon:disabled{opacity:.4}
.dev-desk .head{display:flex;align-items:center;gap:2px;flex:none;height:30px;padding:0 4px 0 12px;font-weight:600;color:#e6eaff}
.dev-desk .field{min-width:0;background:var(--t1);border:1px solid var(--t2);color:#e6eaff;padding:3px 8px}
.dev-desk .field::placeholder{color:var(--dim)}
.dev-desk .turn{animation:dev-turn 1.6s linear infinite}
@keyframes dev-turn{to{rotate:360deg}}
@media (prefers-reduced-motion:reduce){.dev-desk .turn{animation:none}}
@media (pointer:coarse){.dev-desk .icon{width:40px;height:40px}.dev-desk .head{height:44px}}
}
.dev-desk[data-calm] *{animation:none!important;transition:none!important}
.dev-desk[data-tone=black]{--t0:#000;--t1:#070810;--t5:#1b2142;--line:#262d54}
.dev-lines{font-size:min(calc(var(--code-size) - .5px),15px)}
.dev-desk{zoom:var(--zoom);height:calc(100dvh / var(--zoom))}
@media (pointer:coarse){.dev-desk :is(input,textarea,select){font-size:16px}}
.f6 .dev-desk :is(a,button,input,select,textarea,summary,[tabindex]):focus-visible{outline:2px solid var(--sun);outline-offset:-2px}
`;
