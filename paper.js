// Drawings used below the street: the printing on the pass, its seal and signature, and the row of little shops.
// Everything is plain SVG made from numbers, so there are no picture files to load.
import { rng } from "./core.js";

export const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  n.append(...kids);
  return n;
};
const path = points => "M" + points.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L");

// Fine wavy lines like the ones on banknotes. Each line is the one before it, slightly shifted.
export function wavyPrint() {
  const pic = svg("svg", { class: "wavy", viewBox: "0 0 640 330", preserveAspectRatio: "none", "aria-hidden": "true" });
  for (let i = 0; i < 26; i++) {
    const pts = [];
    for (let x = -10; x <= 650; x += 7)
      pts.push([x, 165 + Math.sin(x / 74 + i * .16) * (62 + i * 4) * Math.cos(x / 410 + i * .05) + (i - 13) * 7]);
    pic.append(svg("path", { d: path(pts) }));
  }
  return pic;
}

// The seal: loops drawn the way a spirograph draws them.
export function seal() {
  const pic = svg("svg", { class: "seal", viewBox: "-60 -60 120 120", "aria-hidden": "true" });
  const teeth = [];
  for (let i = 0; i <= 96; i++) { const a = i / 48 * Math.PI, r = i % 2 ? 57 : 53; teeth.push([Math.cos(a) * r, Math.sin(a) * r]); }
  pic.append(svg("path", { class: "wax", d: path(teeth) + "Z" }));
  for (const [R, d, turns] of [[33, 16, 7], [25, 12, 5]]) {
    const pts = [];
    for (let i = 0; i <= 700; i++) { const a = i / 700 * Math.PI * 2; pts.push([R * Math.cos(a) + d * Math.cos(a * turns * 2 + a), R * Math.sin(a) + d * Math.sin(a * turns * 2 + a)]); }
    pic.append(svg("path", { class: "loops", d: path(pts) }));
  }
  pic.append(svg("circle", { class: "eye", r: 13 }), svg("path", { class: "tick", d: "M-6 0l4.5 5L7-6" }));
  return pic;
}

// Turns a pass's real signature into a pen stroke, so every pass has its own.
export function penStroke(signature) {
  const b = [...atob(signature)].map(c => c.charCodeAt(0) / 255);
  let x = 6, y = 34, d = `M${x} ${y}`;
  for (let i = 0; i < 22; i++) {
    const nx = 14 + i * 11.4 + b[i] * 9, ny = i % 2 ? 40 + b[i + 22] * 10 : 34 - b[i + 22] * (i % 6 ? 17 : 32);
    d += `C${(x + 9).toFixed(1)} ${(y - 8 + b[i + 40] * 12).toFixed(1)} ${(nx - 10).toFixed(1)} ${(ny + 9).toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)}`;
    x = nx; y = ny;
  }
  d += `C${x + 14} ${y + 14} ${x - 120} 58 40 54`;
  return svg("svg", { class: "pen", viewBox: "0 0 290 62", "aria-hidden": "true" }, svg("path", { d, pathLength: 1 }));
}

// Two edges that fit together, for the tear line between the pass and its signature.
export function tearEdges(top, bottom) {
  const r = rng(9), n = 46, edge = Array.from({ length: n + 1 }, (_, i) => [i / n * 100, i % 2 ? 1 + r() * 3 : 7 + r() * 3]);
  const at = (list, y) => list.map(([x, d]) => `${x.toFixed(2)}% ${y(d)}`).join(",");
  top.style.clipPath = `polygon(0 0,100% 0,${at([...edge].reverse(), d => `calc(100% - ${(11 - d).toFixed(1)}px)`)})`;
  bottom.style.clipPath = `polygon(${at(edge, d => `${d.toFixed(1)}px`)},100% 100%,0 100%)`;
}

// Twenty small shops. Each one stands for 5% of small shops, and it is painted in once it has a pass.
export function littleStreet() {
  const r = rng(31), walls = ["#17473d", "#a63a3a", "#23688a", "#d8622f", "#6b4a78", "#f7ead0", "#2f7d6b"];
  return Array.from({ length: 20 }, (_, i) => {
    const h = 62 + Math.floor(r() * 5) * 9, top = 128 - h, wall = walls[(i * 3 + Math.floor(r() * 2)) % 7], cloth = walls[(i * 3 + 4) % 7];
    const pic = svg("svg", { viewBox: "0 0 60 130", class: "tiny-shop", "aria-hidden": "true" });
    const roof = i % 3 === 0 ? `M3 ${top}L30 ${top - 20}L57 ${top}Z` : i % 3 === 1 ? `M1 ${top}V${top - 6}H59V${top}Z` : `M3 ${top}V${top - 8}H20V${top - 15}H40V${top - 8}H57V${top}Z`;
    const paint = (tag, a, fill, cls = "") => { const n = svg(tag, { ...a, class: "p " + cls }); n.style.setProperty("--c", fill); return n; };
    pic.append(paint("path", { d: roof }, "#17302c"), paint("rect", { x: 3, y: top, width: 54, height: h }, wall));
    for (const x of [11, 25, 39]) if (h > 70) pic.append(paint("rect", { x, y: top + 9, width: 10, height: h > 84 ? 20 : 12 }, "#ffe9a0", "pane"));
    pic.append(paint("rect", { x: 7, y: 92, width: 28, height: 28 }, "#fff0b8", "pane"), paint("rect", { x: 39, y: 92, width: 14, height: 36 }, "#17302c"));
    for (let k = 0; k < 6; k++) pic.append(paint("path", { d: `M${3 + k * 9} 80h9v8a4.5 4.5 0 0 1-9 0z` }, k % 2 ? "#fff8e4" : cloth));
    pic.append(paint("rect", { x: 41.5, y: 97, width: 9, height: 12 }, "#f6cf4e", "mini-pass"));
    return pic;
  });
}
