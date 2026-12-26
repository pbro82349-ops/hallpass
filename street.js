// The street at the top of the page. Every shop is painted once onto its own canvas, like a stage flat.
// After that only CSS transforms move, so it stays smooth. Sizes are in "street units": a shop is 350 wide.
import { rng } from "./core.js";

const pick = (r, list) => list[Math.floor(r() * list.length)];
const el = (cls, parent) => { const n = document.createElement("div"); n.className = cls; parent?.append(n); return n; };

// A canvas w by h units, with room round the edge for things that stick out.
function flat(cls, w, h, paint, pad = 0, sharp = 2) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = (w + pad * 2) * sharp; c.height = (h + pad * 2) * sharp; c.className = cls;
  Object.assign(c.style, { width: `${w + pad * 2}px`, height: `${h + pad * 2}px`, left: `${-pad}px`, top: `${-pad}px` });
  g.scale(sharp, sharp); g.translate(pad, pad);
  paint(g, w, h);
  return c;
}
const fade = (g, x0, y0, x1, y1, stops) => { const f = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([at, c]) => f.addColorStop(at, c)); return f; };
const box = (g, x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); };
const poly = (g, fill, ...pts) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); };
const glow = (g, x, y, R, c) => { const f = g.createRadialGradient(x, y, 0, x, y, R); f.addColorStop(0, c); f.addColorStop(1, c.slice(0, 7) + "00"); g.fillStyle = f; g.fillRect(x - R, y - R, R * 2, R * 2); };
const speckle = (g, w, h, n, r, colours, size = 1) => { for (let i = 0; i < n; i++) box(g, r() * w, r() * h, size * (r() + .4), size * (r() + .4), pick(r, colours)); };

// ---------- Materials ----------
function bricks(g, x0, y0, w, h, tones, mortar, printed) {
  const r = rng(4), bw = 21, bh = 8.6;
  box(g, x0, y0, w, h, mortar);
  for (let row = 0; row * bh < h; row++) for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
    const j = () => printed ? 0 : (r() - .5) * 1.1, a = x0 + x, b = y0 + row * bh;
    poly(g, pick(r, tones), [a + .8 + j(), b + .8 + j()], [a + bw - .8 + j(), b + .8 + j()], [a + bw - .8 + j(), b + bh - .8 + j()], [a + .8 + j(), b + bh - .8 + j()]);
    if (!printed) { box(g, a + 1.5, b + 1, bw - 3, .9, "#ffffff22"); box(g, a + 1.5, b + bh - 1.9, bw - 3, 1, "#00000030"); }
  }
}
function planks(g, w, h, boards, seed) {
  const r = rng(seed), bw = w / boards;
  for (let i = 0; i < boards; i++) {
    g.save(); g.beginPath(); g.rect(i * bw, 0, bw, h); g.clip();
    box(g, i * bw, 0, bw, h, pick(r, ["#cfa268", "#c4955a", "#d8ae76"]));
    g.strokeStyle = "#8a5c2c"; g.lineWidth = .7;
    for (let k = 0; k < 16; k++) { const x = i * bw + r() * bw, s = r() * 9; g.globalAlpha = .12 + r() * .25; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + s, h * .3, x - s, h * .6, x + s / 2, h); g.stroke(); }
    g.globalAlpha = 1; g.restore(); box(g, i * bw, 0, 1.6, h, "#6d451c");
  }
}
function lettering(g, text, x, y, size, room, { face = "Yellowtail", fill = "#fbeccb", shade = "#06201b", depth = 4 } = {}) {
  g.textAlign = "center"; g.textBaseline = "middle"; g.font = `${size}px ${face}`;
  while (g.measureText(text).width > room) g.font = `${size -= 1}px ${face}`;
  g.fillStyle = shade; for (let i = depth; i > 0; i -= .5) g.fillText(text, x + i * .7, y + i * .7);
  g.fillStyle = fill; g.fillText(text, x, y);
}
function sprig(g, x, y, flip, colour, k = 1) {
  g.save(); g.translate(x, y); g.scale(flip * k, k); g.strokeStyle = colour; g.lineWidth = 1.8; g.lineCap = "round";
  g.beginPath(); g.moveTo(0, 8); g.quadraticCurveTo(12, 3, 30, -7); g.stroke();
  for (let i = 0; i < 7; i++) { const px = 4 + i * 3.6, py = 7 - i * 2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(px, py); g.lineTo(px + 5, py + s * 5 - 1); g.stroke(); } }
  g.fillStyle = "#a9c4e2"; for (const [a, b] of [[11, 10], [19, 5], [25, -10]]) { g.beginPath(); g.arc(a, b, 2.6, 0, 7); g.fill(); }
  g.restore();
}

