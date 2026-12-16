// Run: node spend/test/core.test.js   (no dependencies)
const assert = require("assert");
const C = require("../SpendCore.js");

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log("  ok  " + name); }
  catch (e) { fail++; console.log("FAIL  " + name + "\n      " + e.message); }
}

// Sample messages are modelled on common Indian bank alert styles. They are NOT verified against your banks.
const S = {
  hdfcSent: "Sent Rs.20.00 From HDFC Bank A/C *1234 To GOKUL K On 22/12/26 Ref 636912345678 Not You? Call 18002586161/SMS BLOCK UPI to 7308080808",
  hdfcVpa: "UPI txn: Rs.342.00 debited from A/c XX1234 to VPA swiggy@icici (SWIGGY) on 22-12-26. UPI Ref 636912345679. Avl Bal Rs.12,345.00",
  sbi: "Dear UPI user A/C X1234 debited by 20.0 on date 22Dec26 trf to GOKUL K Refno 636912345680. If not u? call 1800111109. -SBI",
  icici: "ICICI Bank Acct XX123 debited for Rs 1,899.00 on 22-Dec-26; MYNTRA DESIGNS credited. UPI:636912345681. Call 18002662 for dispute.",
  axis: "Rs 200.00 debited from A/c no. XX1234 on 22-12-26 12:45:11 UPI/P2M/636912345682/METRO CARD Not you? Call 1800",
  card: "Spent Rs.342.00 On HDFC Bank Card x1234 At SWIGGY On 2026-12-22:13:12:11. Avl Lmt Rs.98,000.",
  atm: "Rs 2000 withdrawn from ATM XYZ on 22-12-26 using card x1234. Avl Bal Rs.5000.",
  credit: "Credit Alert! Rs.5,000.00 credited to HDFC Bank A/c XX1234 on 22-12-26 by VPA friend@oksbi (RAHUL) UPI Ref 636912345683",
  otp: "123456 is your OTP for txn of Rs.500 at AMAZON. Do not share.",
  failed: "UPI txn of Rs.100 to GOKUL failed. Amount will be refunded.",
  promo: "Get a personal loan up to Rs.5,00,000 at 10.5%. Apply now!",
  future: "Rs.499 will be debited on 25-12-26 for your Netflix subscription.",
  balFirst: "Avl Bal Rs.9,000.00. Sent Rs.50.00 From HDFC Bank A/C *1234 To TEA STALL On 22/12/26 Ref 636912345684",
};

t("HDFC sent: amount, payee, ref, account", () => {
  const p = C.parseSms(S.hdfcSent);
  assert.strictEqual(p.amount, 20); assert.strictEqual(p.direction, "debit");
  assert.strictEqual(p.payee, "Gokul K"); assert.strictEqual(p.ref, "636912345678");
  assert.strictEqual(p.account, "1234"); assert.strictEqual(p.channel, "upi");
});
t("HDFC VPA: name in brackets, balance ignored", () => {
  const p = C.parseSms(S.hdfcVpa);
  assert.strictEqual(p.amount, 342); assert.strictEqual(p.payee, "Swiggy"); assert.strictEqual(p.vpa, "swiggy@icici");
});
t("SBI: amount without Rs, trf to payee", () => {
  const p = C.parseSms(S.sbi);
  assert.strictEqual(p.amount, 20); assert.strictEqual(p.payee, "Gokul K"); assert.strictEqual(p.ref, "636912345680");
});
t("ICICI: debit with payee credited clause, thousands", () => {
  const p = C.parseSms(S.icici);
  assert.strictEqual(p.amount, 1899); assert.strictEqual(p.direction, "debit"); assert.strictEqual(p.payee, "Myntra Designs");
});
t("Axis UPI/P2M style", () => {
  const p = C.parseSms(S.axis);
  assert.strictEqual(p.amount, 200); assert.strictEqual(p.payee, "Metro Card"); assert.strictEqual(p.ref, "636912345682");
});
t("Card POS: At MERCHANT", () => {
  const p = C.parseSms(S.card);
  assert.strictEqual(p.amount, 342); assert.strictEqual(p.payee, "Swiggy"); assert.strictEqual(p.channel, "card");
});
t("ATM withdrawal -> cash channel", () => {
  const p = C.parseSms(S.atm);
  assert.strictEqual(p.amount, 2000); assert.strictEqual(p.channel, "atm");
});
t("credit is parsed as credit (not spend)", () => {
  assert.strictEqual(C.parseSms(S.credit).direction, "credit");
});
t("OTP, failed, promo, future debit are ignored", () => {
  for (const k of ["otp", "failed", "promo", "future"]) assert.strictEqual(C.parseSms(S[k]), null, k);
});
t("balance before amount does not win", () => {
  const p = C.parseSms(S.balFirst);
  assert.strictEqual(p.amount, 50); assert.strictEqual(p.payee, "Tea Stall");
});

