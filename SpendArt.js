// SpendArt.js: the data-driven gradient card background.
// Uses only Scriptable's DrawContext / Color / Rect / Size, so it can be tested in Node with mocks.

// ---------------------------------------------------------------- colour helpers
function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbToHex(r, g, b) {
  const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}
function shade(hex, k) { // k<0 darkens toward black, k>0 lightens toward white
  const [r, g, b] = hexToRgb(hex);
  const t = k < 0 ? 0 : 255, a = Math.abs(k);
  return rgbToHex(r + (t - r) * a, g + (t - g) * a, b + (t - b) * a);
}
function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- the gradient
// Vibrant, full-strength category colours flowing like the approved card: the biggest category sits lower-left,
// then top-left/centre, centre-right, lower-right, top-right and a small corner glow. Blob size follows spend share.
const SLOTS = [
  { x: 0.02, y: 1.00, rx: 0.95, ry: 1.15, size: 1.00 },
  { x: 0.32, y: 0.00, rx: 0.70, ry: 0.85, size: 0.95 },
  { x: 0.74, y: 0.52, rx: 0.52, ry: 0.80, size: 0.85 },
  { x: 0.98, y: 0.88, rx: 0.46, ry: 0.62, size: 0.75 },
  { x: 0.88, y: 0.06, rx: 0.42, ry: 0.55, size: 0.70 },
  { x: 1.02, y: -0.02, rx: 0.26, ry: 0.34, size: 0.55 },
];

function emptyOrSingleGradient(cats) {
  if (!cats.length) {
    return { base: "#2C2C2E", blobs: [
      { x: 0.2, y: 0.95, rx: 0.8, ry: 1.0, color: "#48484A", alpha: 0.95, share: 1, rank: 0 },
      { x: 0.85, y: 0.1, rx: 0.7, ry: 0.9, color: "#3A3A3C", alpha: 0.95, share: 0.5, rank: 1 },
    ] };
  }
  if (cats.length === 1) { // one colour only: give it light and deep variants so it still looks like a gradient
    const c = cats[0].color;
    cats = [cats[0], { id: "_a", color: shade(c, 0.35), share: cats[0].share * 0.6 }, { id: "_b", color: shade(c, -0.35), share: cats[0].share * 0.5 }];
  }
  const top = cats[0].share || 1;
  const blobs = cats.map((c, i) => {
    const s = SLOTS[i];
    const k = s.size * (0.70 + 0.30 * Math.sqrt(c.share / top));
    return { x: s.x, y: s.y, rx: s.rx * k, ry: s.ry * k, color: c.color, alpha: 0.98, id: c.id, share: c.share, rank: i };
  });
  blobs.sort((a, b) => b.rank - a.rank); // paint the smallest slots first so the largest category stays on top
  return { base: shade((cats[1] || cats[0]).color, -0.25), blobs };
}

// CSS version of the same spec (used by the in-app dashboard WebView).
function gradientCss(spec) {
  const layers = spec.blobs.slice().reverse().map(b => {
    const [r, g, bl] = hexToRgb(b.color);
    // Approximate the same smoothstep falloff as the widget's concentric rings.
    const stops = Array.from({ length: 9 }, (_, i) => {
      const t = 1 - i / 8;
      const alpha = b.alpha * t * t * (3 - 2 * t);
      return `rgba(${r},${g},${bl},${alpha.toFixed(4)}) ${i * 12.5}%`;
    });
    return `radial-gradient(ellipse ${b.rx * 100}% ${b.ry * 100}% at ${b.x * 100}% ${b.y * 100}%, ${stops.join(", ")})`;
  });
  return layers.join(", ") + ", " + spec.base;
}

// A soft blob built from concentric ellipses. The per-ring alpha is chosen so that the cumulative
// coverage follows a smoothstep falloff (zero slope at the rim and at the core): no hard disc edge.
function fillSoftBlob(dc, cx, cy, rx, ry, color, peak, scale) {
  const steps = 56;
  let prev = 0;
  for (let i = 0; i < steps; i++) {
    const f = 1 - i / steps;
    const t = 1 - f + 1 / steps;
    const g = peak * (t * t * (3 - 2 * t));
    const a = Math.max(0, 1 - (1 - g) / (1 - prev));
    prev = g;
    if (a <= 0.0005) continue;
    dc.setFillColor(new Color(color, a));
    dc.fillEllipse(new Rect((cx - rx * f) * scale, (cy - ry * f) * scale, rx * f * 2 * scale, ry * f * 2 * scale));
  }
}