// ---------- The two candle shops ----------
export const FLAMES = [];   // where the real shop's candles are, so real flames can be placed on them
function candle(g, kind, x, y, r, fake) {
  const wax = pick(r, ["#fff3d6", "#f7d9a0", "#e98d5c", "#7fa08a", "#c75a50", "#fbe7c0"]);
  const w = kind === "jar" ? 15 : kind === "pillar" ? 11 : 4.4, h = kind === "jar" ? 17 : kind === "pillar" ? 17 + r() * 13 : 30 + r() * 9;
  if (!fake) { g.fillStyle = "#3b1a0755"; g.beginPath(); g.ellipse(x + 2, y, w * .75, 2.4, 0, 0, 7); g.fill(); }
  if (kind === "taper") { box(g, x - 5, y - 3, 10, 3, "#b88a35"); box(g, x - 3, y - 8, 6, 5, "#d6a748"); }
  const base = kind === "taper" ? y - 7 : y;
  g.fillStyle = wax; g.beginPath(); g.roundRect(x - w / 2, base - h, w, h, kind === "jar" ? 3 : 1.6); g.fill();
  if (!fake) { g.fillStyle = fade(g, x - w / 2, 0, x + w / 2, 0, [[0, "#ffffff66"], [.35, "#fff0"], [1, "#5a240a66"]]); g.fillRect(x - w / 2, base - h, w, h); }
  if (kind === "jar") { box(g, x - w / 2 + 1, base - 12, w - 2, 7, "#fffbe9"); box(g, x - 3.6, base - 9.4, 7, 1, "#17473d"); box(g, x - 2.6, base - 7.4, 5, .8, "#17473d"); }
  const fy = base - h;
  box(g, x - .4, fy - 3, .9, 3, "#3a2413");
  g.fillStyle = fake ? "#f19a2c" : "#ffb734"; g.beginPath(); g.moveTo(x, fy - 12); g.quadraticCurveTo(x + 4.4, fy - 4.6, x, fy - 2); g.quadraticCurveTo(x - 4.4, fy - 4.6, x, fy - 12); g.fill();
  if (!fake) { glow(g, x, fy - 6, 17, "#ffe08acc"); FLAMES.push([x, fy - 7]); }
}
function sash(g, x, y, fake, inside) {
  const w = 66, h = 92;
  if (!fake) box(g, x - 6, y - 8, w + 16, h + 20, "#1d0c0855");
  box(g, x - 9, y - 13, w + 18, 11, "#e4d6b8"); box(g, x - 9, y - 4, w + 18, 2, "#8f8369");
  box(g, x - 4, y - 2, w + 8, h + 4, "#f3e8cf");
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = fake ? "#e8a648" : fade(g, 0, y, 0, y + h, [[0, "#c9772a"], [.5, "#ffcf74"], [1, "#e78f39"]]); g.fillRect(x, y, w, h);
  inside();
  for (const s of [0, 1]) {   // curtains
    const cx = x + s * w, d = s ? -1 : 1;
    g.fillStyle = "#b8433b"; g.beginPath(); g.moveTo(cx, y); g.lineTo(cx + d * 30, y); g.quadraticCurveTo(cx + d * 24, y + 44, cx + d * 9, y + 62); g.lineTo(cx + d * 12, y + h); g.lineTo(cx, y + h); g.fill();
    if (!fake) { g.strokeStyle = "#74211d"; g.lineWidth = 1.2; for (const k of [6, 13, 20]) { g.beginPath(); g.moveTo(cx + d * k, y); g.quadraticCurveTo(cx + d * k * .9, y + 40, cx + d * k * .35, y + 62); g.stroke(); } }
  }
  g.restore();
  box(g, x + w / 2 - 1.5, y, 3, h, "#f3e8cf"); box(g, x, y + h / 2 - 2, w, 4, "#f3e8cf");
  box(g, x - 9, y + h, w + 18, 7, "#eadfc4"); if (!fake) box(g, x - 9, y + h + 7, w + 18, 5, "#1d0c0877");
}
function candleShop(g, fake) {
  const r = rng(17), green = fake ? "#1d6450" : "#17473d", dark = fake ? "#17513f" : "#0c2f29";
  // Brick front with a raised middle
  g.save(); g.beginPath();
  [[0, 460], [0, 44], [96, 44], [96, 30]].forEach(p => g.lineTo(...p)); g.quadraticCurveTo(175, -20, 254, 30); [[254, 44], [350, 44], [350, 460]].forEach(p => g.lineTo(...p)); g.closePath(); g.clip();
  bricks(g, 0, 0, 350, 460, fake ? ["#a24a34", "#a24a34", "#a94f38"] : ["#a4472f", "#b35539", "#97402b", "#bf6244", "#8c3a2b", "#ab4c33"], fake ? "#8f6452" : "#7f5a4a", fake);
  g.fillStyle = "#16324a2e"; g.fillRect(0, 0, 350, 460);
  if (!fake) { speckle(g, 350, 460, 2600, r, ["#0000001c", "#ffd9b022", "#3a140a33"], 1.6); g.fillStyle = fade(g, 0, 0, 0, 460, [[0, "#16324a44"], [.6, "#16324a11"], [1, "#0000"]]); g.fillRect(0, 0, 350, 460); }
  g.restore();
  // Cornice
  g.strokeStyle = "#eadfc4"; g.lineWidth = 8; g.beginPath(); g.moveTo(96, 34); g.quadraticCurveTo(175, -16, 254, 34); g.stroke();
  box(g, -6, 40, 362, 13, "#eadfc4"); box(g, -6, 40, 362, 3, "#fff8e4");
  for (let x = 0; x < 348; x += 12) box(g, x, 53, 6, 6, "#d6c8a8");
  if (!fake) box(g, 0, 59, 350, 8, "#1d0c0866");
  g.fillStyle = green; g.beginPath(); g.ellipse(175, 26, 21, 12, 0, 0, 7); g.fill(); sprig(g, 162, 28, 1, "#9cc7a4", .8);
  // Upstairs
  sash(g, 56, 94, fake, () => {   // a cat on the sill
    g.fillStyle = "#2b1c16"; g.beginPath(); g.ellipse(90, 178, 11, 13, 0, 0, 7); g.fill(); g.beginPath(); g.arc(90, 160, 8, 0, 7); g.fill();
    poly(g, "#2b1c16", [83, 157], [84, 147], [90, 153]); poly(g, "#2b1c16", [97, 157], [96, 147], [90, 153]);
    if (!fake) { box(g, 86, 158, 2, 2, "#ffe08a"); box(g, 92, 158, 2, 2, "#ffe08a"); }
  });
  sash(g, 228, 94, fake, () => {   // a plant and a lamp
    box(g, 252, 172, 16, 14, "#b5623a"); g.strokeStyle = "#39664a"; g.lineWidth = 3; g.lineCap = "round";
    for (const [a, b] of [[-14, -20], [-7, -30], [0, -34], [8, -29], [15, -18]]) { g.beginPath(); g.moveTo(260, 173); g.quadraticCurveTo(260 + a * .3, 173 + b * .8, 260 + a, 173 + b); g.stroke(); }
  });
  // Shop window
  const wx = 20, wy = 296, ww = 204, wh = 126;
  box(g, 0, 262, 350, 198, green);
  if (!fake) { g.fillStyle = fade(g, 0, 262, 0, 460, [[0, "#00000055"], [.3, "#0000"], [1, "#00000040"]]); g.fillRect(0, 262, 350, 198); }
  g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip();
  g.fillStyle = fake ? "#eaa64a" : fade(g, 0, wy, 0, wy + wh, [[0, "#8c4517"], [.35, "#ffb950"], [.75, "#ffd282"], [1, "#d98534"]]); g.fillRect(wx, wy, ww, wh);
  if (!fake) glow(g, wx + ww / 2, wy + 40, 100, "#fff0b0aa");
  for (let x = wx + 6; x < wx + ww; x += 11 + r() * 5) { const h = 12 + r() * 12; box(g, x, wy + 34 - h, 9, h, pick(r, ["#8a3b22", "#6f8a68", "#d8863b", "#4b6b50"])); }   // boxes on the back shelf
  for (const y of [wy + 34, wy + 78]) { box(g, wx, y, ww, 4, "#7a431a"); if (!fake) box(g, wx, y + 4, ww, 5, "#3b1a0744"); }
  const row = (y, kinds) => kinds.forEach((k, i) => candle(g, k, wx + 16 + i * (ww - 32) / (kinds.length - 1), y, r, fake));
  row(wy + 78, ["jar", "taper", "pillar", "jar", "pillar", "taper", "jar", "pillar"]);
  row(wy + 124, ["pillar", "jar", "jar", "taper", "pillar", "jar", "taper", "jar"]);
  for (const [x, y, t, p] of [[62, wy + 108, -.06, fake ? "$14" : "$22"], [170, wy + 63, .05, "Soy"]]) {   // price cards
    g.save(); g.translate(x, y); g.rotate(t); if (!fake) box(g, -11, -6, 26, 17, "#3b1a0755"); box(g, -13, -8, 26, 16, "#fffbe9");
    g.fillStyle = fake ? "#c1201c" : "#17302c"; g.font = "800 11px Besley"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p, 0, .5); g.restore();
  }
  poly(g, "#ffffff1c", [wx + 40, wy], [wx + 74, wy], [wx + 20, wy + wh], [wx - 14, wy + wh]);
  g.restore();
  g.strokeStyle = "#0c2f29"; g.lineWidth = 4; g.strokeRect(wx, wy, ww, wh); box(g, wx + ww / 2 - 1.5, wy, 3, wh, "#0c2f29");
  g.strokeStyle = "#e2b548"; g.lineWidth = 1.2; g.strokeRect(wx - 6, wy + wh + 9, ww + 12, 22);
  if (!fake) { box(g, wx - 8, wy + wh + 2, ww + 16, 5, "#2a6a5b"); }
  // Door
  box(g, 244, 298, 86, 162, dark); box(g, 250, 304, 74, 156, fake ? "#c23f35" : "#b2352c");
  g.fillStyle = fake ? "#e8a648" : fade(g, 0, 316, 0, 410, [[0, "#d07c2d"], [1, "#ffd88a"]]); g.fillRect(259, 316, 56, 90);
  if (!fake) glow(g, 287, 350, 46, "#fff3c0bb");
  g.strokeStyle = "#7c1f19"; g.lineWidth = 2; g.strokeRect(259, 316, 56, 90); g.strokeRect(261, 418, 52, 32);
  g.fillStyle = "#e8c25c"; g.beginPath(); g.arc(319, 414, 3.6, 0, 7); g.fill(); box(g, 244, 455, 86, 5, "#cbbfa3");
  for (const x of [2, 228, 334]) { box(g, x, 262, 13, 198, dark); box(g, x + 3, 300, 2, 150, "#e2b54899"); }
  // Painted sign
  box(g, -4, 208, 358, 56, dark); box(g, 0, 212, 350, 48, green);
  g.strokeStyle = "#e2b548"; g.lineWidth = 2; g.strokeRect(6, 217, 338, 38);
  if (!fake) box(g, 0, 212, 350, 2, "#5f9a86");
  lettering(g, fake ? "Juniper & Wick Outlet" : "Juniper & Wick", 175, 238, 44, fake ? 292 : 236, fake ? { shade: "#123f33", depth: 1.5 } : {});
  if (!fake) { sprig(g, 24, 238, 1, "#86b48f"); sprig(g, 326, 238, -1, "#86b48f"); }
  // Awning. The real one shades the window under it. The painted one forgets to.
  const n = 14, top = i => 6 + i * 338 / n, low = i => -8 + i * 366 / n;
  if (!fake) { g.fillStyle = fade(g, 0, 296, 0, 330, [[0, "#1a0a04cc"], [1, "#1a0a0400"]]); g.fillRect(0, 296, 350, 34); }
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? "#fff3d8" : fake ? "#cf4a3c" : "#b93a30";
    poly(g, c, [top(i), 264], [top(i + 1), 264], [low(i + 1), 300], [low(i), 300]);
    g.beginPath(); g.moveTo(low(i), 299); g.lineTo(low(i + 1), 299); g.lineTo(low(i + 1), 303); g.arc((low(i) + low(i + 1)) / 2, 303, 366 / n / 2, 0, Math.PI); g.fill();
  }
  if (!fake) {
    poly(g, fade(g, 0, 264, 0, 300, [[0, "#00000060"], [.35, "#0000"], [.9, "#ffffff22"], [1, "#0000"]]), [6, 264], [344, 264], [358, 300], [-8, 300]);
    box(g, -8, 299, 366, 2, "#00000050");
    for (const x of [-10, 352]) { box(g, x, 224, 8, 4, "#241510"); g.fillStyle = "#2b1a12"; g.fillRect(x + 1, 228, 6, 14); glow(g, x + 4, 238, 34, "#ffd57acc"); box(g, x + 1, 230, 6, 10, "#fff2bd"); }
  } else { box(g, 347.5, 64, 2.5, 396, "#c79f69"); }   // the bare edge of the board
}
function tub(g, x, y, k = 1) {
  g.save(); g.translate(x, y); g.scale(k, k); const r = rng(6);
  g.fillStyle = "#0006"; g.beginPath(); g.ellipse(4, 2, 30, 5, 0, 0, 7); g.fill();
  for (let i = 0; i < 230; i++) { const t = r(), w = 24 * (1 - t) * (.6 + r() * .5); g.fillStyle = pick(r, ["#2c5f47", "#3f7a58", "#1f4a39", "#5a9470"]); g.beginPath(); g.ellipse((r() - .5) * 2 * w, -30 - t * 78, 4.6, 2.6, r() * 3, 0, 7); g.fill(); }
  poly(g, "#b5623a", [-20, -32], [20, -32], [15, 0], [-15, 0]); box(g, -23, -37, 46, 8, "#c97a4c"); poly(g, "#0003", [6, -29], [19, -29], [15, 0], [6, 0]);
  g.restore();
}