// ---- categorization
t("keywords: swiggy -> food, myntra -> clothes, metro -> transport", () => {
  const cat = s => C.categorize(Object.assign({ id: "x", amount: 100 }, C.parseSms(s)), {}, {}).cat;
  assert.strictEqual(cat(S.card), "food");
  assert.strictEqual(cat(S.icici), "clothes");
  assert.strictEqual(cat(S.axis), "transport");
  assert.strictEqual(cat(S.balFirst), "food"); // "tea stall"
});
t("unknown person goes to review", () => {
  assert.strictEqual(C.categorize(Object.assign({ id: "x" }, C.parseSms(S.hdfcSent)), {}, {}).cat, "review");
});
t("payee rule with amount ceiling", () => {
  const rules = { payees: { "gokul k": { cat: "food", maxAmount: 200 } } };
  const small = Object.assign({ id: "a" }, C.parseSms(S.hdfcSent));
  assert.strictEqual(C.categorize(small, rules, {}).cat, "food");
  const big = Object.assign({}, small, { amount: 5000 });
  assert.strictEqual(C.categorize(big, rules, {}).cat, "review");
});
t("vpa rule beats payee rule; override beats both", () => {
  const txn = Object.assign({ id: "z" }, C.parseSms(S.hdfcVpa));
  const rules = { vpas: { "swiggy@icici": "groceries" }, payees: { swiggy: { cat: "food" } } };
  assert.strictEqual(C.categorize(txn, rules, {}).cat, "groceries");
  assert.strictEqual(C.categorize(txn, rules, { z: "health" }).cat, "health");
});

// ---- ledger + dedupe + summary
const iso = (d, h, m) => new Date(2026, 11, d, h, m, 0).toISOString();
const rec = (ts, msg) => ts + "\n" + msg + "\n@@@@\n";

t("distinct references and later repeated purchases count separately", () => {
  const second = S.hdfcSent.replace("636912345678", "636912345679");
  const inbox = rec(iso(22, 9, 12), S.hdfcSent) + rec(iso(22, 9, 13), second)
    + rec(iso(22, 10, 0), S.hdfcSent) + rec(iso(22, 11, 0), S.card)
    + rec(iso(22, 11, 1), S.card) + rec(iso(22, 12, 0), S.card);
  const ledger = C.buildLedger(inbox, {}, {});
  assert.strictEqual(ledger.length, 4);
  assert.strictEqual(new Set(ledger.map(t => t.id)).size, 4);
});

t("inbox -> ledger dedupes same ref and near-duplicate alerts", () => {
  const inbox =
    rec(iso(22, 9, 12), S.hdfcSent) + rec(iso(22, 9, 12), S.hdfcSent) +     // exact repeat
    rec(iso(22, 13, 12), S.card) + rec(iso(22, 13, 13), S.hdfcVpa) +        // card alert + UPI alert, same amount, same payee, 1 min
    rec(iso(22, 14, 0), S.otp) + rec(iso(22, 14, 5), S.credit);
  const L = C.buildLedger(inbox, {}, {});
  assert.strictEqual(L.filter(x => x.direction === "debit").length, 2, JSON.stringify(L.map(x => [x.amount, x.payee, x.direction])));
  assert.strictEqual(L.length, 3);
});

