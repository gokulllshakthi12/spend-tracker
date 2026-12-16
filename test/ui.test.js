// Run: node spend/test/ui.test.js
// Executes the real Spend.js against a mock of the Scriptable runtime and checks every widget family, the
// Shortcut ingest path, the review flow and add-expense. Mocks only cover what Spend.js uses.
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

let pass = 0, fail = 0;
const results = [];
function t(name, fn) { results.push([name, fn]); }

// ---------------------------------------------------------------- Scriptable mock
class Color {
  constructor(hex, a) { this.hex = hex; this.a = a === undefined ? 1 : a; }
  static dynamic(l, d) { const c = new Color(d.hex, d.a); c.light = l; return c; }
  static white() { return new Color("#FFFFFF"); }
}
class Size { constructor(w, h) { this.width = w; this.height = h; } }
class Rect { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } }
class DrawContext {
  constructor() { this.ops = 0; this.size = new Size(0, 0); }
  setFillColor() {} fillRect() { this.ops++; } fillEllipse() { this.ops++; }
  getImage() { return { drawn: this.ops, w: this.size.width, h: this.size.height }; }
}
const Font = new Proxy(function Font(n, s) { this.name = n; this.size = s; }, { get: (t, name) => (name in t ? t[name] : (size) => ({ name, size })) });

class El {
  constructor(kind, props) { this.kind = kind; this.children = []; Object.assign(this, props || {}); }
  _add(kind, props) { const e = new El(kind, props); this.children.push(e); return e; }
  addText(s) { const e = this._add("text", { text: s }); e.rightAlignText = e.centerAlignText = e.leftAlignText = () => {}; return e; }
  addStack() { const e = this._add("stack"); e.layoutHorizontally = e.layoutVertically = e.centerAlignContent = e.topAlignContent = e.bottomAlignContent = () => {}; e.setPadding = () => {}; return e; }
  addSpacer(n) { return this._add("spacer", { n }); }
  addImage(img) { const e = this._add("image", { img }); e.applyFittingContentMode = e.applyFillingContentMode = () => {}; return e; }
  addProgress(v, o) { const e = this._add("progress", { v, o }); e.addText = s => El.prototype.addText.call(e, s); return e; }
  setPadding() {}
  presentSmall() { return Promise.resolve(); } presentMedium() { return Promise.resolve(); } presentLarge() { return Promise.resolve(); }
  walk(fn) { fn(this); this.children.forEach(c => c.walk(fn)); }
  texts() { const out = []; this.walk(e => { if (e.kind === "text") out.push(e.text); }); return out; }
}
class ListWidget extends El { constructor() { super("widget"); } }

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "spend-"));
const FM = {
  documentsDirectory: () => tmp, joinPath: (a, b) => path.join(a, b),
  fileExists: p => fs.existsSync(p), readString: p => fs.readFileSync(p, "utf8"),
  writeString: (p, s) => fs.writeFileSync(p, s), createDirectory: (p) => fs.mkdirSync(p, { recursive: true }),
  isFileStoredIniCloud: () => false, isFileDownloaded: () => true, downloadFileFromiCloud: async () => {},
};
let queue = []; // scripted answers for Alert.presentSheet / presentAlert
let alertsSeen = [];
class Alert {
  constructor() { this.actions = []; this.fields = []; this.title = ""; this.message = ""; }
  addDestructiveAction(s) { this.addAction(s); }
  addAction(s) { this.actions.push(s); } addCancelAction(s) { this.cancel = s; }
  addTextField(ph, v) { const f = { ph, v, setDecimalPadKeyboard() {}, setNumberPadKeyboard() {} }; this.fields.push(f); return f; }
  textFieldValue(i) { return this._vals ? this._vals[i] : this.fields[i].v; }
  async _ans() { alertsSeen.push(this); const a = queue.shift(); if (typeof a === "string") { assert.ok(this.actions.includes(a), a); return this.actions.indexOf(a); } if (a && a.vals) this._vals = a.vals; return a === undefined ? -1 : (typeof a === "object" ? a.i : a); }
  presentSheet() { return this._ans(); } presentAlert() { return this._ans(); }
}
let notifications = [];
class Notification { async schedule() { notifications.push(this); } }
class DateFormatter { string(d) { return d.toISOString(); } }
let webviews = [], ready = true;
let taps = [], updates = [];
class WebView {
  static async loadHTML(html) { webviews.push(html); }
  async loadHTML(html) { webviews.push(html); }
  present() { assert.ok(this.checked); return new Promise(resolve => { this.close = resolve; }); }
  async evaluateJavaScript(code, callback) {
    if (!callback) { this.checked = true; return ready; }
    assert.ok(callback && code.endsWith("window.listenForSpendAction(completion)"));
    if (code.startsWith("window.updateSpend(")) updates.push(code);
    if (taps.length) return taps.shift();
    this.close();
    return new Promise(() => {});
  }
}