// Shared by the widget and the dashboard for every date range.
// Fit the foreground ellipses from front to back. Each sample tracks the amount
// still visible through the smaller colours, including clipping at card edges.
function gradientSpec(byCat) {
  const cats = (byCat || []).filter(c => c.id !== "review" && c.share > 0)
    .sort((a, b) => b.share - a.share);
  if (cats.length < 2) return emptyOrSingleGradient(cats.map(c => ({ ...c, share: 1 })));
  const total = cats.reduce((sum, c) => sum + c.share, 0);
  const slots = SLOTS.slice(0, 5).concat([
    { x: 0.48, y: 0.94 }, { x: 0.05, y: 0.42 }, { x: 0.48, y: 0.45 },
    { x: 0.64, y: 0.06 }, { x: 0.98, y: 0.38 },
  ]);
  const n = 40, remaining = new Float64Array(n * n).fill(1);
  const distances = new Float64Array(n * n);
  const blobs = [];
  for (let i = cats.length - 1; i > 0; i--) {
    const c = cats[i], slot = slots[i];
    const aspect = slot.rx ? slot.ry / slot.rx : 1.3;
    for (let j = 0; j < remaining.length; j++) {
      const dx = (j % n + 0.5) / n - slot.x;
      const dy = ((Math.floor(j / n) + 0.5) / n - slot.y) / aspect;
      distances[j] = Math.sqrt(dx * dx + dy * dy);
    }
    function coverage(radius, commit) {
      let sum = 0;
      for (let j = 0; j < remaining.length; j++) {
        const t = Math.max(0, 1 - distances[j] / radius);
        const weight = remaining[j] * 0.98 * t * t * (3 - 2 * t);
        sum += weight;
        if (commit) remaining[j] -= weight;
      }
      return sum / remaining.length;
    }
    let low = 0, high = 3;
    for (let step = 0; step < 14; step++) {
      const mid = (low + high) / 2;
      if (coverage(mid, false) < c.share / total) low = mid;
      else high = mid;
    }
    coverage(high, true);
    blobs.unshift({ x: slot.x, y: slot.y, rx: high, ry: high * aspect, color: c.color, alpha: 0.98 });
  }
  // The largest category fills all remaining space, with the original lower-left glow.
  blobs.unshift({ ...SLOTS[0], color: cats[0].color, alpha: 0.98 });
  return { base: shade(cats[0].color, -0.20), blobs };
}

// Draws the card background (no text). w/h in points; scale = pixels per point.
function gradientImage(w, h, byCat, opts) {
  const o = Object.assign({ scale: 2, grain: true, scrim: true, seed: 7, scrimBottom: 0.16, scrimTop: 0.06, uniform: 0 }, opts || {});
  const S = o.scale, spec = gradientSpec(byCat);
  const dc = new DrawContext();
  dc.size = new Size(w * S, h * S);
  dc.opaque = true;
  dc.respectScreenScale = false;
  dc.setFillColor(new Color(spec.base));
  dc.fillRect(new Rect(0, 0, w * S, h * S));
  for (const b of spec.blobs) fillSoftBlob(dc, b.x * w, b.y * h, b.rx * w, b.ry * h, b.color, b.alpha, S);
  if (o.scrim) { // a light dark pool behind the lower-left text; the rest of the card stays at full colour
    fillSoftBlob(dc, 0.14 * w, 1.04 * h, 0.80 * w, 0.62 * h, "#000000", o.scrimBottom, S);
    fillSoftBlob(dc, 0.10 * w, -0.04 * h, 0.50 * w, 0.34 * h, "#000000", o.scrimTop, S);
    if (o.uniform) {
      dc.setFillColor(new Color("#000000", o.uniform));
      dc.fillRect(new Rect(0, 0, w * S, h * S));
    }
  }
  if (o.grain) { // film grain against banding
    const rand = rng(o.seed);
    const count = Math.min(7000, Math.round(w * h * S * S * 0.10));
    for (let i = 0; i < count; i++) {
      dc.setFillColor(new Color(rand() > 0.5 ? "#FFFFFF" : "#000000", 0.03));
      dc.fillRect(new Rect(rand() * w * S, rand() * h * S, 1, 1));
    }
  }
  return dc.getImage();
}

module.exports = { hexToRgb, rgbToHex, shade, rng, gradientSpec, gradientCss, gradientImage };