// ---------- The neighbours ----------
function brightway(g, w, h) {
  box(g, 0, 0, w, h, "#b9c9cc"); for (let x = 0; x < w; x += 29) box(g, x, 0, 1.5, h, "#8ba0a5");
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, "#173c4d88"], [1, "#173c4d33"]]); g.fillRect(0, 0, w, h);
  box(g, -6, -7, w + 12, 12, "#dfe9ea"); box(g, 0, 5, w, 5, "#0003");
  box(g, 22, 24, w - 44, 52, "#f4f9fa"); box(g, 22, 76, w - 44, 5, "#0004");
  g.fillStyle = "#1e78a8"; g.beginPath(); g.arc(66, 54, 15, Math.PI, 0); g.fill(); g.fillRect(46, 57, 40, 4); g.fillRect(52, 64, 28, 3);
  g.font = "800 33px 'Public Sans'"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("Brightway Home", 98, 52);
  const r = rng(3);
  for (let i = 0; i < 4; i++) {
    const x = 22 + i * (w - 44) / 4, ww = (w - 44) / 4 - 9;
    g.fillStyle = fade(g, 0, 98, 0, h, [[0, "#dff4ff"], [1, "#9fd2e6"]]); g.fillRect(x, 98, ww, h - 112);
    for (let k = 0; k < 3; k++) { box(g, x, 132 + k * 34, ww, 3, "#5e8c9e"); for (let q = x + 4; q < x + ww - 9; q += 12 + r() * 5) { const hh = 9 + r() * 15; box(g, q, 132 + k * 34 - hh, 9, hh, pick(r, ["#1e78a8", "#fff", "#f2b34c", "#d9654c", "#6b8792"])); } }
    g.strokeStyle = "#33515c"; g.lineWidth = 3; g.strokeRect(x, 98, ww, h - 112);
  }
}
function bikeShop(g, w, h) {
  box(g, 0, 40, w, h - 40, "#23688a"); for (let y = 48; y < h; y += 11) { box(g, 0, y, w, 1.6, "#123f57"); box(g, 0, y + 1.6, w, 1, "#4f93b3"); }
  poly(g, "#3b2a2c", [-12, 44], [w * .35, -66], [w + 40, -66], [w + 12, 44]); for (let y = -56; y < 40; y += 12) box(g, 0, y, w, 1.5, "#0003");
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, "#0d2c4477"], [1, "#0d2c4411"]]); g.fillRect(0, 40, w, h);
  for (const x of [26, 128]) { box(g, x - 5, 86, 74, 82, "#fff8e6"); g.fillStyle = "#ffcf74"; g.fillRect(x, 91, 64, 72); box(g, x + 30, 91, 4, 72, "#fff8e6"); box(g, x, 125, 64, 3, "#fff8e6"); }
  box(g, -4, 196, w + 8, 46, "#f0e4c8"); g.fillStyle = "#14455e"; g.font = "900 25px 'Public Sans'"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText("Harbor Bike Repair", 14, 220);
  g.fillStyle = fade(g, 0, 262, 0, 400, [[0, "#c47a30"], [1, "#ffdc90"]]); g.fillRect(16, 262, w - 30, 138);
  const bike = (x, y, c) => {
    g.strokeStyle = "#22262b"; g.lineWidth = 3; for (const d of [0, 62]) { g.beginPath(); g.arc(x + d, y, 21, 0, 7); g.stroke(); }
    g.lineWidth = .6; for (const d of [0, 62]) for (let a = 0; a < 6; a++) { g.beginPath(); g.moveTo(x + d + Math.cos(a * .52) * 21, y + Math.sin(a * .52) * 21); g.lineTo(x + d - Math.cos(a * .52) * 21, y - Math.sin(a * .52) * 21); g.stroke(); }
    g.strokeStyle = c; g.lineWidth = 3.6; g.lineJoin = "round"; g.beginPath(); [[0, 0], [20, -31], [52, -31], [28, 0], [0, 0], [28, 0], [18, -36]].forEach(([a, b]) => g.lineTo(x + a, y + b)); g.moveTo(x + 62, y); g.lineTo(x + 50, y - 40); g.stroke();
    g.strokeStyle = "#22262b"; g.beginPath(); g.moveTo(x + 11, y - 38); g.lineTo(x + 26, y - 38); g.moveTo(x + 42, y - 43); g.lineTo(x + 57, y - 42); g.stroke();
  };
  bike(48, 372, "#d8412f"); bike(156, 372, "#f2b34c");
  g.strokeStyle = "#0f3a50"; g.lineWidth = 5; g.strokeRect(16, 262, w - 30, 138); box(g, 0, 418, w, 5, "#123f57");
}

