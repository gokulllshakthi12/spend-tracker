// SpendCore.js: pure logic for the Spend tracker (no UI). Runs in Scriptable and in Node.
// Parses raw bank SMS text -> transactions, categorizes them, and summarizes a period.

// ---------------------------------------------------------------- categories
const CATEGORIES = [
  { id: "food",          name: "Cafes & Food",       short: "Food",      color: "#FF9F0A", symbol: "cup.and.saucer.fill" },
  { id: "clothes",       name: "Clothes & Shopping", short: "Shopping",  color: "#0A84FF", symbol: "tshirt.fill" },
  { id: "groceries",     name: "Groceries",          short: "Groceries", color: "#30D158", symbol: "basket.fill" },
  { id: "transport",     name: "Transport",          short: "Transport", color: "#40C8E0", symbol: "car.fill" },
  { id: "bills",         name: "Bills & Utilities",  short: "Bills",     color: "#BF5AF2", symbol: "bolt.fill" },
  { id: "entertainment", name: "Entertainment",      short: "Fun",       color: "#FF375F", symbol: "popcorn.fill" },
  { id: "health",        name: "Health",             short: "Health",    color: "#FF453A", symbol: "cross.case.fill" },
  { id: "travel",        name: "Travel",             short: "Travel",    color: "#5E5CE6", symbol: "airplane" },
  { id: "people",        name: "People",             short: "People",    color: "#FFD60A", symbol: "person.2.fill" },
  { id: "cash",          name: "Cash",               short: "Cash",      color: "#AC8E68", symbol: "banknote.fill" },
  { id: "review",        name: "Needs review",       short: "Review",    color: "#8E8E93", symbol: "questionmark.circle.fill" },
];
const CAT = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

// Keep IDs stable so changing a colour also updates past spending.
function applyCategory({ id, name, color, archived = false, rank }) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error("Invalid category colour");
  if (CAT[id] && CAT[id].id === id && id !== "review") {
    const c = CAT[id];
    if (typeof name === "string" && name.trim() && name.length <= 32 && name.trim() !== c.name)
      c.short = c.name = name.trim();
    Object.assign(c, {color, archived, rank});
    return;
  }
  if (!/^custom[0-9a-z]+$/.test(id) || typeof name !== "string" || !name.trim() || name.length > 32)
    throw new Error("Invalid category");
  const category = { id, name: name.trim(), short: name.trim(), color, archived, rank };
  CAT[id] = category;
  CATEGORIES.push(category);
}

// Built-in merchant keywords. Matched on word boundaries against payee + VPA.
const KEYWORDS = {
  food: ["swiggy", "zomato", "tea", "chai", "cafe", "coffee", "bakery", "restaurant", "biryani", "kitchen", "juice",
    "snacks", "pizza", "dominos", "mcdonalds", "kfc", "starbucks", "burger", "sweets", "dhaba", "canteen", "mess",
    "tiffin", "idli", "dosa", "bhavan", "eatery", "ice cream", "chaat", "foods", "food"],
  groceries: ["zepto", "blinkit", "bigbasket", "instamart", "dmart", "supermarket", "kirana", "provision", "grocery",
    "groceries", "vegetables", "fruits", "milk", "dairy", "fresh", "mart", "stores"],
  clothes: ["myntra", "ajio", "zara", "trends", "fashion", "textiles", "garments", "apparel", "tailor", "boutique",
    "uniqlo", "westside", "pantaloons", "amazon", "flipkart", "meesho", "nykaa", "readymade", "clothing", "wear"],
  transport: ["uber", "ola", "rapido", "metro", "petrol", "fuel", "bunk", "parking", "fastag", "cab", "bmtc", "ksrtc",
    "tnstc", "bus", "auto", "indian oil", "bharat petroleum", "hp petrol", "shell"],
  bills: ["jio", "airtel", "vodafone", "bsnl", "electricity", "bescom", "tneb", "tangedco", "water", "gas", "broadband",
    "fibernet", "recharge", "dth", "tata play", "insurance", "lic", "rent", "emi", "school", "college", "fees"],
  entertainment: ["netflix", "spotify", "hotstar", "bookmyshow", "prime video", "youtube", "inox", "pvr", "cinema",
    "movie", "steam", "playstation", "gaming", "theatre"],
  health: ["pharmacy", "medical", "apollo", "medplus", "1mg", "pharmeasy", "hospital", "clinic", "diagnostic", "dental",
    "netmeds", "doctor", "labs"],
  travel: ["irctc", "redbus", "makemytrip", "goibibo", "indigo", "air india", "airlines", "oyo", "yatra", "cleartrip",
    "ixigo", "hotel", "resort", "lodge"],
};