let setWidget = null, shortcutOut = null;
Object.assign(globalThis, {
  Timer: { schedule: (_, repeat, fn) => { assert.strictEqual(repeat, false); fn(); } },
  Color, Size, Rect, DrawContext, Font, ListWidget, Alert, Notification, DateFormatter, WebView,
  FileManager: { iCloud: () => FM, local: () => FM },
  URLScheme: { forRunningScript: () => "scriptable:///run?scriptName=Spend" },
  Script: { setWidget: w => { setWidget = w; }, complete: () => {}, setShortcutOutput: s => { shortcutOut = s; } },
  importModule: name => require(path.join(__dirname, "..", name + ".js")),
});

const src = fs.readFileSync(path.join(__dirname, "..", "Spend.js"), "utf8");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
async function run(opts) {
  setWidget = null; shortcutOut = null;
  globalThis.config = { runsInWidget: !!opts.family, widgetFamily: opts.family || null };
  globalThis.args = { queryParameters: opts.q || {}, widgetParameter: opts.param || null, shortcutParameter: opts.sms };
  await new AsyncFunction(src)();
  return { widget: setWidget, out: shortcutOut };
}

const SMS = "Sent Rs.20.00 From HDFC Bank A/C *1234 To GOKUL K On 22/12/26 Ref 636912345678 Not You? Call 18002586161";

// ---------------------------------------------------------------- tests
t("every widget family renders with demo data", async () => {
  for (const family of ["small", "medium", "large", "accessoryCircular", "accessoryRectangular", "accessoryInline"]) {
    const { widget } = await run({ family, param: "demo" });
    assert.ok(widget, family + " produced no widget");
    const txt = widget.texts().join(" | ");
    console.log("      " + family.padEnd(22) + txt.slice(0, 120));
    assert.ok(widget.refreshAfterDate instanceof Date, family + " has no refreshAfterDate");
  }
});
function amountParts(widget) {
  let row;
  widget.walk(e => {
    if (e.kind === "stack" && e.children[0]?.text === "₹") row = e;
  });
  assert.ok(row, "missing total row");
  return row.children.filter(c => c.kind === "text");
}
const amountText = w => amountParts(w).map(c => c.text).join("");

