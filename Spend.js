// Spend.js: main Scriptable script. Home/Lock Screen widgets + in-app dashboard + review + add expense.
// Needs SpendCore.js, SpendArt.js, SpendDash.js in the same Scriptable folder. See SETUP.md.
//
// widgetParameter (optional): "aurora" or "flat" to force the background style on Small/Medium.
// URL modes:  scriptable:///run?scriptName=Spend&mode=dashboard | review | add | menu
//             add also accepts &amount=50&cat=food&note=Tea  (no prompts)
// Shortcut:   Run Script "Spend" with a text input = raw SMS  ->  appends it, returns a one-line summary.

let Core, Art, Dash, importError = null;
try {
  Core = importModule("SpendCore");
  Art = importModule("SpendArt");
  Dash = importModule("SpendDash");
} catch (e) { importError = e; }

// ---------------------------------------------------------------- storage (iCloud Drive/Scriptable/spend)
let FM;
try { FM = FileManager.iCloud(); FM.documentsDirectory(); } catch (e) { FM = FileManager.local(); }
const DIR = FM.joinPath(FM.documentsDirectory(), "spend");
const P = name => FM.joinPath(DIR, name);

async function readText(name, fallback) {
  const p = P(name);
  if (!FM.fileExists(p)) return fallback;
  try { if (FM.isFileStoredIniCloud(p) && !FM.isFileDownloaded(p)) await FM.downloadFileFromiCloud(p); } catch (e) {}
  const s = FM.readString(p);
  return s == null ? fallback : s;
}
function writeText(name, text) {
  if (!FM.fileExists(DIR)) FM.createDirectory(DIR, true);
  FM.writeString(P(name), text);
}
async function readJson(name, fallback) {
  try { return Object.assign(Array.isArray(fallback) ? [] : {}, JSON.parse(await readText(name, "null")) || fallback); }
  catch (e) { return fallback; }
}
async function appendInbox(iso, message) {
  const cur = await readText("inbox.log", "");
  writeText("inbox.log", cur + (cur && !cur.endsWith("\n") ? "\n" : "") + iso + "\n" + message.replace(/\r?\n/g, " ") + "\n@@@@\n");
}

async function loadState(useDemo) {
  const now = new Date();
  const rules = await readJson("rules.json", { payees: {}, vpas: {} });
  rules.payees = rules.payees || {}; rules.vpas = rules.vpas || {};
  const overrides = await readJson("overrides.json", {});
  const settings = Object.assign({ monthStartDay: 1, budget: 25000 }, await readJson("settings.json", {}));
  if (!useDemo && !FM.fileExists(P("inbox.log"))) writeText("inbox.log", ""); // so the Shortcut can append to it
  const inbox = useDemo ? Core.demoInbox(now) : await readText("inbox.log", "");
  // Filter after deduplication so a second SMS cannot resurrect a deleted payment.
  const batches = useDemo ? [] : await deletionHistory();
  const removed = new Set();
  for (const batch of batches) for (const id of batch.ids) removed.add(id);
  const ledger = Core.buildLedger(inbox, rules, overrides).filter(t => !removed.has(t.id));
  const range = Core.rangeFor("month", now, settings.monthStartDay);
  const sum = Core.summarize(ledger, range, now);
  const prev = Core.summarize(ledger, Core.previousMonthRange(range), now);
  return { now, rules, overrides, settings, batches, ledger, sum, prev, shares: Core.sharesFor(sum), demo: !!useDemo };
}

// ---------------------------------------------------------------- links
function link(mode) {
  const base = URLScheme.forRunningScript();
  return base + (base.includes("?") ? "&" : "?") + "mode=" + mode;
}