// ---------- Sky, ground and the empty lot ----------
function sky(g, w, h) {
  const r = rng(12), line = h * .84;
  g.fillStyle = fade(g, 0, 0, 0, line, [[0, "#0f3f4d"], [.2, "#1a5f69"], [.36, "#43837f"], [.5, "#a58f7f"], [.62, "#e58f63"], [.78, "#f9b169"], [1, "#ffd99a"]]); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 460; i++) {   // brush strokes
    const y = r() * line, len = 60 + r() * 330; g.globalAlpha = .035 + r() * .06;
    g.fillStyle = y > line * .42 ? pick(r, ["#ffe1a8", "#e0705e", "#fff0c4", "#d98a7a"]) : pick(r, ["#4c9b9b", "#062b35", "#2c7a78"]);
    g.beginPath(); g.ellipse(r() * w, y, len, 2 + r() * 8, -.03, 0, 7); g.fill();
  }
  for (const [cx, cy, k, c] of [[1010, .36, 1.2, "#f4a98a"], [1390, .24, 1, "#c98f8e"], [560, .5, 1, "#f7b58a"], [1240, .56, 1.5, "#ffd2a0"]]) {   // clouds lit from below
    for (let i = 0; i < 46; i++) { const t = r() - .5; g.globalAlpha = .12; g.fillStyle = r() > .4 ? c : "#fff1d0"; g.beginPath(); g.ellipse(cx + t * 230 * k, cy * h + (r() - .5) * 16 - (.25 - t * t) * 44 * k, 34 * k * (1 - Math.abs(t)), 9 * k, 0, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,244,214,${.3 + r() * .6})`; g.beginPath(); g.arc(r() * w, r() * r() * line * .5, .5 + r(), 0, 7); g.fill(); }
  glow(g, 1290, h * .13, 90, "#fff3cf66"); g.fillStyle = "#fff3cf"; g.beginPath(); g.arc(1290, h * .13, 21, 0, 7); g.fill(); g.fillStyle = "#e9d9ad"; for (const [a, b, c] of [[-6, -4, 5], [7, 5, 4], [4, -9, 2.5]]) { g.beginPath(); g.arc(1290 + a, h * .13 + b, c, 0, 7); g.fill(); }
}
function town(g, w, h) {
  const r = rng(12), hill = (y, amp, c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 12) g.lineTo(x, y + Math.sin(x / w * 9 + k) * amp + Math.sin(x / w * 23 + k * 3) * amp * .3); g.lineTo(w, h); g.fill(); };
  hill(70, 26, "#b7856d", 1); hill(120, 22, "#7e7468", 3.4);
  for (let x = 0; x < w;) {
    const bw = 34 + r() * 46, bh = 90 + r() * 110, top = h - bh, c = pick(r, ["#3f5d60", "#35524f", "#54645f", "#604f57"]);
    box(g, x, top, bw + 1, bh, c); if (r() > .35) poly(g, "#29423f", [x - 4, top], [x + bw / 2, top - 16 - r() * 16], [x + bw + 4, top]); else box(g, x + 6, top - 13, 7, 14, "#29423f");
    for (let y = top + 11; y < h; y += 18) for (let q = x + 7; q < x + bw - 8; q += 13) box(g, q, y, 6, 9, r() > .5 ? pick(r, ["#ffd982", "#ffb75a"]) : "#263f3d");
    x += bw;
  }
}
function ground(g, w, h) {   // paving slabs that get wider towards you, then the kerb and the road
  const r = rng(8), kerb = 118, mid = w / 2, at = (x, y) => mid + (x - mid) * (1 + y / 230);
  box(g, 0, 0, w, h, "#5d5a5e");
  let y = 0; for (let row = 0; y < kerb; row++) {
    const rh = 11 + row * 5; for (let x = -200 + (row % 2) * 40; x < w + 200; x += 80) poly(g, pick(r, ["#8f8685", "#9b9190", "#867d80", "#a49894"]), [at(x + 1, y), y + 1], [at(x + 79, y), y + 1], [at(x + 79, y + rh), y + rh], [at(x + 1, y + rh), y + rh]);
    y += rh;
  }
  speckle(g, w, kerb, 5000, r, ["#0002", "#ffffff18", "#4a444433"], 2);
  box(g, 0, kerb, w, 9, "#c2b6ad"); box(g, 0, kerb + 9, w, 11, "#6e6668"); for (let x = 20; x < w; x += 130) box(g, x, kerb, 2, 20, "#4b4549");
  box(g, 0, kerb + 20, w, h, "#2c3238"); 
  for (let i = 0; i < 2600; i++) box(g, r() * w, kerb + 21 + r() * (h - kerb), 2 * r() + .5, r() + .4, pick(r, ["#46505a", "#1b2026", "#59616a"]));
  g.fillStyle = fade(g, 0, 0, 0, h, [[0, "#1b2c4a30"], [1, "#0c1f2caa"]]); g.fillRect(0, 0, w, h);
  g.fillStyle = fade(g, 0, 0, 0, 26, [[0, "#0a0f1599"], [1, "#0a0f1500"]]); g.fillRect(0, 0, w, 26);
  g.fillStyle = fade(g, 0, kerb + 60, 0, h, [[0, "#17232b00"], [1, "#17232b"]]); g.fillRect(0, kerb + 60, w, h);
}
function lightPool(g, w, h) { for (const [x, k] of [[150, 1], [310, .5]]) { g.save(); g.translate(x, 0); g.scale(1, .42); glow(g, 0, 40, 190 * k, "#ffce74dd"); g.restore(); } }
function lot(g, w, h) {   // what was behind the board all along
  const r = rng(22);
  for (let x = 0; x < w - 8; x += 23) { const top = 262 + r() * 14, lean = (r() - .5) * 4; poly(g, pick(r, ["#4f5d54", "#5b665a", "#46544e", "#66705f"]), [x + lean, top + 5], [x + 10 + lean, top], [x + 21 + lean, top + 5], [x + 21, h], [x, h]); box(g, x + 10, top + 24 + r() * 60, 3, 9, "#2c3833"); }
  for (const y of [304, 414]) box(g, 0, y, w, 9, "#3c4943");
  g.fillStyle = fade(g, 0, 250, 0, h, [[0, "#0000"], [1, "#0b1a1acc"]]); g.fillRect(0, 250, w, h - 250);
  g.save(); g.translate(150, 352); g.rotate(-.05); box(g, -58, -25, 118, 54, "#0005"); box(g, -61, -28, 118, 54, "#efe6cf"); g.fillStyle = "#17302c"; g.textAlign = "center"; g.font = "800 21px Besley"; g.fillText("Empty lot", -2, -3); g.font = "600 12px 'Public Sans'"; g.fillText("Nothing sold here", -2, 14); g.restore();
  poly(g, "#5a4436", [4, h], [30, h - 15], [130, h - 24], [230, h - 13], [310, h - 22], [w - 2, h]);
  for (let i = 0; i < 90; i++) { const x = 16 + r() * (w - 32); g.strokeStyle = pick(r, ["#5f8a4c", "#7ba35a", "#3f6a3c", "#a9a75a"]); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (r() - .5) * 8, h - 18, x + (r() - .5) * 26, h - 14 - r() * 34); g.stroke(); }
  for (const [x, s] of [[262, 1], [285, .7]]) { g.fillStyle = "#3a3f42"; g.beginPath(); g.ellipse(x, h - 12 * s, 26 * s, 14 * s, 0, 0, 7); g.fill(); g.fillStyle = "#15181a"; g.beginPath(); g.ellipse(x, h - 14 * s, 12 * s, 6 * s, 0, 0, 7); g.fill(); }
}
function backOfBoard(g, w, h) {   // raw boards, a timber frame and a stencil
  g.beginPath(); g.rect(0, 40, w, h - 40); g.clip(); planks(g, w, h, 5, 9);
  const beam = (x, y, ww, hh) => { box(g, x + 4, y + 5, ww, hh, "#3a200a77"); box(g, x, y, ww, hh, "#e8c791"); box(g, x, y, ww, 2.5, "#fff0cf"); box(g, x, y + hh - 2.5, ww, 2.5, "#a77a42"); for (const [a, b] of [[7, 7], [ww - 9, hh - 9]]) box(g, x + a, y + b, 3, 3, "#5c4a3a"); };
  for (const y of [48, 238, 432]) beam(0, y, w, 22); for (const x of [4, 164, 324]) beam(x, 30, 22, h - 30);
}
function lampPost(g) {
  box(g, 16, 40, 8, 420, "#132a2a"); box(g, 17.5, 40, 2, 420, "#3f6563"); box(g, 10, 410, 20, 50, "#132a2a"); box(g, 6, 450, 28, 10, "#132a2a"); box(g, 11, 150, 18, 6, "#132a2a");
  glow(g, 20, 14, 110, "#ffd98a99"); poly(g, "#fff3c9", [6, -8], [34, -8], [29, 34], [11, 34]); poly(g, "#132a2a", [2, -8], [38, -8], [27, -22], [13, -22]); box(g, 9, 34, 22, 7, "#132a2a"); box(g, 19, -8, 2, 42, "#132a2a"); box(g, 17, -30, 6, 9, "#132a2a");
}

// ---------- Put it together ----------
export const DURATION = 3.9;   // seconds, from pressing the switch to the dust settling
const IMPACT = 2.95;           // when the copycat hits the pavement

export function buildStreet(stage, ground_, still) {
  const set = el("set", stage), place = (cls, x, y, w, h) => { const n = el(cls, set); Object.assign(n.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }); return n; };
  // Positions: x = 0 is the left edge of the page's text, y = 0 is where the shops meet the pavement.
  stage.prepend(flat("sky", 1600, 900, sky, 0, 1));
  place("piece town", -300, -210, 1900, 220).append(flat("", 1900, 220, town, 0, 1.4));
  place("piece paving", -900, 0, 3040, 460).append(flat("", 3040, 460, ground, 0, 1));
  place("piece near", 20, -222, 480, 222).append(flat("", 480, 222, brightway, 12));
  place("piece", 1300, -430, 250, 430).append(flat("", 250, 430, bikeShop, 70));
  const real = place("piece genuine", 524, -460, 350, 460);
  real.append(flat("", 350, 460, g => { candleShop(g); tub(g, 352, 464, .8); tub(g, -4, 464, .66); }, 60));
  place("piece pool", 524, 0, 350, 120).append(flat("", 350, 120, lightPool, 60, 1));
  for (const [i, [x, y]] of FLAMES.entries()) { const f = el("flame", real); f.style.left = `${x}px`; f.style.top = `${y}px`; f.style.animationDelay = `${-i * .37}s`; }
  const halo = el("halo", real), pass = el("door-pass", real);
  for (const [cls, words] of [["", "Hall pass"], ["months", "62 months"], ["", "of sales"]]) el(cls, pass).textContent = words;

  const plot = place("piece plot", 898, -460, 350, 460);
  plot.append(flat("lot", 350, 460, lot, 20));
  const shade = el("fall-shade", plot), props = [el("prop", plot), el("prop second", plot)];
  const bounce = el("bounce", plot), board = el("board", bounce);
  board.append(flat("face", 350, 460, g => candleShop(g, true), 10), flat("back", 350, 460, backOfBoard));
  el("board-edge", board);
  const dust = Array.from({ length: 44 }, () => el("dust", plot));
  place("piece lamp-post", 1256, -452, 40, 460).append(flat("", 40, 460, lampPost, 110));
  const beam = el("beam", set);
  el("street-flag", set).textContent = "The AI buys here";   // for small screens, where the price tickets are further down

  // Fit the set to the page: beside the headline on wide screens, below it on narrow ones.
  function resize() {
    const wide = innerWidth >= 1000, s = stage.getBoundingClientRect(), w = ground_.getBoundingClientRect();
    const scale = wide ? w.width / 1240 : s.width / 775;
    set.style.transform = `translate(${wide ? w.left - s.left : -498 * scale}px, ${w.bottom - s.top}px) scale(${scale})`;
  }
  resize();

  // The signature moment. Each line: what moves, its poses, when it starts and how long it takes (ms).
  const tilt = (x, z, offset, easing = "ease-in-out") => ({ transform: `rotateX(${x}deg) rotateZ(${z}deg)`, offset, easing });
  const hit = IMPACT * 1000;
  const moves = [
    [beam, [{ transform: "translateX(-560px) skewX(-14deg)", opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .8 }, { transform: "translateX(1440px) skewX(-14deg)", opacity: 0 }], 0, 1600, "cubic-bezier(.4,.1,.6,.9)"],
    [pass, [{ transform: "rotate(-3deg)", boxShadow: "0 2px 4px #0007, 0 0 0 1.5px #f6cf4e" }, { transform: "scale(2.1) rotate(3deg)", boxShadow: "0 3px 6px #0007, 0 0 34px 12px #fff0a8", offset: .4 }, { transform: "scale(1.45) rotate(-2deg)", boxShadow: "0 3px 6px #0007, 0 0 20px 5px #ffe98a" }], 700, 900, "cubic-bezier(.3,1.4,.5,1)"],
    [halo, [{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "scale(1.6)", offset: .4 }, { opacity: .9, transform: "scale(1.1)" }], 700, 1100, "ease-out"],
    // Once the light has passed, the board rocks from foot to foot, a bit more each time.
    // Then it leans back as if it might recover, and topples forward, slowly at first.
    [board, [tilt(0, 0, 0), tilt(-2, 1.1, .09), tilt(1, -1.5, .2), tilt(-3, 2, .32), tilt(1.5, -2.3, .44), tilt(5, .6, .53, "cubic-bezier(.62,0,.92,.5)"), tilt(-90, 0, 1)], 1150, hit - 1150],
    [bounce, [0, -9, 0, -2.5, 0].map((y, i) => ({ transform: `translateY(${y}px)`, offset: [0, .3, .6, .8, 1][i], easing: i % 2 ? "ease-in" : "ease-out" })), hit, 420],
    [shade, [{ opacity: 0, transform: "scaleY(.05)" }, { opacity: .8, transform: "scaleY(1)" }], hit - 800, 800, "ease-in"],
    [props[0], [{ transform: "rotate(24deg)" }, { transform: "rotate(20deg)", offset: .3 }, { transform: "rotate(82deg)", offset: .86 }, { transform: "rotate(78deg)", offset: .93 }, { transform: "rotate(82deg)" }], hit - 700, 1100, "ease-in"],
    [props[1], [{ transform: "rotate(-22deg)" }, { transform: "rotate(-19deg)", offset: .3 }, { transform: "rotate(-74deg)", offset: .86 }, { transform: "rotate(-70deg)", offset: .93 }, { transform: "rotate(-74deg)" }], hit - 600, 1100, "ease-in"],
    [set, [0, 11, -6, 3, -1, 0].map(y => ({ translate: `0 ${y}px` })), hit, 420, "ease-out"],
    // Dust shoots out along the ground at the edges and billows up in the middle.
    ...dust.map((d, i) => {
      const x = i / (dust.length - 1) - .5, r = rng(i + 3); r();
      const side = x * (820 + r() * 260), up = (1 - Math.abs(x) * 1.4) * (30 + r() * 130), size = 1.8 + r() * 2.4;
      return [d, [{ transform: `translate(${x * 380}px, ${40 + r() * 50}px) scale(.3)`, opacity: 0 }, { opacity: 1, offset: .08 },
        { transform: `translate(${side * .8}px, ${20 - up * .7}px) scale(${size * .8})`, opacity: .8, offset: .45 },
        { transform: `translate(${side}px, ${10 - up}px) scale(${size})`, opacity: 0 }], hit - 20, 700 + r() * 220, "cubic-bezier(.1,.6,.4,1)"];
    }),
  ];
  const run = moves.map(([node, frames, delay, duration, easing = "linear"]) => {
    const a = node.animate(frames, { delay, duration, easing, fill: "both" });
    a.pause(); a.currentTime = 0;
    return a;
  });
  const seek = t => run.forEach(a => { a.pause(); a.currentTime = Math.min(t, DURATION) * 1000; });
  return {
    resize, seek, duration: DURATION, impact: IMPACT,
    play() { seek(0); if (still.matches) seek(DURATION); else run.forEach(a => a.play()); },
    reset() { seek(0); },
    // Layers further away move less, so the street has depth.
    look(x, y) { set.style.setProperty("--px", x.toFixed(3)); set.style.setProperty("--py", y.toFixed(3)); },
    rest(on) { stage.classList.toggle("asleep", on); },
  };
}