t("Home Screen totals pair a smaller regular rupee with rounded bold digits", async () => {
  for (const family of ["small", "medium", "large", "extraLarge"]) {
    const { widget } = await run({ family });
    const [symbol, digits] = amountParts(widget);
    assert.strictEqual(symbol.font.name, "regularSystemFont");
    assert.strictEqual(symbol.font.size, family === "small" ? 29 : 35);
    assert.strictEqual(digits.font.name, "boldRoundedSystemFont");
    assert.strictEqual(digits.font.size, family === "small" ? 36 : 44);
    assert.strictEqual(amountText(widget), "₹0");
  }
});
t("small widget shows total and a gradient background", async () => {
  const { widget } = await run({ family: "small", param: "demo" });
  assert.ok(widget.backgroundImage && widget.backgroundImage.drawn > 100, "gradient not drawn");
  assert.ok(/^₹[\d,]+$/.test(amountText(widget)));
  const flat = (await run({ family: "small", param: "demo flat" })).widget;
  assert.ok(!flat.backgroundImage && flat.backgroundColor, "flat variant should use a colour");
});
t("no bar charts anywhere: small and medium have no image elements besides the gradient background", async () => {
  for (const family of ["small", "medium", "large"]) {
    const { widget } = await run({ family, param: "demo" });
    let images = 0; widget.walk(e => { if (e.kind === "image") images++; });
    assert.strictEqual(images, 0, family + " has " + images + " image elements");
  }
});
t("font choice via widget parameter", async () => {
  const rounded = (await run({ family: "small", param: "demo" })).widget;
  const sf = (await run({ family: "small", param: "demo sf" })).widget;
  const av = (await run({ family: "small", param: "demo avenir" })).widget;
  const hero = w => amountParts(w)[1].font;
  assert.strictEqual(hero(rounded).name, "boldRoundedSystemFont");
  assert.strictEqual(hero(sf).name, "boldSystemFont");
  assert.strictEqual(hero(av).name, "AvenirNext-Bold");
});
t("empty state is friendly, not broken", async () => {
  const { widget } = await run({ family: "medium" });
  assert.strictEqual(amountText(widget), "₹0");
  assert.ok(widget.texts().some(s => /Waiting for your first transaction/.test(s)));
});
t("Spend opens directly and settings leads to previews", async () => {
  alertsSeen = [];
  taps = ["previews"];
  queue = [-1];
  await run({});
  assert.ok(webviews.at(-1).includes('aria-label="Add expense"'));
  assert.deepStrictEqual(alertsSeen.map(a => a.title), ["Previews"]);
});
t("Shortcut ingest appends, parses, notifies for unknown payee, dedupes", async () => {
  notifications = [];
  const first = await run({ sms: SMS });
  assert.ok(first.out.includes("Month total ₹20"), first.out);
  const fresh = (await run({ family: "medium" })).widget;
  assert.strictEqual(amountText(fresh), "₹20");
  assert.ok(Math.abs(fresh.refreshAfterDate - Date.now() - 300000) < 5000);
  assert.ok(/₹20 · Gokul K · needs a category/.test(first.out), first.out);
  assert.strictEqual(notifications.length, 1);
  assert.ok(/mode=review/.test(notifications[0].openURL));
  const inbox = fs.readFileSync(path.join(tmp, "spend", "inbox.log"), "utf8");
  assert.ok(inbox.includes("636912345678") && inbox.includes("@@@@"));
  const again = await run({ sms: SMS });
  assert.strictEqual(again.out, "duplicate");
  assert.strictEqual((await run({ sms: "123456 is your OTP" })).out, "ignored");
});
t("Review appears with the pending count", async () => {
  alertsSeen = [];
  queue = [-1];
  await run({});
  assert.ok(webviews.at(-1).includes('"review":{"count":1}'));
  assert.strictEqual(alertsSeen.length, 0);
});
t("known merchant gets a category without a notification", async () => {
  notifications = [];
  const r = await run({ sms: "Spent Rs.342.00 On HDFC Bank Card x1234 At SWIGGY On 2026-12-22:13:12:11. Avl Lmt Rs.98,000." });
  assert.ok(/Cafes & Food/.test(r.out), r.out);
  assert.strictEqual(notifications.length, 0);
});
t("review flow: 'Only under' saves a capped payee rule and the widget recolours", async () => {
  // the first review item is Gokul K (₹20). Pick Cafes & Food (index 0), then 'Only under ₹...' (index 1).
  queue = [0, 1];
  alertsSeen = [];
  await run({ q: { mode: "review" } });
  const rules = JSON.parse(fs.readFileSync(path.join(tmp, "spend", "rules.json"), "utf8"));
  assert.deepStrictEqual(rules.payees["gokul k"], { cat: "food", maxAmount: 100 }, JSON.stringify(rules));
  const { widget } = await run({ family: "large" });
  assert.ok(widget.texts().some(s => /Cafes & Food/.test(s)), widget.texts().join("|"));
});
t("a large transfer to the same person is NOT called tea", async () => {
  await run({ sms: "Sent Rs.5000.00 From HDFC Bank A/C *1234 To GOKUL K On 22/12/26 Ref 636912399999 Not You? Call 1800" });
  const { widget } = await run({ family: "large" });
  assert.ok(widget.texts().some(s => /to review/.test(s)), widget.texts().join("|"));
});
t("add expense via URL params works silently and via prompts", async () => {
  await run({ q: { mode: "add", amount: "50", cat: "transport", note: "Auto" } });
  assert.ok(fs.readFileSync(path.join(tmp, "spend", "inbox.log"), "utf8").includes("[manual:transport]"));
  queue = [{ i: 0, vals: ["120.50"] }, 0]; // fields, then category 0 = food
  await run({ q: { mode: "add" } });
  assert.ok(fs.readFileSync(path.join(tmp, "spend", "inbox.log"), "utf8").includes("Spent Rs.120.5 At Expense [manual:food]"));
});
t("two quick payments with different references both reach the next widget", async () => {
  const first = await run({ sms: SMS.replace("636912345678", "636912345680").replace("20.00", "71.00") });
  const next = await run({ sms: SMS.replace("636912345678", "636912345681").replace("20.00", "71.00") });
  const total = result => Number(result.out.split("Month total ₹")[1].replace(/,/g, ""));
  assert.strictEqual(total(next) - total(first), 71);
  const fresh = (await run({ family: "medium" })).widget;
  assert.strictEqual(amountText(fresh), require("../SpendCore").fmtINR(total(next)));
});
t("cancel, delete one, clear month and undo without losing new payments", async () => {
  const total = async () => amountText((await run({ family: "medium" })).widget);
  const manage = async (...answers) => { taps = ["entries"]; queue = [...answers]; await run({}); };
  const before = await total();
  await manage(0, 0, -1);
  assert.strictEqual(await total(), before);
  await manage(0, 0, 0);
  assert.notStrictEqual(await total(), before);
  await manage(2, 0);
  assert.strictEqual(await total(), before);
  await manage(1, 0);
  assert.strictEqual(await total(), "₹0");
  await run({ q: { mode: "add", amount: "42", cat: "food", note: "Tea" } });
  assert.strictEqual(await total(), "₹42");
  await manage(2, 0);
  assert.strictEqual(await total(), require("../SpendCore").fmtINR(Number(before.replace(/[₹,]/g, "")) + 42));
});
t("Add updates the open dashboard", async () => {
  updates = [];
  taps = [{ type: "expense", amount: 87, cat: "food" }];
  await run({});
  assert.strictEqual(updates.length, 1);
  assert.ok(updates[0].includes('"amount":87'));
});
t("custom categories and edited colours survive a fresh import", async () => {
  updates = [];
  taps = [{ type: "category", name: "Fitness", color: "#aa00bb" },
    { type: "category", id: "food", color: "#012345" }];
  queue = [];
  await run({});
  assert.ok(updates[0].includes("window.editCategories()"));
  const saved = JSON.parse(fs.readFileSync(path.join(tmp, "spend", "categories.json")));
  const id = Object.keys(saved).find(key => key.startsWith("custom"));
  delete require.cache[require.resolve("../SpendCore")];
  taps = [{ type: "expense", amount: 1234, cat: id }];
  await run({});
  delete require.cache[require.resolve("../SpendCore")];
  await run({});
  const data = JSON.parse(webviews.at(-1).match(/let D = (.*);/)[1]);
  assert.strictEqual(data.cats.food.color, "#012345");
  assert.strictEqual(data.cats[id].color, "#aa00bb");
  assert.strictEqual(data.ranges.month.byCat.find(c => c.id === id).amount, 1234);
  assert.ok(data.ranges.month.recent.some(t => t.payee === "Fitness"));
  assert.ok((await run({family:"medium"})).widget.backgroundImage);
});