// ---------------------------------------------------------------- styling
// Default to the rounded variant of the iOS system font.
// Switch per widget with the widget Parameter: "sf", "rounded" or "avenir" (e.g. "rounded", "avenir flat").
const FONT_SETS = {
  sf: {
    hero: s => Font.boldSystemFont(s), label: s => Font.mediumSystemFont(s),
    body: s => Font.regularSystemFont(s), value: s => Font.semiboldSystemFont(s),
  },
  rounded: {
    hero: s => Font.boldRoundedSystemFont(s), label: s => Font.mediumRoundedSystemFont(s),
    body: s => Font.regularRoundedSystemFont(s), value: s => Font.semiboldRoundedSystemFont(s),
  },
  avenir: {
    hero: s => new Font("AvenirNext-Bold", s), label: s => new Font("AvenirNext-Medium", s),
    body: s => new Font("AvenirNext-Regular", s), value: s => new Font("AvenirNext-DemiBold", s),
  },
};
let FONT = FONT_SETS.rounded;
function pickFont(param, settings) {
  const p = String(param || "").toLowerCase();
  if (p.includes("avenir")) return FONT_SETS.avenir;
  if (p.includes("rounded")) return FONT_SETS.rounded;
  if (p.split(/\s+/).includes("sf")) return FONT_SETS.sf;
  return FONT_SETS[settings && settings.font] || FONT_SETS.rounded;
}
const INK = { // dynamic colours for flat areas (light + dark)
  bg: Color.dynamic(new Color("#FFFFFF"), new Color("#000000")),
  fg: Color.dynamic(new Color("#000000"), new Color("#FFFFFF")),
  sub: Color.dynamic(new Color("#6C6C70"), new Color("#8E8E93")),
};
const ON_GRADIENT = { fg: new Color("#FFFFFF"), sub: new Color("#FFFFFF", 0.92) };

function text(parent, s, font, color, o) {
  const t = parent.addText(String(s));
  t.font = font; t.textColor = color;
  const x = o || {};
  if (x.lines) t.lineLimit = x.lines;
  if (x.scale) t.minimumScaleFactor = x.scale;
  if (x.right) t.rightAlignText();
  return t;
}
function widgetTotal(parent, amount, size, color) {
  const row = parent.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  const digits = Core.fmtINR(amount).replace(/^₹/, "");
  // Scriptable scales each text element separately. Reduce the symbol too
  // when a long total will shrink to fit the card.
  const capacity = size === 36 ? 5 : 10;
  const scale = Math.max(0.5, Math.min(1, capacity / digits.length));
  text(row, "₹", Font.regularSystemFont(Math.round(size * 0.8 * scale)), color, { lines: 1 });
  row.addSpacer(2);
  text(row, digits, FONT.hero(size), color, { lines: 1, scale: 0.5 });
  row.addSpacer(null);
}

function dot(parent, hex) {
  const d = parent.addStack();
  d.size = new Size(9, 9); d.cornerRadius = 4.5; d.backgroundColor = new Color(hex);
  return d;
}
function catRow(parent, entry, ink, o) {
  const x = o || {};
  const c = Core.CAT[entry.id];
  const row = parent.addStack();
  row.layoutHorizontally(); row.centerAlignContent();
  dot(row, c.color);
  row.addSpacer(8);
  text(row, x.full ? c.name : c.short, FONT.body(x.size || 13), ink.fg, { lines: 1, scale: 0.8 });
  if (x.count) { row.addSpacer(6); text(row, entry.count, FONT.body((x.size || 13) - 1), ink.sub); }
  row.addSpacer(null);
  text(row, Core.fmtINR(entry.amount), FONT.value(x.size || 13), ink.fg, { lines: 1, scale: 0.8, right: true });
  return row;
}
function daysLeftText(s) { return s.daysLeft <= 0 ? "Last day" : s.daysLeft === 1 ? "1 day left" : s.daysLeft + " days left"; }
function emptyNote(st) { return st.sum.count === 0; }
function spentLine(st) { return emptyNote(st) ? "Waiting for your first transaction" : "Spent this month · " + daysLeftText(st.sum); }

// ---------------------------------------------------------------- Home Screen widgets (the approved card: label, total, one line)
function buildSmall(st, style, art) {
  const aurora = style !== "flat";
  const ink = aurora ? ON_GRADIENT : INK;
  const w = new ListWidget();
  w.setPadding(14, 16, 14, 16);
  if (aurora) w.backgroundImage = Art.gradientImage(158, 158, st.shares, art); else w.backgroundColor = INK.bg;
  text(w, Core.monthName(st.now), FONT.label(13), ink.sub);
  w.addSpacer(null);
  widgetTotal(w, st.sum.total, 36, ink.fg);
  w.addSpacer(2);
  text(w, emptyNote(st) ? "Waiting for data" : daysLeftText(st.sum), FONT.label(12), ink.sub, { lines: 1, scale: 0.8 });
  w.url = link("dashboard");
  return w;
}

