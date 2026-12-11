// SpendDash.js: builds the in-app dashboard HTML (shown in a Scriptable WebView).
// Apple Card-style: Week | Month | Year, gradient hero card, stacked daily bars, category list, recent transactions.
// Apple-design details: press feedback on pointer-down, critically damped motion, reduced-motion / transparency /
// contrast support, safe areas, tabular figures, size-specific tracking.

function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

// data: { cats:{id:{name,short,color}}, order:[ids], ranges:{week,month,year}, gradients:{week,month,year}, nowISO, budget }
function dashboardHtml(data) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<title>Spend</title>
<style>
:root{
  --bg:#000; --card:#1C1C1E; --fg:#fff; --sub:#8E8E93; --hair:rgba(255,255,255,.08);
  --ease:cubic-bezier(.2,.8,.2,1);
  --round: ui-rounded,"SF Pro Rounded",-apple-system,system-ui,sans-serif;
  --text: -apple-system,"SF Pro Text",system-ui,sans-serif;
}
@media (prefers-color-scheme: light){ :root{ --bg:#F2F2F7; --card:#fff; --fg:#000; --sub:#6C6C70; --hair:rgba(0,0,0,.08);} }
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:var(--bg);color:var(--fg);font:400 1rem/1.35 var(--text);-webkit-text-size-adjust:100%}
body{padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(28px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));max-width:560px;margin:0 auto}
h1{font:700 2.125rem/1.05 var(--text);letter-spacing:-.02em;margin:8px 0 14px}
.seg{position:relative;display:grid;grid-template-columns:repeat(3,1fr);background:var(--card);border-radius:10px;padding:2px;margin-bottom:16px}
.seg button{position:relative;z-index:1;border:0;background:none;color:var(--fg);font:600 .8125rem/1 var(--text);padding:8px 0;border-radius:8px;cursor:pointer;transition:transform 100ms ease-out}
.seg button:active{transform:scale(.97)}
.seg i{position:absolute;z-index:0;top:2px;bottom:2px;left:2px;width:calc((100% - 4px)/3);border-radius:8px;background:rgba(120,120,128,.36);transition:transform .35s var(--ease)}
.hero{position:relative;aspect-ratio:1.586;border-radius:22px;overflow:hidden;isolation:isolate;box-shadow:inset 0 1px 0 rgba(255,255,255,.18)}
.hero .layer{position:absolute;inset:0;transition:opacity .45s var(--ease);z-index:-2}
.hero::before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(ellipse 95% 78% at 18% 102%,rgba(0,0,0,.16),rgba(0,0,0,0) 100%),radial-gradient(ellipse 60% 42% at 12% -2%,rgba(0,0,0,.06),rgba(0,0,0,0) 100%)}
.hero .in{position:absolute;inset:0;padding:16px;display:flex;flex-direction:column;justify-content:space-between}
.lbl{font:600 .9375rem/1.2 var(--text);color:rgba(255,255,255,.92);letter-spacing:.01em}
.big{font:700 3rem/1.02 var(--text);letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:#fff}
.sub{font:500 .9375rem/1.3 var(--text);color:rgba(255,255,255,.92);margin-top:4px}
.sec{background:var(--card);border-radius:22px;padding:16px;margin-top:12px}
.sec h2{font:600 .8125rem/1.2 var(--text);color:var(--sub);letter-spacing:.01em;margin:0 0 12px}
.rows>div{display:flex;align-items:center;gap:10px;padding:11px 0;border-top:1px solid var(--hair);transition:transform 100ms ease-out}
.rows>div:first-child{border-top:0}
.rows>div:active{transform:scale(.985)}
.dot{width:10px;height:10px;border-radius:50%;flex:none}
.nm{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:500 .9375rem var(--text)}
.nm small{display:block;color:var(--sub);font:400 .75rem/1.3 var(--text)}
.amt{font:600 .9375rem var(--text);font-variant-numeric:tabular-nums;text-align:right}
.chip{display:inline-flex;margin-top:12px;padding:6px 12px;border-radius:999px;background:rgba(142,142,147,.18);color:var(--sub);font:600 .75rem var(--text)}
.empty{color:var(--sub);text-align:center;padding:28px 0}
@media (prefers-reduced-motion: reduce){ *{transition:none!important} .hero .layer{transition:opacity .2s linear!important} }
@media (prefers-contrast: more){ .sec,.seg{border:1px solid var(--sub)} }
</style></head>
<body>
<h1>Spend</h1>
<div class="seg" role="tablist"><i id="thumb"></i>
  <button role="tab" data-r="week">Week</button><button role="tab" data-r="month">Month</button><button role="tab" data-r="year">Year</button></div>
<div class="hero" id="hero"><div class="layer" id="gA"></div><div class="layer" id="gB" style="opacity:0"></div>
  <div class="in"><div class="lbl" id="hLabel"></div><div><div class="big" id="hTotal"></div><div class="sub" id="hSub"></div></div></div></div>
<div class="sec"><h2>Categories</h2><div class="rows" id="cats"></div><div id="rev"></div></div>
<div class="sec"><h2>Recent</h2><div class="rows" id="recent"></div></div>
<script>
const D = ${json};
const $ = id => document.getElementById(id);
const fmt = n => { const v=Math.round(Math.abs(n)).toString(); const l=v.slice(-3), r=v.slice(0,-3).replace(/\\B(?=(\\d{2})+(?!\\d))/g,","); return "₹"+(r?r+",":"")+l; };
const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"], MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const order = D.order, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let cur = "month", sel = -1, layerA = true;

function setGradient(css){ const a=$(layerA?"gB":"gA"), b=$(layerA?"gA":"gB"); a.style.background=css; a.style.opacity=1; b.style.opacity=0; layerA=!layerA; }

function render(r, first){
  const R = D.ranges[r]; cur = r;
  document.querySelectorAll(".seg button").forEach((b,i)=>{ if(b.dataset.r===r) $("thumb").style.transform="translateX("+(i*100)+"%)"; b.setAttribute("aria-selected", b.dataset.r===r); });
  if(first){ $("gA").style.background=D.gradients[r]; } else setGradient(D.gradients[r]);
  $("hLabel").textContent = R.label;
  $("hTotal").textContent = fmt(R.total);
  $("hSub").textContent = r==="month" ? "Spent this month · "+R.daysLeft+" days left" : (r==="week" ? "Spent this week" : "Spent this year");
  $("cats").innerHTML = R.byCat.length ? R.byCat.map(e=>{const c=D.cats[e.id];return '<div><span class="dot" style="background:'+c.color+'"></span><span class="nm">'+c.name+'<small>'+e.count+(e.count===1?" transaction":" transactions")+'</small></span><span class="amt">'+fmt(e.amount)+'</span></div>';}).join("") : '<div class="empty">No spending yet</div>';
  $("rev").innerHTML = R.review.count ? '<span class="chip">'+R.review.count+' to review</span>' : "";
  $("recent").innerHTML = R.recent.length ? R.recent.slice(0,12).map(t=>{const c=D.cats[t.cat], d=new Date(t.ts);return '<div><span class="dot" style="background:'+c.color+'"></span><span class="nm">'+(t.payee||"Unknown")+'<small>'+c.name+' · '+DAYS[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()]+'</small></span><span class="amt">'+fmt(t.amount)+'</span></div>';}).join("") : '<div class="empty">Nothing here yet</div>';
}

document.querySelectorAll(".seg button").forEach(b=>b.addEventListener("pointerdown",()=>render(b.dataset.r,false)));
render("month", true);
</script></body></html>`;
}

// Turns a summary into the plain JSON the page needs.
function rangeData(Core, sum, label, todayMs) {
  const labelsFor = sum.range.bucket === "month"
    ? () => ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]
    : sum.range.kind === "week" ? () => ["M", "T", "W", "T", "F", "S", "S"]
    : () => sum.buckets.map((b, i) => { const d = new Date(b.start).getDate(); return (d === 1 || d % 7 === 1) && d < 29 ? String(d) : ""; });
  const labels = labelsFor();
  let todayIndex = -1;
  sum.buckets.forEach((b, i) => {
    const e = sum.range.bucket === "month" ? new Date(new Date(b.start).getFullYear(), new Date(b.start).getMonth() + 1, 1).getTime() : b.start + 86400000;
    if (todayMs >= b.start && todayMs < e) todayIndex = i;
  });
  return {
    label, total: sum.total, count: sum.count, daysLeft: sum.daysLeft, pace: sum.pace, todayIndex, labels,
    byCat: sum.byCat.map(e => ({ id: e.id, amount: e.amount, count: e.count, share: e.share })),
    buckets: sum.buckets.map(b => ({ start: b.start, total: b.total, byCat: b.byCat })),
    review: { count: sum.review.count },
    recent: sum.recent.map(t => ({ ts: t.ts, amount: t.amount, payee: t.payee || t.vpa, cat: t.cat })),
  };
}

module.exports = { dashboardHtml, rangeData, esc };
