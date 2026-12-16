// Run: node spend/test/render.js
// Renders SpendArt through a software DrawContext mock to PNG files in spend/preview/, and measures text contrast.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

// ---- Scriptable mocks (just enough for SpendArt)
class Color {
  constructor(hex, a) { const h = hex.replace("#", ""); this.r = parseInt(h.slice(0, 2), 16); this.g = parseInt(h.slice(2, 4), 16); this.b = parseInt(h.slice(4, 6), 16); this.a = a === undefined ? 1 : a; }
}
class Size { constructor(w, h) { this.width = w; this.height = h; } }
class Rect { constructor(x, y, w, h) { this.x = x; this.y = y; this.width = w; this.height = h; } }
class DrawContext {
  constructor() { this.size = new Size(1, 1); this.opaque = true; this.respectScreenScale = false; this.fc = new Color("#000000"); this.buf = null; }
  _init() { if (!this.buf) { this.W = Math.round(this.size.width); this.H = Math.round(this.size.height); this.buf = new Float32Array(this.W * this.H * 4); } }
  setFillColor(c) { this.fc = c; }
  _blend(i, c) { // premultiplied source-over
    const a = c.a, b = this.buf;
    b[i] = (c.r / 255) * a + b[i] * (1 - a);
    b[i + 1] = (c.g / 255) * a + b[i + 1] * (1 - a);
    b[i + 2] = (c.b / 255) * a + b[i + 2] * (1 - a);
    b[i + 3] = a + b[i + 3] * (1 - a);
  }
  fillRect(r) {
    this._init();
    const x0 = Math.max(0, Math.round(r.x)), y0 = Math.max(0, Math.round(r.y));
    const x1 = Math.min(this.W, Math.round(r.x + r.width)), y1 = Math.min(this.H, Math.round(r.y + r.height));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) this._blend((y * this.W + x) * 4, this.fc);
  }
  fill(r) { this.fillRect(r); }
  fillEllipse(r) {
    this._init();
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2, rx = r.width / 2, ry = r.height / 2;
    if (rx <= 0 || ry <= 0) return;
    const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y));
    const x1 = Math.min(this.W, Math.ceil(r.x + r.width)), y1 = Math.min(this.H, Math.ceil(r.y + r.height));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = Math.sqrt(dx * dx + dy * dy);
      const cov = Math.max(0, Math.min(1, (1 - d) * Math.min(rx, ry))); // ~1px antialias
      if (cov > 0) this._blend((y * this.W + x) * 4, { r: this.fc.r, g: this.fc.g, b: this.fc.b, a: this.fc.a * cov });
    }
  }
  getImage() { this._init(); return { W: this.W, H: this.H, buf: this.buf, opaque: this.opaque }; }
}
Object.assign(globalThis, { Color, Size, Rect, DrawContext });

const Art = require("../SpendArt.js");