function buildMedium(st, style, art) {
  const aurora = style !== "flat";
  const ink = aurora ? ON_GRADIENT : INK;
  const w = new ListWidget();
  w.setPadding(16, 18, 16, 18);
  if (aurora) w.backgroundImage = Art.gradientImage(338, 158, st.shares, art); else w.backgroundColor = INK.bg;
  text(w, Core.monthName(st.now), FONT.label(14), ink.sub);
  w.addSpacer(null);
  widgetTotal(w, st.sum.total, 44, ink.fg);
  w.addSpacer(3);
  text(w, spentLine(st), FONT.label(13), ink.sub, { lines: 1, scale: 0.8 });
  w.url = link("dashboard");
  return w;
}

function buildLarge(st, art) {
  const w = new ListWidget();
  w.setPadding(10, 10, 12, 10);
  w.backgroundColor = INK.bg;

  // the approved card, inset like a Wallet card
  const card = w.addStack();
  card.layoutVertically();
  card.size = new Size(0, 150);
  card.cornerRadius = 14;
  card.setPadding(14, 16, 14, 16);
  card.backgroundImage = Art.gradientImage(318, 150, st.shares, art);
  const r1 = card.addStack(); text(r1, Core.monthName(st.now), FONT.label(14), ON_GRADIENT.sub); r1.addSpacer(null);
  card.addSpacer(null);
  widgetTotal(card, st.sum.total, 44, ON_GRADIENT.fg);
  card.addSpacer(3);
  const r3 = card.addStack(); text(r3, spentLine(st), FONT.label(13), ON_GRADIENT.sub, { lines: 1, scale: 0.8 }); r3.addSpacer(null);

  w.addSpacer(12);
  const list = w.addStack(); list.layoutVertically(); list.setPadding(0, 8, 0, 8);
  const rows = st.sum.review.count ? 4 : 5;
  st.sum.byCat.filter(e => e.id !== "review").slice(0, rows).forEach((e, i) => {
    if (i) list.addSpacer(7);
    catRow(list, e, INK, { size: 14, full: true, count: true });
  });
  w.addSpacer(null);
  if (st.sum.review.count) {
    const chip = w.addStack();
    chip.setPadding(5, 11, 5, 11); chip.cornerRadius = 11;
    chip.backgroundColor = Color.dynamic(new Color("#8E8E93", 0.16), new Color("#8E8E93", 0.24));
    text(chip, st.sum.review.count + " to review", FONT.value(11), INK.sub);
    chip.url = link("review");
  }
  w.url = link("dashboard");
  return w;
}

// ---------------------------------------------------------------- Lock Screen widgets
function buildAccessory(family, st) {
  const w = new ListWidget();
  const budget = st.settings.budget || 0;
  const pct = budget ? Math.min(100, (st.sum.total / budget) * 100) : 0;
  const white = new Color("#FFFFFF");
  if (family === "accessoryInline") {
    w.addText(Core.fmtCompact(st.sum.total) + " this month");
    return w;
  }
  if (family === "accessoryCircular") {
    try {
      const ring = w.addProgress(pct, { style: "circular", progressColor: white, trackColor: new Color("#FFFFFF", 0.28), thickness: 5 });
      ring.size = new Size(54, 54);
      const t = ring.addText(Math.round(pct) + "%"); t.font = FONT.hero(14); t.textColor = white;
    } catch (e) {
      const t = w.addText(Core.fmtCompact(st.sum.total)); t.font = FONT.hero(13); t.centerAlignText();
    }
    return w;
  }
  // accessoryRectangular
  const a = w.addText("Spend · " + Core.monthName(st.now)); a.font = FONT.label(11); a.textOpacity = 0.8;
  const b = w.addText(Core.fmtINR(st.sum.total)); b.font = FONT.hero(20); b.minimumScaleFactor = 0.7; b.lineLimit = 1;
  const c = w.addText(st.sum.today ? Core.fmtINR(st.sum.today) + " today" : daysLeftText(st.sum)); c.font = FONT.label(11); c.textOpacity = 0.8;
  try { if (budget) w.addProgress(pct, { style: "linear", progressColor: white, trackColor: new Color("#FFFFFF", 0.28), thickness: 3 }); } catch (e) {}
  return w;
}

