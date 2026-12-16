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
h1{font:700 2.125rem/1.05 var(--text);letter-spacing:-.02em;margin:0 auto 0 0}
header{display:flex;align-items:center;gap:6px;margin:2px 0 14px}
header button{border:0;background:var(--card);color:var(--fg);border-radius:50%;width:44px;height:44px;display:grid;place-items:center}
header button:active,.chip:active{opacity:.55}
header svg{fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;width:23px;height:23px}
#add{color:var(--bg);background:var(--fg)}
#add svg{width:26px;height:26px}
.chip{border:0;min-height:44px;align-items:center}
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
#editor{width:min(92%,390px);max-height:80vh;padding:20px;border:none;border-radius:24px;color:var(--fg);background:var(--card);font:inherit}
#editor::backdrop{background:#0008;backdrop-filter:blur(8px)}
#editor .panelTitle,.colorRow{display:flex;align-items:center;justify-content:space-between;gap:12px}
#editor h2{font-size:1.3rem;letter-spacing:-.02em;margin:0;overflow-wrap:anywhere}
#editor button{cursor:pointer;color:#0a84ff;min-height:44px;font:600 1rem var(--text);border:0;background:transparent;padding:0}
#editor label{display:block;font-size:.86rem;margin-top:16px}
#editor input,#editor select,#editor .save{width:100%;border:0;border-radius:13px;background:var(--bg);color:var(--fg);font:400 1rem var(--text);padding:14px;margin-top:6px}
#editor .save{margin-top:20px;background:#007aff;color:white;font-weight:600}
#editor .colorRow{display:flex;font-size:1rem}
#editor input[type=color]{width:68px;height:48px;padding:4px;margin:0}
#editor #colors button{display:flex;align-items:center;text-align:left;gap:12px;color:inherit;font-weight:400;width:100%;border-top:1px solid var(--hair);overflow-wrap:anywhere}
#colors button::before{content:"";flex:none;background:var(--swatch);width:20px;height:20px;border-radius:50%;box-shadow:0 0 0 1px #8885}
#colors button::after{content:"›";margin-left:auto;color:var(--sub);font-size:22px}
html:has(#editor[open]){overflow:hidden}
#editor{overscroll-behavior:contain;max-height:78dvh}
#editor.menu{position:fixed;inset:var(--top) var(--right) auto auto;margin:0;width:min(270px,calc(100vw - var(--right) - 16px));padding:10px 16px;border-radius:19px;box-shadow:0 10px 34px #0005;max-height:calc(100dvh - var(--top) - 16px)}
#editor.menu::backdrop{background:#0003;backdrop-filter:none}
#editor.menu h2{font-size:1.05rem}
#editor #options button{display:block;width:100%;text-align:left;color:var(--fg);border-top:1px solid var(--hair);font-weight:400}
#editor .panelTitle{position:sticky;top:-20px;background:var(--card);z-index:1}
#editor .tools,#moves div{display:flex;align-items:center;justify-content:space-between}
#moves div{border-top:1px solid var(--hair)}
#moves span{flex:1;overflow-wrap:anywhere}
#editor #moves button{width:44px;font-size:22px}
#editor #remove{color:#ff453a;width:100%;margin-top:12px}
#editor button:disabled{opacity:.35}
#editor button:focus:not(:focus-visible){outline:none}
#editor button:active{opacity:.6}
</style></head>
<body>
<header><h1>${data.demo ? "Spend demo" : "Spend"}</h1>
${data.demo ? "" : `<button id="settings" data-action="settings" aria-label="Settings"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.4"/><path d="M10 2h4l.6 2.4 1.8.8 2.2-1.3 2.7 2.8-1.2 2.1.7 1.6L23 11v3l-2.4.6-.8 1.8 1.1 2-2.8 2.8-2.1-1.3-1.6.7L14 23h-4l-.6-2.4-1.8-.8-2.1 1.2-2.7-2.7 1.2-2-.8-1.8L1 14v-3.5l2.4-.6.7-1.7-1.2-2 2.8-2.7 2.1 1.3 1.7-.6Z"/></svg></button>
<button id="add" data-action="add" aria-label="Add expense"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button>`}
</header>
<div class="seg" role="tablist"><i id="thumb"></i>
  <button role="tab" data-r="week">Week</button><button role="tab" data-r="month">Month</button><button role="tab" data-r="year">Year</button></div>
<div class="hero" id="hero"><div class="layer" id="gA"></div><div class="layer" id="gB" style="opacity:0"></div>
  <div class="in"><div class="lbl" id="hLabel"></div><div><div class="big" id="hTotal"></div><div class="sub" id="hSub"></div></div></div></div>
<div class="sec"><h2>Categories</h2><div class="rows" id="cats"></div><div id="rev"></div></div>
<div class="sec"><h2>Recent</h2><div class="rows" id="recent"></div></div>
<dialog id="editor" aria-label="Spend"></dialog>
<script>
let D = ${json};
let sendAction;
window.listenForSpendAction = callback => { sendAction = callback; };
function dispatch(action) {
  if (!sendAction || D.demo) return;
  const send = sendAction;
  sendAction = null;
  if (action.type === "category") {
    panel.setAttribute("aria-busy","true");
    panel.querySelectorAll("button,input").forEach(el => el.disabled = true);
  } else panel.close();
  send(action);
}
const panel = document.getElementById("editor");
let outside = false;
function onBackdrop(event) {
  const r = panel.getBoundingClientRect();
  return event.target === panel && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom);
}
panel.addEventListener("pointerdown", e => { outside = onBackdrop(e); });
panel.addEventListener("click", e => {
  if (outside && onBackdrop(e) && !panel.hasAttribute("aria-busy")) {
    e.stopPropagation();
    panel.close();
  }
  outside = false;
});
function openPanel(title, body, menu = false) {
  panel.removeAttribute("aria-busy");
  panel.classList.toggle("menu", menu);
  panel.setAttribute("aria-label", title);
  panel.innerHTML = '<div class="panelTitle"><h2></h2><button type="button" id="dismiss">Done</button></div>'+body;
  panel.querySelector("h2").textContent = title;
  $("dismiss").onclick = () => panel.close();
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
function categoryIds() { return D.order.filter(id => id !== "review" && !D.cats[id].archived); }
function addExpense() {
  openPanel("Add expense", '<form><label>Amount in ₹<input id="amount" type="text" inputmode="decimal" placeholder="0.00" autocomplete="off" required></label><label>Category<select id="category" required></select></label><button class="save">Add expense</button></form>');
  $("dismiss").textContent = "Cancel";
  const select = $("category"), amount = $("amount");
  select.add(new Option("Choose category", ""));
  for (const id of categoryIds()) select.add(new Option(D.cats[id].name, id));
  amount.oninput = () => amount.setCustomValidity("");
  panel.querySelector("form").onsubmit = event => {
    event.preventDefault();
    const raw = amount.value.trim();
    if (!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{2})*,[0-9]{3})(?:[.][0-9]{1,2})?$/.test(raw) ||
        !(Number(raw.replace(/,/g,"")) > 0 && Number(raw.replace(/,/g,"")) <= 1e7)) {
      amount.setCustomValidity("Enter ₹0.01 to ₹1,00,00,000 with up to two decimal places.");
      amount.reportValidity();
      return;
    }
    dispatch({type:"expense", amount:Number(raw.replace(/,/g,"")), cat:select.value});
  };
  amount.focus();
}
function settingsMenu() {
  const rect = $("settings").getBoundingClientRect();
  openPanel("Settings", '<div id="options"><button id="categories">Categories</button><button data-action="entries">Manage entries</button><button data-action="budget">Budget and month start</button><button data-action="previews">Previews</button><button id="locationInfo">Data location</button></div>', true);
  panel.style.setProperty("--top", (rect.bottom+8)+"px");
  panel.style.setProperty("--right", Math.max(12,innerWidth-rect.right)+"px");
  $("categories").onclick = () => window.editCategories();
  $("locationInfo").onclick = () => openPanel("Data location","<p>Files → iCloud Drive → Scriptable → spend</p>");
}
window.editCategories = function() {
  const ids = categoryIds();
  const removed = D.order.filter(id => D.cats[id].archived);
  openPanel("Categories", '<div class="tools"><button id="create">+ New category</button><button id="arrange">Reorder</button></div><div id="colors"></div>');
  $("create").onclick = () => colorEditor(null);
  $("arrange").onclick = () => arrange(ids);
  $("arrange").disabled = ids.length < 2;
  for (const id of ids.concat(removed)) {
    if (id === removed[0]) {
      const label = document.createElement("p");
      label.textContent = "Deleted categories";
      $("colors").appendChild(label);
    }
    const button = document.createElement("button");
    button.textContent = D.cats[id].name;
    button.style.setProperty("--swatch", D.cats[id].color);
    button.onclick = () => colorEditor(id);
    $("colors").appendChild(button);
  }
};
function arrange(ids) {
  openPanel("Reorder", '<button id="cancel">Cancel</button><div id="moves"></div>');
  $("dismiss").textContent = "Save";
  $("dismiss").onclick = () => dispatch({type:"category",order:ids});
  $("cancel").onclick = () => window.editCategories();
  ids.forEach((id,i) => {
    const row = document.createElement("div");
    const name = document.createElement("span");
    name.textContent = D.cats[id].name;
    row.appendChild(name);
    for (const step of [-1,1]) {
      const button = document.createElement("button");
      button.textContent = step < 0 ? "↑" : "↓";
      button.setAttribute("aria-label","Move "+name.textContent+(step < 0 ? " up" : " down"));
      button.disabled = !ids[i+step];
      button.onclick = () => {
        const j = ids.indexOf(id), k = j+step;
        if (!ids[k]) return;
        const other = row.parentNode.children[k];
        if (step < 0) other.before(row); else other.after(row);
        [ids[j],ids[k]] = [ids[k],ids[j]];
        Array.from($("moves").children).forEach((el,n) => {
          el.children[1].disabled = n === 0;
          el.children[2].disabled = n === ids.length-1;
        });
        row.scrollIntoView({block:"nearest"});
      };
      row.appendChild(button);
    }
    $("moves").appendChild(row);
  });
}
function colorEditor(id) {
  const current = id && D.cats[id];
  const removed = current && current.archived;
  openPanel(removed ? "Restore category" : current ? "Edit category" : "New category",
    '<form><label>Category name<input id="catName" maxlength="32" required placeholder="e.g. Fitness"></label>'+
    '<label class="colorRow">Category color<input id="color" type="color"></label><button class="save">'+(removed?"Restore":"Save")+'</button></form>'+
    (current && !removed ? '<button id="remove">Delete category</button>' : ''));
  $("dismiss").textContent = "Back";
  $("dismiss").onclick = () => window.editCategories();
  $("color").value = current ? current.color : "#00B8A9";
  $("catName").value = current ? current.name : "";
  $("catName").oninput = () => $("catName").setCustomValidity("");
  if (!current) $("catName").focus();
  if ($("remove")) {
    if (categoryIds().length === 1) {
      $("remove").disabled = true;
      $("remove").textContent = "Keep at least one category";
    }
    $("remove").onclick = () => {
      openPanel("Delete category?", '<p id="explain"></p><button id="remove">Delete category</button>');
      $("explain").textContent = current.name+" will be removed from Add expense. Past expenses and totals stay intact. You can restore it anytime.";
      $("dismiss").textContent = "Cancel";
      $("dismiss").onclick = () => colorEditor(id);
      $("remove").onclick = () => dispatch({type:"category",id,archived:true});
    };
  }
  panel.querySelector("form").onsubmit = event => {
    event.preventDefault();
    const name = $("catName").value.trim();
    if (!name || D.order.some(key => key !== id && D.cats[key].name.toLowerCase() === name.toLowerCase())) {
      $("catName").setCustomValidity(name ? "Name in use. Check deleted categories too." : "Enter a name.");
      $("catName").reportValidity();
      return;
    }
    dispatch({type:"category",id,name,color:$("color").value});
  };
}
document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button || !sendAction || D.demo) return;
  if (button.dataset.action === "add") addExpense();
  else if (button.dataset.action === "settings") settingsMenu();
  else dispatch(button.dataset.action);
});
window.updateSpend = data => { D = data; render(cur, false); };
const $ = id => document.getElementById(id);
const fmt = n => { const v=Math.round(Math.abs(n)).toString(); const l=v.slice(-3), r=v.slice(0,-3).replace(/\\B(?=(\\d{2})+(?!\\d))/g,","); return "₹"+(r?r+",":"")+l; };
const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"], MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let cur = "month", sel = -1, layerA = true;

