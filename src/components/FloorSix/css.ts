/** What the page needs beyond Tailwind. */
export const CSS = `
.f6{font-family:"Bai Jamjuree",sans-serif}
.f6-big{font-family:"Handjet",sans-serif;font-weight:650;line-height:.9;text-wrap:balance}
.f6-say{font-family:"M PLUS 1 Code",monospace;font-weight:700;font-size:15px;line-height:1.25;text-align:center;color:var(--ink);background:#fff;border:3px solid var(--ink);padding:5px 9px 6px;margin-bottom:9px}
.f6-say::after{content:"";position:absolute;left:calc(50% - 5px);top:100%;width:9px;height:9px;background:#fff;border:3px solid var(--ink);border-width:0 3px 3px;clip-path:polygon(0 0,100% 0,100% 100%,0 100%)}
.f6-shout{background:#ffe26b}.f6-shout::after{background:#ffe26b}
.f6-say[hidden]{display:none}.f6 span[hidden]{display:none}
.f6-key{border:3px solid var(--ink);background:var(--hot);color:var(--on-hot);font-weight:600;box-shadow:0 5px 0 var(--ink);transition:translate .08s,box-shadow .08s,background-color .15s}
.f6-key:hover{background:var(--hot2)}
.f6-key:active{translate:0 4px;box-shadow:0 1px 0 var(--ink)}
.f6-key.plain{background:#fff;color:var(--ink)}.f6-key.plain:hover,.f6-key.plain:focus-visible{background:var(--cool)}
.f6-term{font-family:"M PLUS 1 Code",monospace;font-size:16px;line-height:1.45;background:var(--t0);color:var(--t4);scrollbar-color:var(--t3) transparent;scrollbar-width:thin}
.f6-term :is(button,select,a,.f6-log):focus-visible{outline:2px solid #ffdc5e;outline-offset:-2px}
.f6-paper{font-family:"Bai Jamjuree",sans-serif;font-size:17px;line-height:1.4;background:#fff;color:var(--ink);container-type:inline-size;scrollbar-color:#a3a6bd transparent}
.f6-paper :is(button):focus-visible{outline:3px solid var(--ink);outline-offset:2px}
.f6-gap{display:inline-block;min-width:3ch;padding:0 .3em;background:#ffe48a;border-bottom:2px solid #b77a00;cursor:text}.f6-gap[data-gap=full]{background:#e6f3d8;border-color:#4d8a2c}
.f6-free{cursor:text}.f6-free:hover{background:#f1efe2}.f6 :is(.f6-gap,.f6-free):focus{outline:2px solid var(--ink);outline-offset:1px}
.f6-run{animation:f6-run .7s linear infinite}.f6-back{animation-direction:reverse}
@keyframes f6-run{to{stroke-dashoffset:-14}}
@media (prefers-reduced-motion:reduce){.f6-run{animation:none}}
.f6-log p{overflow-wrap:anywhere}
.f6 :is(a,button,input,select,summary):focus-visible{outline:3px solid var(--ink);outline-offset:3px}
.f6-print{display:none}
@media print{@page{margin:14mm}body{background:#fff!important}body:has(>.f6-print)>*:not(.f6-print){display:none!important}.f6-print{--ink:#1c2a26;display:block;font-size:12pt;print-color-adjust:exact;-webkit-print-color-adjust:exact}.f6-print :is(tr,li,svg,figure,div:has(>div>svg)){break-inside:avoid}.f6-print :is(h4,thead){break-after:avoid}.f6-print section>p:first-child{display:none}}
.f6 .f6-dark :is(a,button):focus-visible{outline:3px solid #ffdc5e;outline-offset:-3px}
`;
