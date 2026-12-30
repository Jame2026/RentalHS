import { readFile } from "node:fs/promises";

// The PDF page runs outside Next.js and must not depend on network fonts.
export async function invoiceFonts() {
  const [inter, khmer] = await Promise.all([
    readFile("src/frontend/fonts/inter/Inter-Latin.woff2", "base64"),
    readFile(
      "node_modules/@fontsource-variable/noto-sans-khmer/files/noto-sans-khmer-khmer-wght-normal.woff2",
      "base64",
    ),
  ]);
  return `
@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${inter})}
@font-face{font-family:'Noto Sans Khmer';font-weight:100 900;src:url(data:font/woff2;base64,${khmer})}`;
}

export async function invoiceStyles() {
  return `${await invoiceFonts()}
@page{size:A4;margin:12mm 16mm}
@media screen{
  html body{width:210mm;min-height:297mm;margin:0 auto;padding:12mm 16mm}
}
*{box-sizing:border-box}
body{--ink:#183954;--tint:#EEF4F8;--line:#CBD5E1;margin:0;background:white;color:var(--ink);font:400 13px/1.65 Inter,'Noto Sans Khmer',sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
p,h1,dl,dd{margin:0}
p{white-space:pre-line}
b,dd,th{font-weight:650}
small{display:block;font-size:11px;font-weight:450}
header,.brand,.title,.sum,.balance,footer div{display:flex;justify-content:space-between;align-items:center;gap:12px}
header{border-top:6px solid var(--ink);padding:8px 0;font-size:11px;align-items:flex-start}
.brand{justify-content:start;flex:1}
.brand img{width:60px;max-height:66px;object-fit:contain}
.brand strong{font-size:19px;line-height:1.45}
.meta{text-align:right;max-width:46%}
.meta b{margin-left:6px}
.status{text-transform:uppercase;letter-spacing:.04em}
h1{font-size:23px;line-height:1.6}
h1 small{font-size:14px;font-weight:750;letter-spacing:.035em}
.navy,th{background:var(--ink);color:white}
.navy{font-weight:650;padding:6px 14px}
.navy strong{display:block;font-size:23px;line-height:1.4}
.title .navy{flex:0 0 41%;text-align:center;font-size:12px}
dl{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;padding:7px 15px}
.period{background:var(--tint);border-top:2px solid var(--ink);margin-top:12px}
dt{font-size:11px;margin-bottom:3px}
dd{font-size:14px}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin:6px 0 12px}
thead{display:table-header-group}
th,td{padding:4px 13px;line-height:1.5;text-align:right}
th{font-size:12px}
th small{font-size:10px;font-weight:600}
th:first-child,td:first-child{text-align:left;width:35%}
th:nth-child(2),td:nth-child(2){text-align:center;width:21%}
td{border-bottom:1px solid var(--line)}
tbody tr:nth-child(even),aside div{background:var(--tint)}
tr,dl,header,.title,.summary,aside div,footer{break-inside:avoid}
.settlement{display:grid;grid-template-columns:35% 1fr;gap:23px;align-items:start;font-size:12px}
aside div{padding:8px 12px;margin-bottom:6px}
aside p{font-size:11px;margin-top:3px}
aside img{display:block;max-width:100%;max-height:122px;margin:10px auto 0}
.sum{padding:3px 13px;border-bottom:1px solid var(--line)}
.sum span:last-child{flex-shrink:0;max-width:48%}
.total{font-weight:750;font-size:13px}
.balance{margin-top:8px;font-size:13px}
.balance small{font-size:12px;font-weight:650}
.balance div,.rate{text-align:right}
.rate{margin-top:7px;font-size:11px}
footer{text-align:center;font-size:11px;padding-top:12px}
footer div{padding:36px 25px 0;margin-bottom:8px;font-size:13px}
footer b{border-top:1px solid var(--ink);width:38%;padding-top:8px}

.compact body{--ink:#124E53;--tint:#EDF6F5;--line:#C1DAD8;font-size:12px}
.compact header{border:0;border-left:5px solid var(--ink);padding:0 0 0 10px;margin-bottom:6px}
.compact .brand img{width:44px;max-height:48px}
.compact .brand strong,.compact h1,.compact .navy strong{font-size:17px}
.compact h1 small{font-size:12px}
.compact .title,.compact .title .navy{background:var(--ink);color:white}
.compact .title{padding:4px 9px}
.compact .title .navy{flex-basis:auto;text-align:right;padding:0}
.compact dl{gap:10px;padding:4px 9px}
.compact .period{border:0;margin:0}
.compact dt{margin:0}
.compact dd{font-size:12px}
.compact table{margin:2px 0 6px}
.compact th,.compact td{padding:2px 8px;border:1px solid var(--line)}
.compact th{background:var(--tint);color:var(--ink)}
.compact .sum{padding:1px 8px}
.compact .balance{margin-top:4px;padding:4px 8px}
.compact footer div{padding-top:24px}

.minimal body{--ink:#222;--tint:white;--line:#DDD}
.minimal header{border-top:0;border-bottom:1px solid var(--line);padding:0 0 12px}
.minimal .title{padding:16px 0}
.minimal h1{font-weight:500}
.minimal .navy,.minimal th{background:none;color:var(--ink)}
.minimal .navy{padding:0}
.minimal .title .navy{text-align:right}
.minimal .period{margin:0;border-top:1px solid var(--line)}
.minimal dl,.minimal aside div,.minimal .sum{padding-inline:0}
.minimal dt{color:#555}
.minimal th{border-block:1px solid var(--ink)}
.minimal :is(th,td):first-child{padding-left:0}
.minimal :is(th,td):last-child{padding-right:0}
.minimal .balance{border-top:2px solid var(--ink);margin-top:0;padding-top:8px}
`;
}