// ---------------------------------------------------------------- small helpers
function payeeKey(s) {
  return String(s || "").toLowerCase().replace(/\b(mr|mrs|ms|shri|smt)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
}
function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
function titleCase(s) {
  if (!s) return s;
  if (s !== s.toUpperCase() && s !== s.toLowerCase()) return s;
  return s.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
}
function groupIndian(intStr) {
  if (intStr.length <= 3) return intStr;
  const last3 = intStr.slice(-3);
  const rest = intStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return rest + "," + last3;
}
function fmtINR(n, opts) {
  const o = opts || {};
  const neg = n < 0 ? "-" : "";
  const v = Math.abs(n);
  const showPaise = o.paise && Math.abs(v - Math.round(v)) > 0.004;
  const fixed = showPaise ? v.toFixed(2) : String(Math.round(v));
  const [i, d] = fixed.split(".");
  return neg + "₹" + groupIndian(i) + (d ? "." + d : "");
}
function fmtCompact(n) {
  const v = Math.abs(n);
  const strip = x => x.replace(/\.0$/, "");
  if (v >= 1e7) return "₹" + strip((v / 1e7).toFixed(1)) + "Cr";
  if (v >= 1e5) return "₹" + strip((v / 1e5).toFixed(1)) + "L";
  if (v >= 1e3) return "₹" + strip((v / 1e3).toFixed(1)) + "k";
  return "₹" + Math.round(v);
}

// ---------------------------------------------------------------- SMS parsing
const OTP_RE = /\b(otp|one[- ]?time password|verification code|passcode|cvv)\b/i;
const IGNORE_RE = /\b(failed|declined|unsuccessful|reversed|reversal|will be (?:debited|charged)|is due|due on|reminder|requested money|collect request|pending)\b/i;
const DEBIT_RE = /\b(debited|debit|sent|spent|paid|withdrawn|purchase)\b/i;
const CREDIT_RE = /\b(credited|received|deposited|refunded|refund|cashback)\b/i;

function findAmount(text) {
  const re = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
    if (/(avl|avail|bal|limit|lmt|outstanding)/.test(before)) continue;
    return parseFloat(m[1].replace(/,/g, ""));
  }
  const m2 = text.match(/\b(?:debited|spent|sent|paid|withdrawn)\s+(?:by|for|with|of)?\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.[0-9]+)?)/i);
  if (m2) return parseFloat(m2[1].replace(/,/g, ""));
  return null;
}