function buildWidget(family, st, param) {
  const p = String(param || "").toLowerCase();
  const style = p.includes("flat") ? "flat" : "aurora";
  const art = p.includes("readable") ? { scrimBottom: 0.5, scrimTop: 0.3 } : undefined; // darker pool behind the text
  FONT = pickFont(param, st.settings);
  let w;
  if (family && family.startsWith("accessory")) w = buildAccessory(family, st);
  else if (family === "large" || family === "extraLarge") w = buildLarge(st, art);
  else if (family === "small") w = buildSmall(st, style, art);
  else w = buildMedium(st, style, art);
  // Earliest eligible refresh. Scriptable cannot force a WidgetKit reload on ingest.
  w.refreshAfterDate = new Date(Date.now() + 5 * 60 * 1000);
  return w;
}

// ---------------------------------------------------------------- dashboard (WebView)
function dashboardData(st) {
  const now = st.now, todayMs = now.getTime();
  const sums = {
    week: Core.summarize(st.ledger, Core.rangeFor("week", now), now),
    month: st.sum,
    year: Core.summarize(st.ledger, Core.rangeFor("year", now), now),
  };
  const labels = {
    week: "This week",
    month: Core.monthName(now),
    year: String(now.getFullYear()),
  };
  const data = { demo: st.demo, cats: {}, order: Core.CATEGORIES.map(c => c.id), ranges: {}, gradients: {} };
  Core.CATEGORIES.forEach(c => data.cats[c.id] = { name: c.name, color: c.color, archived: !!c.archived });
  for (const k of Object.keys(sums)) {
    data.ranges[k] = Dash.rangeData(Core, sums[k], labels[k], todayMs);
    data.gradients[k] = Art.gradientCss(Art.gradientSpec(Core.sharesFor(sums[k])));
  }
  return data;
}

async function showDashboard(st) {
  const html = Dash.dashboardHtml(dashboardData(st));
  if (st.demo) return WebView.loadHTML(html, null, new Size(390, 844), false);

  const view = new WebView();
  // Verify the real page just as SpendCheck does. Give the sheet time to
  // appear before opening a long-lived Scriptable completion callback.
  let closed;
  try {
    await view.loadHTML(html);
    const ready = await view.evaluateJavaScript(
      '!!(document.getElementById("hTotal").textContent && document.getElementById("add") && typeof window.listenForSpendAction === "function")'
    );
    if (!ready) return backupDashboard(st);
    closed = Promise.resolve(view.present(false)).then(() => null);
    const shown = new Promise(resolve => Timer.schedule(600, false, () => resolve(true)));
    if (!await Promise.race([closed, shown])) return;
  } catch (error) {
    console.error(String(error));
    return backupDashboard(st);
  }
  let update = "";
  for (;;) {
    const tap = view.evaluateJavaScript(update + "window.listenForSpendAction(completion)", true);
    const action = await Promise.race([closed, tap]);
    if (!action) return;
    let editor = false;
    if (action.type === "expense") await runAdd(action);
    else if (action.type === "category") {
      await saveCategory(action);
      editor = true;
    }
    else if (action === "entries") await manageEntries();
    else if (action === "budget") await runSettings(await loadState(false));
    else if (action === "previews") await previews();
    else if (action === "review") await runReview(await loadState(false));
    else return;
    const fresh = dashboardData(await loadState(false));
    update = "window.updateSpend(" + JSON.stringify(fresh) + ");";
    if (editor) update += "window.editCategories();";
  }
}

// The same static presentation path as the display check, with real totals.
async function backupDashboard(st) {
  const data = dashboardData(st);
  data.demo = true; // Hide live controls in the static page.
  const html = Dash.dashboardHtml(data).replace("<h1>Spend demo</h1>", "<h1>Spend</h1>");
  await actionMenu("Spend", Core.fmtINR(st.sum.total) + " this month", [
    ["View dashboard", () => WebView.loadHTML(html, null, new Size(390, 844), false)],
    ["Add expense", () => runAdd({})],
    ["Manage entries", manageEntries],
  ]);
}