// ---- PNG writer (no deps)
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); }
function toPng(img, bg, file) {
  const { W, H, buf } = img, raw = Buffer.alloc((W * 3 + 1) * H);
  const bgc = bg || [0, 0, 0];
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, a = buf[i + 3];
      for (let k = 0; k < 3; k++) raw[y * (W * 3 + 1) + 1 + x * 3 + k] = Math.round(Math.max(0, Math.min(1, buf[i + k] + (1 - a) * bgc[k] / 255)) * 255);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

// ---- contrast
const lin = v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
function contrast(img, scale, zone, textAlpha) {
  const ratios = [];
  for (let y = Math.floor(zone[1] * scale); y < Math.min(img.H, Math.ceil((zone[1] + zone[3]) * scale)); y++)
    for (let x = Math.floor(zone[0] * scale); x < Math.min(img.W, Math.ceil((zone[0] + zone[2]) * scale)); x++) {
      const i = (y * img.W + x) * 4, r = img.buf[i], g = img.buf[i + 1], b = img.buf[i + 2];
      const tr = textAlpha + (1 - textAlpha) * r, tg = textAlpha + (1 - textAlpha) * g, tb = textAlpha + (1 - textAlpha) * b; // white at alpha over bg
      const L1 = lum(tr, tg, tb), L2 = lum(r, g, b);
      ratios.push((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05));
    }
  ratios.sort((a, b) => a - b);
  return { min: ratios[0], p5: ratios[Math.floor(ratios.length * 0.05)] };
}

// ---- sample data (December sample from the design brief)
const cats = [
  ["food", "#FF9F0A", 5240], ["clothes", "#0A84FF", 4800], ["groceries", "#30D158", 3150], ["transport", "#40C8E0", 2230],
  ["bills", "#BF5AF2", 1900], ["people", "#FFD60A", 600], ["review", "#8E8E93", 500],
];
const total = cats.reduce((s, c) => s + c[2], 0);
const byCat = cats.map(c => ({ id: c[0], color: c[1], share: c[2] / total }));

const out = path.join(__dirname, "..", "preview");
fs.mkdirSync(out, { recursive: true });

const results = [];
function card(name, w, h, data, zones, extra) {
  const img = Art.gradientImage(w, h, data, Object.assign({ scale: 2 }, extra || {}));
  toPng(img, [0, 0, 0], path.join(out, name + ".png"));
  const r = zones.map(z => ({ zone: z.name, ...contrast(img, 2, z.rect, z.alpha) }));
  results.push({ name, r });
}
// text zones in points: hero card 338x213
card("hero-december", 338, 213, byCat, [
  { name: "month label (90% white)", rect: [16, 16, 90, 16], alpha: 0.9 },
  { name: "big total (100% white)", rect: [16, 120, 210, 46], alpha: 1.0 },
  { name: "subline (90% white)", rect: [16, 172, 200, 16], alpha: 0.9 },
]);
card("small", 158, 158, byCat, [
  { name: "month label (90% white)", rect: [16, 14, 70, 14], alpha: 0.9 },
  { name: "total (100% white)", rect: [16, 96, 126, 34], alpha: 1.0 },
  { name: "subline (90% white)", rect: [16, 132, 100, 14], alpha: 0.9 },
]);
card("medium", 338, 158, byCat, [
  { name: "month label (90% white)", rect: [16, 14, 70, 14], alpha: 0.9 },
  { name: "total (100% white)", rect: [16, 84, 220, 42], alpha: 1.0 },
  { name: "subline (90% white)", rect: [16, 130, 200, 14], alpha: 0.9 },
]);
card("large-card", 318, 150, byCat, [
  { name: "month label (90% white)", rect: [16, 14, 70, 14], alpha: 0.9 },
  { name: "total (100% white)", rect: [16, 80, 220, 42], alpha: 1.0 },
  { name: "subline (90% white)", rect: [16, 126, 200, 14], alpha: 0.9 },
]);

// three different months: food-heavy, shopping-heavy, balanced
const mk = list => { const t = list.reduce((s, c) => s + c[2], 0); return list.map(c => ({ id: c[0], color: c[1], share: c[2] / t })); };
const foodHeavy = mk([["food", "#FF9F0A", 11940], ["groceries", "#30D158", 3100], ["transport", "#40C8E0", 2000], ["bills", "#BF5AF2", 1500], ["clothes", "#0A84FF", 700]]);
const shopHeavy = mk([["clothes", "#0A84FF", 12800], ["travel", "#5E5CE6", 4200], ["food", "#FF9F0A", 2900], ["groceries", "#30D158", 1500], ["bills", "#BF5AF2", 700]]);
card("hero-oct-food-heavy", 338, 213, foodHeavy, [{ name: "total", rect: [16, 120, 210, 46], alpha: 1 }, { name: "labels (90%)", rect: [16, 172, 200, 16], alpha: 0.9 }]);
card("hero-nov-shopping-heavy", 338, 213, shopHeavy, [{ name: "total", rect: [16, 120, 210, 46], alpha: 1 }, { name: "labels (90%)", rect: [16, 172, 200, 16], alpha: 0.9 }]);

// a single-category month still works
card("hero-one-category", 338, 213, mk([["food", "#FF9F0A", 900]]), [{ name: "total", rect: [16, 120, 210, 46], alpha: 1 }]);

for (const { name, r } of results) {
  console.log(name);
  for (const z of r) console.log(`   ${z.zone.padEnd(26)} min ${z.min.toFixed(2)}  p5 ${z.p5.toFixed(2)}`);
}
console.log("\nwritten to", out);

// A pure green channel isolates the second layer's actual contribution after drawing.
for (const [w, h] of [[158, 158], [338, 158], [318, 150]]) {
  for (const share of [0.05, 0.2, 0.5]) {
    const data = mk([["a", "#ff0000", 1 - share], ["b", "#00ff00", share]]);
    const img = Art.gradientImage(w, h, data, { grain: false, scrim: false });
    let green = 0;
    for (let i = 1; i < img.buf.length; i += 4) green += img.buf[i];
    green /= img.W * img.H;
    require("assert").ok(Math.abs(green - share) < 0.015, `${w}: expected ${share}, got ${green}`);
  }
}
const { CAT } = require("../SpendCore");
card("entertainment-food", 338, 158, mk([
  ["food", CAT.food.color, 500], ["entertainment", CAT.entertainment.color, 2000],
]), []);

const split = mk([["food", CAT.food.color, 50], ["entertainment", CAT.entertainment.color, 2050]]);
const spec = Art.gradientSpec(split);
const assert = require("assert");
assert.strictEqual(spec.base, Art.shade(CAT.entertainment.color, -0.2));
assert.ok(Art.gradientCss(spec).endsWith(spec.base));
assert.ok(spec.blobs[1].rx < 0.25);
card("entertainment-2050", 338, 158, split, []);

// A second category only adds an accent. The dominant colour stays identical.
const weekly = Art.gradientSpec(mk([["entertainment", CAT.entertainment.color, 2000]]));
assert.strictEqual(weekly.base, spec.base);
assert.deepStrictEqual(weekly.blobs, spec.blobs.slice(0, 1));
const many = Array.from({length: 14}, (_, i) => ({id: "custom" + i, share: 1/14, color: "#ff3344"}));
assert.strictEqual(Art.gradientSpec(many).blobs.length, many.length);