function extractPayee(text) {
  let vpa = null, name = null;
  const vm = text.match(/\b([a-z0-9._\-]{2,}@[a-z][a-z0-9]{1,})\b/i);
  if (vm) vpa = vm[1].toLowerCase();
  const tries = [
    /\bVPA\s+[\w.\-]+@\w+\s*\(([^)]+)\)/i,
    /\bUPI\/(?:P2M|P2A|P2P)\/\d+\/([A-Za-z0-9 &.'\-]{2,40}?)(?=\s+(?:Not|If|Call|SMS|Avl|Bal|Ref)\b|\/|$)/i,
    /\b(?:trf|transfer(?:red)?)\s+to\s+(.+?)(?=\s+(?:Ref|UPI|on\s|If\s|Not\s|Call)|[.;]\s|$)/i,
    /\bTo\s+(.+?)\s+On\s+\d/i,
    /\bAt\s+(.+?)(?=\s+(?:On|Avl|Ref|Txn|Limit|using|via)\b|[.;]|$)/i,
    /[;,]\s*([A-Za-z][A-Za-z .&'\-]{1,40}?)\s+credited\b/i,
    /\bInfo:?\s*([^.\n]+)/i,
  ];
  for (const re of tries) {
    const m = text.match(re);
    if (m && m[1] && !/@/.test(m[1])) { name = m[1].trim().replace(/[.,;:]+$/, ""); break; }
  }
  if (!name && vpa) name = vpa.split("@")[0].replace(/[._\-]+/g, " ").replace(/\d{6,}/g, "").trim() || null;
  if (name) name = titleCase(name.replace(/^UPI[- ]/i, "").slice(0, 48));
  return { name, vpa };
}

// Returns a parsed transaction (without id/ts/category) or null when the text is not a completed spend/credit.
function parseSms(raw) {
  let text = String(raw || "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  let manualCat = null;
  const mm = text.match(/\[manual:([a-z0-9]+)\]/i);
  if (mm) { manualCat = mm[1].toLowerCase(); text = text.replace(mm[0], "").trim(); }
  if (OTP_RE.test(text) || IGNORE_RE.test(text)) return null;

  const d = text.search(DEBIT_RE), c = text.search(CREDIT_RE);
  if (d < 0 && c < 0) return null;
  const direction = (d >= 0 && (c < 0 || d < c)) ? "debit" : "credit";

  const amount = findAmount(text);
  if (!amount || amount <= 0 || amount > 1e7) return null;

  const { name, vpa } = extractPayee(text);
  const refm = text.match(/\b(\d{12})\b/);
  const accm = text.match(/(?:a\/c|acct|account|card)\s*(?:no\.?)?\s*[x*]+\s*(\d{3,4})/i);
  let channel = "other";
  if (/\bupi\b|\bvpa\b|@[a-z]/i.test(text)) channel = "upi";
  else if (/\bcard\b/i.test(text)) channel = "card";
  if (/\batm\b|\bwithdrawn\b/i.test(text)) channel = "atm";

  return {
    amount, direction, payee: name, vpa, ref: refm ? refm[1] : null,
    account: accm ? accm[1] : null, channel, manualCat, text,
  };
}

// ---------------------------------------------------------------- inbox + ledger
// inbox.log: records separated by a line "@@@@". First line = ISO timestamp, rest = SMS text.
function parseInbox(text) {
  const out = [];
  for (const chunk of String(text || "").split(/^@@@@\s*$/m)) {
    const lines = chunk.replace(/^\s+|\s+$/g, "").split(/\r?\n/);
    if (!lines.length || !lines[0]) continue;
    const ts = Date.parse(lines[0].trim());
    if (isNaN(ts)) continue;
    const body = lines.slice(1).join(" ").trim();
    if (body) out.push({ ts, text: body });
  }
  return out.sort((a, b) => a.ts - b.ts);
}

function suggestCeiling(amount) {
  return Math.max(100, Math.ceil((amount * 4) / 50) * 50);
}

function categorize(txn, rules, overrides) {
  const R = rules || {}, O = overrides || {};
  if (txn.manualCat && CAT[txn.manualCat]) return { cat: txn.manualCat, source: "manual" };
  if (O[txn.id] && CAT[O[txn.id]]) return { cat: O[txn.id], source: "override" };
  if (txn.vpa && R.vpas && R.vpas[txn.vpa] && CAT[R.vpas[txn.vpa]]) return { cat: R.vpas[txn.vpa], source: "vpa-rule" };
  const key = payeeKey(txn.payee);
  const pr = key && R.payees ? R.payees[key] : null;
  if (pr && CAT[pr.cat] && (!pr.maxAmount || txn.amount <= pr.maxAmount)) return { cat: pr.cat, source: "payee-rule" };
  if (txn.channel === "atm") return { cat: "cash", source: "builtin" };
  const hay = " " + payeeKey((txn.payee || "") + " " + (txn.vpa || "").replace(/[@._\-]/g, " ")) + " ";
  for (const [cat, words] of Object.entries(KEYWORDS)) {
    for (const w of words) if (hay.includes(" " + w + " ")) return { cat, source: "keyword" };
  }
  return { cat: "review", source: "none" };
}

// Different bank references identify separate payments, even seconds apart.
// Without a reference, only suppress matching alerts within two minutes.
function isDuplicate(ledger, p, ts) {
  if (p.manualCat) return false;
  for (let i = ledger.length - 1; i >= 0 && ts - ledger[i].ts < 120000; i--) {
    const t = ledger[i];
    if (t.manualCat || t.direction !== p.direction || t.amount !== p.amount) continue;
    if (t.ref && p.ref && t.ref !== p.ref) continue;
    if (!t.payee || !p.payee || payeeKey(t.payee) === payeeKey(p.payee)) return true;
  }
  return false;
}

function buildLedger(inboxText, rules, overrides) {
  const recs = parseInbox(inboxText);
  const seen = new Set();
  const out = [];
  for (const r of recs) {
    const p = parseSms(r.text);
    if (!p) continue;
    let id = p.manualCat ? "m" + hash(r.ts + p.text) : (p.ref ? "r" + p.ref : "h" + hash(p.text.toLowerCase()));
    // Preserve existing override keys for the first occurrence.
    if (!p.ref && !p.manualCat && seen.has(id)) id += "-" + r.ts;
    if (seen.has(id) || isDuplicate(out, p, r.ts)) continue;
    seen.add(id);
    const txn = Object.assign({ id, ts: r.ts }, p);
    const k = categorize(txn, rules, overrides);
    txn.cat = k.cat;
    if (p.manualCat && p.text.endsWith(" At Expense")) txn.payee = CAT[k.cat].name;
    txn.source = k.source;
    txn.needsReview = k.cat === "review";
    out.push(txn);
  }
  return out;
}

// ---------------------------------------------------------------- periods + summaries
function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

function rangeFor(kind, now, monthStartDay) {
  const sd = Math.min(Math.max(parseInt(monthStartDay || 1, 10), 1), 28);
  if (kind === "week") {
    const s = startOfDay(now);
    s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
    const e = new Date(s); e.setDate(e.getDate() + 7);
    return { kind, start: s, end: e, bucket: "day" };
  }
  if (kind === "year") {
    return { kind, start: new Date(now.getFullYear(), 0, 1), end: new Date(now.getFullYear() + 1, 0, 1), bucket: "month" };
  }
  let y = now.getFullYear(), m = now.getMonth();
  if (now.getDate() < sd) m -= 1;
  const s = new Date(y, m, sd), e = new Date(y, m + 1, sd);
  return { kind: "month", start: s, end: e, bucket: "day" };
}
function previousMonthRange(range) {
  const s = new Date(range.start.getFullYear(), range.start.getMonth() - 1, range.start.getDate());
  return { kind: "month", start: s, end: range.start, bucket: "day" };
}

function summarize(ledger, range, now) {
  const n = now || new Date();
  const startMs = range.start.getTime(), endMs = range.end.getTime();
  const inRange = ledger.filter(t => t.direction === "debit" && t.ts >= startMs && t.ts < endMs);

  const byId = {};
  for (const t of inRange) {
    const e = byId[t.cat] || (byId[t.cat] = { id: t.cat, amount: 0, count: 0 });
    e.amount += t.amount; e.count += 1;
  }
  const total = inRange.reduce((s, t) => s + t.amount, 0);
  const byCat = Object.values(byId)
    .sort((a, b) => (a.id === "review") - (b.id === "review") || b.amount - a.amount)
    .map(e => Object.assign(e, { share: total ? e.amount / total : 0 }));

  // buckets (days or months)
  const buckets = [];
  if (range.bucket === "day") {
    const days = Math.round((endMs - startMs) / 86400000);
    for (let i = 0; i < days; i++) {
      const d = new Date(range.start.getFullYear(), range.start.getMonth(), range.start.getDate() + i);
      buckets.push({ start: d.getTime(), total: 0, byCat: {} });
    }
    for (const t of inRange) {
      const i = Math.min(buckets.length - 1, Math.floor((startOfDay(new Date(t.ts)).getTime() - startMs) / 86400000 + 0.5));
      const b = buckets[Math.max(0, i)];
      b.total += t.amount; b.byCat[t.cat] = (b.byCat[t.cat] || 0) + t.amount;
    }
  } else {
    for (let i = 0; i < 12; i++) buckets.push({ start: new Date(range.start.getFullYear(), i, 1).getTime(), total: 0, byCat: {} });
    for (const t of inRange) {
      const b = buckets[new Date(t.ts).getMonth()];
      b.total += t.amount; b.byCat[t.cat] = (b.byCat[t.cat] || 0) + t.amount;
    }
  }

  const todayStart = startOfDay(n).getTime();
  const today = inRange.filter(t => t.ts >= todayStart && t.ts < todayStart + 86400000).reduce((s, t) => s + t.amount, 0);
  const daysTotal = Math.round((endMs - startMs) / 86400000);
  const daysElapsed = Math.min(daysTotal, Math.max(1, Math.floor((todayStart - startMs) / 86400000) + 1));
  const daysLeft = Math.max(0, daysTotal - daysElapsed);
  const review = inRange.filter(t => t.cat === "review");
  return {
    range, total, count: inRange.length, byCat, buckets,
    today, daysTotal, daysElapsed, daysLeft,
    pace: range.kind === "month" ? (total / daysElapsed) * daysTotal : null,
    dailyAvg: total / daysElapsed,
    review: { count: review.length, amount: review.reduce((s, t) => s + t.amount, 0), items: review },
    last: inRange.length ? inRange[inRange.length - 1] : null,
    recent: inRange.slice(-40).reverse(),
  };
}

function monthName(d) {
  return ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getMonth()];
}

// [{id, color, share}] largest first, for the gradient renderer.
function sharesFor(summary) {
  return summary.byCat.map(e => ({ id: e.id, color: CAT[e.id].color, share: e.share }));
}

// Demo data (December sample from the design brief) so you can preview the widgets before any real SMS exists.
function demoInbox(now) {
  const daily = [520, 410, 760, 640, 1210, 1080, 480, 2349, 690, 590, 830, 1639, 980, 430, 560, 620, 710, 520, 1720, 960, 380, 342];
  const n = Math.min(daily.length, now.getDate());
  const names = {
    food: ["Sri Murugan Tea Stall", "Swiggy", "Cafe Coffee Day", "Chai Point"], groceries: ["Zepto", "Blinkit", "DMart"],
    transport: ["Metro Card", "Uber", "Rapido"], clothes: ["Myntra", "Ajio"], bills: ["Airtel", "BESCOM"],
    people: ["Rahul S"], entertainment: ["BookMyShow"], health: ["Apollo Pharmacy"],
  };
  const cycle = ["food", "groceries", "food", "transport", "food", "clothes", "groceries", "food", "bills", "transport", "people", "food", "entertainment", "health"];
  let out = "";
  for (let d = 0; d < n; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), d + 1);
    const cat = d === 7 ? "clothes" : cycle[d % cycle.length];
    const list = names[cat];
    const a1 = Math.round(daily[d] * 0.65), a2 = daily[d] - a1;
    const t1 = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 12).toISOString();
    const t2 = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 19, 40).toISOString();
    out += `${t1}\nSpent Rs.${a1} At ${list[d % list.length]} [manual:${cat}]\n@@@@\n`;
    if (a2 > 0) out += `${t2}\nSpent Rs.${a2} At ${names.food[(d + 1) % names.food.length]} [manual:food]\n@@@@\n`;
  }
  // a couple of unrecognised payees so the "needs review" flow has something to show
  const rv = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 30).toISOString();
  out += `${rv}\nSent Rs.20.00 From HDFC Bank A/C *1234 To GOKUL K On 22/12/26 Ref 636912345601 Not You? Call 18002586161\n@@@@\n`;
  out += `${rv}\nSent Rs.480.00 From HDFC Bank A/C *1234 To RAMESH B On 22/12/26 Ref 636912345602 Not You? Call 18002586161\n@@@@\n`;
  return out;
}

module.exports = {
  applyCategory, CATEGORIES, CAT, KEYWORDS, payeeKey, hash, titleCase, fmtINR, fmtCompact, groupIndian,
  parseSms, parseInbox, isDuplicate, categorize, buildLedger, rangeFor, previousMonthRange, summarize,
  suggestCeiling, monthName, startOfDay, sharesFor, demoInbox,
};