t("December summary reconciles to 18,420 and month math is right", () => {
  const daily = [520, 410, 760, 640, 1210, 1080, 480, 2349, 690, 590, 830, 1639, 980, 430, 560, 620, 710, 520, 1720, 960, 380, 342];
  assert.strictEqual(daily.reduce((a, b) => a + b, 0), 18420);
  // manual entries carry their category, so we can reproduce the planned category split exactly
  const split = { food: 5240, clothes: 4800, groceries: 3150, transport: 2230, bills: 1900, people: 600, review: 500 };
  const pool = Object.entries(split);
  let inbox = "";
  // spread each category total over different days
  let day = 1;
  for (const [cat, amount] of pool) {
    inbox += rec(iso(day, 12, 0), `Spent Rs.${amount} At Test ${cat} [manual:${cat === "review" ? "review" : cat}]`);
    day += 3;
  }
  const L = C.buildLedger(inbox, {}, {});
  const now = new Date(2026, 11, 22, 18, 0, 0);
  const S1 = C.summarize(L, C.rangeFor("month", now, 1), now);
  assert.strictEqual(S1.total, 18420);
  assert.strictEqual(S1.daysTotal, 31); assert.strictEqual(S1.daysElapsed, 22); assert.strictEqual(S1.daysLeft, 9);
  assert.strictEqual(Math.round(S1.pace), Math.round(18420 / 22 * 31));
  assert.strictEqual(S1.byCat[0].id, "food"); assert.strictEqual(S1.byCat[S1.byCat.length - 1].id, "review");
  assert.strictEqual(S1.review.count, 1);
  assert.ok(Math.abs(S1.byCat.reduce((s, e) => s + e.share, 0) - 1) < 1e-9);
});

t("month start day: salary on the 5th", () => {
  const r = C.rangeFor("month", new Date(2026, 11, 3, 10), 5);
  assert.deepStrictEqual([r.start.getMonth(), r.start.getDate(), r.end.getMonth(), r.end.getDate()], [10, 5, 11, 5]);
  const r2 = C.rangeFor("month", new Date(2026, 11, 9, 10), 5);
  assert.deepStrictEqual([r2.start.getMonth(), r2.start.getDate()], [11, 5]);
});
t("monthly reset: November spend does not count in December", () => {
  const L = C.buildLedger(rec(new Date(2026, 10, 30, 12).toISOString(), "Spent Rs.999 At Old thing [manual:food]") +
                          rec(new Date(2026, 11, 2, 12).toISOString(), "Spent Rs.100 At New thing [manual:food]"), {}, {});
  const now = new Date(2026, 11, 9, 12);
  assert.strictEqual(C.summarize(L, C.rangeFor("month", now, 1), now).total, 100);
  assert.strictEqual(C.summarize(L, C.previousMonthRange(C.rangeFor("month", now, 1)), now).total, 999);
});
t("week range is Monday-based and year has 12 buckets", () => {
  const w = C.rangeFor("week", new Date(2026, 11, 9, 12)); // Wed 9 Dec 2026
  assert.strictEqual(w.start.getDay(), 1); assert.strictEqual(w.start.getDate(), 7);
  assert.strictEqual(C.summarize([], C.rangeFor("year", new Date(2026, 11, 9)), new Date(2026, 11, 9)).buckets.length, 12);
});

// ---- formatting
t("Indian grouping and compact", () => {
  assert.strictEqual(C.fmtINR(18420), "₹18,420");
  assert.strictEqual(C.fmtINR(124800), "₹1,24,800");
  assert.strictEqual(C.fmtINR(850), "₹850");
  assert.strictEqual(C.fmtINR(1234.5, { paise: true }), "₹1,234.50");
  assert.strictEqual(C.fmtCompact(18420), "₹18.4k");
  assert.strictEqual(C.fmtCompact(124800), "₹1.2L");
  assert.strictEqual(C.fmtCompact(950), "₹950");
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