t("category changes preserve the original expense files and historical totals", async () => {
  const dir = path.join(tmp, "spend");
  const snapshot = () => fs.readdirSync(dir).filter(f => f !== "categories.json").sort()
    .map(f => [f,fs.readFileSync(path.join(dir,f),"utf8")]);
  const before = snapshot();
  const data = () => JSON.parse(webviews.at(-1).match(/let D = (.*);/)[1]);
  const original = data();
  const ids = original.order.filter(id => id !== "review").reverse();
  const custom = ids[0];
  const reload = async () => { delete require.cache[require.resolve("../SpendCore")]; await run({}); };
  taps = [{type:"category", id:"food", name:"Dining", color:"#ffffff"},
    {type:"category", order:ids}, {type:"category", id:custom, archived:true}];
  await run({});
  await reload();
  assert.deepStrictEqual(data().order.filter(id => id !== "review"), ids);
  assert.strictEqual(data().cats.food.name, "Dining");
  assert.ok(data().cats[custom].archived);
  assert.deepStrictEqual(data().ranges.month.byCat, original.ranges.month.byCat);
  assert.strictEqual(data().ranges.month.total, original.ranges.month.total);
  taps = [{type:"category", id:custom, name:"Sports", color:"#123456"}];
  await run({});
  await reload();
  assert.strictEqual(data().cats[custom].archived, false);
  assert.ok(data().ranges.month.recent.some(t => t.payee === "Sports"));
  assert.deepStrictEqual(snapshot(), before);
});

t("failed readiness falls back to static live totals with no demo controls", async () => {
  ready = false;
  queue = ["View dashboard"];
  try { await run({}); } finally { ready = true; }
  const html = webviews.at(-1);
  assert.ok(html.includes("<h1>Spend</h1>") && !html.includes('id="add"'));
  assert.ok(html.includes('"amount":1234'));
});

t("dashboard HTML is produced with three ranges", async () => {
  webviews = [];
  queue = [-1];
  await run({ q: { mode: "dashboard" } });
  assert.strictEqual(webviews.length, 1);
  const html = webviews[0];
  assert.ok(html.includes("<!doctype html>") && html.includes('"week"') && html.includes('"year"'));
  fs.mkdirSync(path.join(__dirname, "..", "preview"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "..", "preview", "dashboard-real-data.html"), html);
});
t("demo dashboard writes a previewable HTML file", async () => {
  webviews = [];
  taps = ["previews"];
  queue = ["Demo dashboard"];
  await run({});
  const html = webviews[webviews.length - 1];
  assert.ok(html, "no demo dashboard");
  fs.writeFileSync(path.join(__dirname, "..", "preview", "dashboard-demo.html"), html);
});

(async () => {
  for (const [name, fn] of results) {
    try { await fn(); pass++; console.log("  ok  " + name); }
    catch (e) { fail++; console.log("FAIL  " + name + "\n      " + (e.stack || e.message).split("\n").slice(0, 4).join("\n      ")); }
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