// ---------------------------------------------------------------- review (teach the app what a payee is)
if (Core) {
  const categories = JSON.parse(await readText("categories.json", "{}"));
  applyCategories(categories);
}
const pickable = () => Core.CATEGORIES.filter(c => c.id !== "review" && !c.archived);
function when(ts) {
  const d = new Date(ts), df = new DateFormatter(); df.dateFormat = "d MMM, h:mm a";
  return df.string(d);
}
async function runReview(st) {
  const items = st.sum.review.items.slice();
  if (!items.length) { await note("All caught up", "Nothing needs a category."); return; }
  const rules = st.rules, overrides = st.overrides;
  for (const t of items) {
    const name = t.payee || t.vpa || "Unknown payee";
    const a = new Alert();
    a.title = Core.fmtINR(t.amount, { paise: true }) + " · " + name;
    a.message = when(t.ts) + " · " + t.channel.toUpperCase() + (t.account ? " · A/c " + t.account : "") + "\nWhat was this?";
    pickable().forEach(c => a.addAction(c.name));
    a.addCancelAction("Skip");
    const i = await a.presentSheet();
    if (i < 0) continue;
    const cat = pickable()[i].id;
    const key = Core.payeeKey(t.payee);
    if (!key) { overrides[t.id] = cat; }
    else {
      const ceil = Core.suggestCeiling(t.amount);
      const b = new Alert();
      b.title = "Remember " + name + "?";
      b.message = "Mark it as " + Core.CAT[cat].name + ".\nIf " + name + " is a person who is sometimes a shop, choose the amount limit.";
      b.addAction("Always");
      b.addAction("Only under " + Core.fmtINR(ceil));
      b.addAction("Just this time");
      const r = await b.presentAlert();
      if (r === 0) { rules.payees[key] = { cat }; if (t.vpa) rules.vpas[t.vpa] = cat; }
      else if (r === 1) rules.payees[key] = { cat, maxAmount: ceil };
      else overrides[t.id] = cat;
    }
    writeText("rules.json", JSON.stringify(rules, null, 1));
    writeText("overrides.json", JSON.stringify(overrides));
  }
  await note("Saved", "Widgets will pick up the new categories on their next refresh.");
}

async function note(title, message) {
  const a = new Alert(); a.title = title; a.message = message; a.addAction("OK"); await a.presentAlert();
}

// ---------------------------------------------------------------- add expense (cash, or anything with no SMS)
async function runAdd(q) {
  let amount = parseFloat(String(q.amount || "").replace(/,/g, ""));
  let cat = q.cat && Core.CAT[q.cat] && !Core.CAT[q.cat].archived ? q.cat : null;
  let label = q.note || "";
  if (!(amount > 0)) {
    const a = new Alert(); a.title = "Add expense";
    const f1 = a.addTextField("Amount in ₹", ""); if (f1.setDecimalPadKeyboard) f1.setDecimalPadKeyboard();
    a.addAction("Next"); a.addCancelAction("Cancel");
    if ((await a.presentAlert()) < 0) return;
    amount = parseFloat(a.textFieldValue(0).replace(/,/g, ""));
    if (!(amount > 0)) { await note("Not added", "Enter an amount."); return; }
  }
  if (!cat) {
    const s = new Alert(); s.title = Core.fmtINR(amount, { paise: true }) + (label ? " · " + label : "");
    s.message = "Pick a category";
    pickable().forEach(c => s.addAction(c.name)); s.addCancelAction("Cancel");
    const i = await s.presentSheet(); if (i < 0) return;
    cat = pickable()[i].id;
  }
  await appendInbox(new Date().toISOString(), "Spent Rs." + amount + " At " + (label || "Expense") + " [manual:" + cat + "]");
  if (!q.amount) await note("Added", Core.fmtINR(amount, { paise: true }) + " · " + Core.CAT[cat].name);
}