function setGradient(css){ const a=$(layerA?"gB":"gA"), b=$(layerA?"gA":"gB"); a.style.background=css; a.style.opacity=1; b.style.opacity=0; layerA=!layerA; }

function escapeText(value){
  const span = document.createElement("span");
  span.textContent = value;
  return span.innerHTML;
}
function render(r, first){
  const R = D.ranges[r]; cur = r;
  document.querySelectorAll(".seg button").forEach((b,i)=>{ if(b.dataset.r===r) $("thumb").style.transform="translateX("+(i*100)+"%)"; b.setAttribute("aria-selected", b.dataset.r===r); });
  if(first){ $("gA").style.background=D.gradients[r]; } else setGradient(D.gradients[r]);
  $("hLabel").textContent = R.label;
  $("hTotal").textContent = fmt(R.total);
  $("hSub").textContent = r==="month" ? "Spent this month · "+R.daysLeft+" days left" : (r==="week" ? "Spent this week" : "Spent this year");
  $("cats").innerHTML = R.byCat.length ? R.byCat.slice().sort((a,b)=>D.order.indexOf(a.id)-D.order.indexOf(b.id)).map(e=>{const c=D.cats[e.id];return '<div><span class="dot" style="background:'+c.color+'"></span><span class="nm">'+escapeText(c.name)+'<small>'+e.count+(e.count===1?" transaction":" transactions")+'</small></span><span class="amt">'+fmt(e.amount)+'</span></div>';}).join("") : '<div class="empty">No spending yet</div>';
  $("rev").innerHTML = !D.demo && r === "month" && R.review.count
    ? '<button class="chip" data-action="review">Review ('+R.review.count+')</button>' : "";
  $("recent").innerHTML = R.recent.length ? R.recent.slice(0,12).map(t=>{const c=D.cats[t.cat], d=new Date(t.ts);return '<div><span class="dot" style="background:'+c.color+'"></span><span class="nm">'+escapeText(t.payee||"Unknown")+'<small>'+escapeText(c.name)+' · '+DAYS[d.getDay()]+' '+d.getDate()+' '+MON[d.getMonth()]+'</small></span><span class="amt">'+fmt(t.amount)+'</span></div>';}).join("") : '<div class="empty">Nothing here yet</div>';
}

document.querySelectorAll(".seg button").forEach(b=>b.addEventListener("click",()=>render(b.dataset.r,false)));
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