// ---------------------------------------------------------------- Shortcut ingest (optional instant notification)
async function runIngest(textIn) {
  const raw = String(textIn || "").trim();
  if (!raw) return "empty";
  const p = Core.parseSms(raw);
  if (!p) return "ignored"; // OTPs, failed payments, promos: never stored
  const now = new Date();
  const inbox = await readText("inbox.log", "");
  const ledger = Core.buildLedger(inbox, {}, {});
  if ((p.ref && ledger.some(t => t.ref === p.ref)) || Core.isDuplicate(ledger, p, now.getTime())) return "duplicate";
  await appendInbox(now.toISOString(), raw);
  if (p.direction !== "debit") return "credit saved";
  const st = await loadState(false);
  const t = st.ledger.find(x => x.ts === now.getTime() && x.text === p.text);
  if (!t) return "duplicate";
  const name = t.payee || t.vpa || "Unknown";
  const line = Core.fmtINR(t.amount, { paise: true }) + " · " + name + " · " + (t.needsReview ? "needs a category" : Core.CAT[t.cat].name);
  if (t.needsReview) {
    const n = new Notification();
    n.title = Core.fmtINR(t.amount, { paise: true }) + " to " + name;
    n.body = "Tap to choose a category";
    n.openURL = link("review");
    await n.schedule();
  }
  return line + " · Month total " + Core.fmtINR(st.sum.total, { paise: true });
}

// ---------------------------------------------------------------- settings + menu
async function runSettings(st) {
  const a = new Alert(); a.title = "Settings";
  a.message = "Monthly budget and the day your month starts (1 to 28).";
  const f1 = a.addTextField("Monthly budget in ₹", String(st.settings.budget || "")); if (f1.setNumberPadKeyboard) f1.setNumberPadKeyboard();
  const f2 = a.addTextField("Month starts on day", String(st.settings.monthStartDay || 1)); if (f2.setNumberPadKeyboard) f2.setNumberPadKeyboard();
  a.addAction("Save"); a.addCancelAction("Cancel");
  if ((await a.presentAlert()) < 0) return;
  const budget = parseFloat(a.textFieldValue(0).replace(/,/g, "")) || 0;
  const day = Math.min(28, Math.max(1, parseInt(a.textFieldValue(1), 10) || 1));
  writeText("settings.json", JSON.stringify({ budget, monthStartDay: day }));
}

async function deletionHistory() {
  return JSON.parse(await readText("deleted.json", "[]"));
}

async function chooseExpense(entries) {
  for (let offset = 0; offset < entries.length; offset += 10) {
    const page = entries.slice(offset, offset + 10);
    const a = new Alert();
    a.title = "Choose an expense";
    for (const t of page) a.addAction(expenseLabel(t));
    if (offset + page.length < entries.length) a.addAction("Older entries");
    a.addCancelAction("Cancel");
    const i = await a.presentSheet();
    if (i < 0) return null;
    if (i < page.length) return page[i];
  }
}

function expenseLabel(t) {
  return Core.fmtINR(t.amount, { paise: true }) + " · " + (t.payee || t.vpa || Core.CAT[t.cat].name)
    + " · " + new Date(t.ts).toLocaleString();
}

async function manageEntries() {
  const { ledger, batches, sum } = await loadState(false);
  const entries = ledger.filter(t => t.direction === "debit").reverse();
  const last = batches[batches.length - 1];
  const a = new Alert();
  a.title = "Manage entries";
  a.addAction("Delete one expense");
  a.addAction("Clear this month");
  if (last) a.addAction("Undo last deletion");
  a.addCancelAction("Cancel");
  const i = await a.presentSheet();
  if (i < 0) return;
  const next = batches.slice();
  const confirm = new Alert();
  if (i === 2) {
    confirm.title = "Restore deleted entries?";
    confirm.message = last.label;
    confirm.addAction("Restore");
    next.pop();
  } else {
    const month = entries.filter(t => t.ts >= sum.range.start && t.ts < sum.range.end);
    if (!(i === 0 ? entries : month).length) return note("No expenses", "Nothing to delete.");
    const selected = i === 0 ? [await chooseExpense(entries)] : month;
    if (!selected[0]) return;
    const label = i === 0 ? expenseLabel(selected[0]) :
      month.length + " expenses totalling " + Core.fmtINR(sum.total, { paise: true })
      + " since " + sum.range.start.toLocaleDateString();
    confirm.title = i === 0 ? "Delete expense?" : "Clear this spending month?";
    confirm.message = label + "\n\n" + (i === 1 ? "Includes real payments and test entries. " : "")
      + "You can undo this in Manage entries.";
    confirm.addDestructiveAction(i === 0 ? "Delete" : "Clear this month");
    next.push({ ids: selected.map(t => t.id), label });
  }
  confirm.addCancelAction("Cancel");
  if (await confirm.presentAlert() !== 0) return;
  if (JSON.stringify(await deletionHistory()) !== JSON.stringify(batches))
    return note("Entries changed", "Open Manage entries again.");
  writeText("deleted.json", JSON.stringify(next));
}

async function actionMenu(title, message, items, cancel = "Back") {
  const sheet = new Alert();
  sheet.title = title;
  if (message) sheet.message = message;
  items.forEach(([label]) => sheet.addAction(label));
  sheet.addCancelAction(cancel);
  const choice = await sheet.presentSheet();
  if (choice < 0) return false;
  await items[choice][1]();
  return true;
}

async function previews() {
  await actionMenu("Previews", "", [
    ["Demo dashboard", async () => showDashboard(await loadState(true))],
    ["Small widget", async () => buildWidget("small", await loadState(false)).presentSmall()],
    ["Medium widget", async () => buildWidget("medium", await loadState(false)).presentMedium()],
    ["Large widget", async () => buildWidget("large", await loadState(false)).presentLarge()],
  ]);
}

function applyCategories(saved) {
  Object.values(saved).forEach(Core.applyCategory);
  const rank = c => Number.isInteger(c.rank) ? c.rank : Number.MAX_SAFE_INTEGER;
  Core.CATEGORIES.sort((a, b) => rank(a) - rank(b));
}

// Only category metadata changes. Archived IDs still resolve for old transactions.
async function saveCategory(action) {
  const saved = JSON.parse(await readText("categories.json", "{}"));
  const active = pickable().map(c => c.id);
  if (action.order) {
    const ids = action.order;
    if (!Array.isArray(ids) || ids.length !== active.length ||
        new Set(ids).size !== active.length || !ids.every(id => active.includes(id))) return;
    ids.forEach((id, rank) => {
      const {name, color} = Core.CAT[id];
      saved[id] = {id, name, color, rank};
    });
  } else {
    const old = action.id && Core.CAT[action.id];
    if (action.id && (!old || old.id !== action.id || old.id === "review")) return;
    if (action.archived && (!old || active.length <= 1)) return;
    const id = action.id || "custom" + Date.now().toString(36);
    const name = String(action.name ?? (old ? old.name : "")).trim();
    const color = action.color || (old && old.color);
    if (!name || name.length > 32 || !/^#[0-9a-f]{6}$/i.test(color)) return;
    if (Core.CATEGORIES.some(c => c.id !== id && c.name.toLowerCase() === name.toLowerCase()))
      return note("Category already exists", "Choose a different name.");
    saved[id] = {id, name, color, rank: old ? old.rank : undefined, archived: !!action.archived};
  }
  writeText("categories.json", JSON.stringify(saved));
  applyCategories(saved);
}

// ---------------------------------------------------------------- entry
const q = args.queryParameters || {};
if (importError) {
  const names = ["SpendCore", "SpendArt", "SpendDash"];
  if (config.runsInWidget) {
    const w = new ListWidget();
    w.addText("Spend: a script file is missing. Open Spend in Scriptable for details.");
    Script.setWidget(w);
  } else {
    const a = new Alert();
    a.title = "A Spend file is missing";
    a.message = String(importError.message || importError) +
      "\n\nIn the Scriptable app you need ALL of these scripts, with exactly these names:\nSpend, " + names.join(", ") +
      ".\n\nCopy the missing .js file into iCloud Drive/Scriptable (same folder as Spend.js), wait until it finishes downloading, then run Spend again.";
    a.addAction("OK");
    await a.presentAlert();
  }
} else if (config.runsInWidget) {
  const st = await loadState(false);
  const demo = st.sum.count === 0 && String(args.widgetParameter || "").toLowerCase().includes("demo");
  const state = demo ? await loadState(true) : st;
  Script.setWidget(buildWidget(config.widgetFamily || "medium", state, args.widgetParameter));
} else if (typeof args.shortcutParameter === "string" && args.shortcutParameter.length) {
  Script.setShortcutOutput(await runIngest(args.shortcutParameter));
} else if (q.mode === "backup" || (typeof Script.name === "function" && Script.name() === "SpendBackup")) {
  await backupDashboard(await loadState(false));
} else if (q.mode === "review") {
  await runReview(await loadState(false));
} else if (q.mode === "add") {
  await runAdd(q);
} else {
  await showDashboard(await loadState(false));
}
Script.complete();
