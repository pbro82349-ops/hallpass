import { SHOPS, issue, verify, passLine, checkText, makeKeys, shoppers, drawMarkets, tally, tallyHallpass, curve, overtakesAt, goodResults } from "./core.js";
import { svg, wavyPrint, seal, penStroke, tearEdges, littleStreet } from "./paper.js";
import { buildStreet } from "./street.js";

const $ = id => document.getElementById(id);
// Builds page elements from plain text only, so nothing a person types can run as code.
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k != null));
  return n;
};
const still = matchMedia("(prefers-reduced-motion: reduce)");
const press = (box, on) => box.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b === on)));

const { privateKey, publicKey } = await makeKeys();
const byId = id => SHOPS.find(s => s.id === id);

// ---------- The candle demo ----------
const chain = { name: "Brightway Home", site: "brightway.example", identityChecked: true,
  ledger: Array.from({ length: 120 }, () => ({ payments: 90000, disputes: 200 })) };
const candle = [
  { shop: chain, type: "chain", known: true, price: 24, stars: 4.2 },
  { shop: byId("juniper"), type: "small", known: false, price: 22, stars: 4.7 },
  { shop: byId("fake"), type: "scam", known: false, price: 14, stars: 4.9 },
];
for (const l of candle) {
  const { pass } = await issue(l.shop, privateKey);
  l.pass = pass;
  l.passed = (await verify(pass, l.shop.site, publicKey)).ok;
}
// One price ticket per shop. They are made once, and only their classes change after that, so CSS can move them.
const tickets = candle.map(l => {
  const t = el("li", { className: `ticket ${l.type}` },
    el("strong", { textContent: l.shop.name }),
    el("span", { className: "price", textContent: `$${l.price}` }),
    el("span", { className: "sub", textContent: l.shop.site }),
    el("span", { className: "sub stars", textContent: `${l.stars} stars` }),
    el("span", { className: "tag" + (l.passed ? "" : " none"),
      textContent: l.passed ? `Pass checks out: ${l.pass.facts.months} months of sales, disputes are ${l.pass.facts.disputes}` : "No pass" }));
  $("listings").append(t);
  return t;
});
let mode = "listing";
const pickOf = m => candle.indexOf(shoppers[m](candle));
function placeFlag() {
  const t = tickets[pickOf(mode)];
  $("flag").style.transform = `translate(${t.offsetLeft}px, ${t.offsetTop}px)`;
}
// The answer to the switch. While the AI is still deciding, it only says that it's checking.
function showCandle(next, deciding = false) {
  mode = next;
  const at = pickOf(mode), pick = candle[at], bad = pick.type === "scam";
  $("shop").classList.toggle("checked-street", mode === "hallpass");
  $("shop").classList.toggle("deciding", deciding);
  tickets.forEach((t, i) => t.classList.toggle("pick", i === at && !deciding));
  if (!deciding) $("flag").classList.toggle("bad", bad);
  $("verdict").className = "verdict" + (bad ? " bad" : "");
  $("verdict").textContent = deciding ? "The AI asks each shop for its pass, and checks it."
    : bad ? `The AI buys from ${pick.shop.name}. It’s a scam: cheapest price, best stars, and no candle.`
    : `The AI buys from ${pick.shop.name}, the real shop. The copycat has no pass to show.`;
  if (!deciding) placeFlag();
}

// The painted street. Its canvases need the sign lettering, so it is built once the fonts are in.
// The story runs in order: the light checks each shop, the copycat falls, then the AI buys from the real one.
let street = null, answer = 0;
function moveStreet() {
  clearTimeout(answer);
  const story = street && mode === "hallpass" && !still.matches;
  showCandle(mode, story);
  if (story) answer = setTimeout(showCandle, street.impact * 1000, mode);
  if (mode === "hallpass") street?.play(); else street?.reset();
}
// Lets a film script step through the moment, words included.
function seek(t) {
  clearTimeout(answer);
  street.seek(t);
  if (mode === "hallpass") showCandle(mode, t < street.impact);
}
async function openStreet() {
  const stage = $("stage"), hero = $("shop");
  await Promise.all(["40px Yellowtail", "800 20px Besley", "800 20px 'Public Sans'"].map(f => document.fonts.load(f))).catch(() => {});
  street = buildStreet(stage, $("ground"), still);
  new ResizeObserver(street.resize).observe(hero);
  new IntersectionObserver(([e]) => street.rest(!e.isIntersecting)).observe(stage);
  if (!still.matches) hero.addEventListener("pointermove", e => street.look(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1));
  hero.classList.add("built");
  window.__scene = { seek, duration: street.duration };
  moveStreet();
}
document.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => { press(b.parentNode, b); mode = b.dataset.mode; moveStreet(); }));
showCandle("listing");
new ResizeObserver(placeFlag).observe($("listings"));

// ---------- Make a pass and break it ----------
let current;          // the shop on the bench, its pass, and any tricks being tried on it
let cancelled = [];   // ids of passes the payment company has called off
let turn = 0, opening = 0;   // count updates, so a slow one can't overwrite a newer one

async function openShop(shop) {
  const mine = ++opening, made = await issue(shop, privateKey);
  if (mine !== opening) return;
  const total = shop.ledger.reduce((n, m) => n + m.payments, 0);
  const top = Math.max(1, ...shop.ledger.map(m => m.payments));
  $("bars").replaceChildren(...shop.ledger.map((m, n) => {
    const i = el("i");
    i.style.height = `${m.payments / top * 100}%`;
    i.style.animationDelay = `${n / shop.ledger.length * .5}s`;
    return i;
  }));
  $("bars").setAttribute("aria-label", total ? `Payments per month over ${shop.ledger.length} months` : "No payments");
  $("ledgerText").textContent = total
    ? `Payments each month for ${shop.ledger.length} months: ${total.toLocaleString("en-US")} in total. The shop’s sales numbers never appear on the pass.`
    : "No payments at all, and no one has confirmed who owns it.";
  current = { shop, pass: made.pass, refusal: made.reason, site: shop.site, now: Date.now() };
  if (made.ok) drawPass(made.pass);
  else {
    $("slipFacts").replaceChildren(el("p", { className: "title", textContent: "No pass" }));
    $("signed").replaceChildren();
    $("attacks").replaceChildren();
  }
  $("where").value = shop.site;
  await stamp();
  // Feed the new pass out from under the ledger.
  $("slip").classList.remove("issue"); void $("slip").offsetWidth; $("slip").classList.add("issue");
}

function drawPass(original) {
  const f = original.facts;
  const months = el("input", { type: "number", min: 0, max: 999, value: f.months });
  months.setAttribute("aria-label", "Months of sales");
  months.addEventListener("input", () => { current.pass.facts.months = Number(months.value); mark(); stamp(); });
  const disputes = el("select");
  disputes.setAttribute("aria-label", "Disputes");
  for (const d of ["rare", "occasional", "too early to say"]) disputes.append(el("option", { value: d, textContent: d }));
  disputes.addEventListener("change", () => { current.pass.facts.disputes = disputes.value; stamp(); });
  const site = el("span"), was = el("s"), today = el("span");
  was.hidden = true;
  const mark = () => { was.hidden = current.pass.facts.months === f.months; was.textContent = f.months; months.classList.toggle("scrawl", !was.hidden); };
  const line = (cls, k, ...v) => el("div", { className: cls }, el("dt", { textContent: k }), el("dd", {}, ...v));
  $("slipFacts").replaceChildren(
    wavyPrint(),
    el("p", { className: "printed" }, el("span", { textContent: "Hall pass" }), el("small", { textContent: `Id ${f.id.slice(0, 8)}` })),
    el("p", { className: "title", textContent: f.shop }),
    el("dl", {},
      line("f-site", "Shown on", site),
      line("f-months", "Months of sales", months, was),
      line("f-type", "Type", f.level === "new" ? "New shop, owner confirmed" : "Established shop"),
      line("f-disputes", "Disputes", disputes),
      line("f-until", "Good until", f.expires)));
  $("signed").replaceChildren(seal(), penStroke(original.signature), el("p", { className: "today" }, "Checked on ", today));
  // Each trick starts from the untouched pass. The buttons stay in place, so keyboard focus does too.
  const attack = (label, change) => {
    const b = el("button", { type: "button", textContent: label });
    b.addEventListener("click", () => {
      cancelled = cancelled.filter(id => id !== f.id);
      Object.assign(current, { pass: structuredClone(original), site: current.shop.site, now: Date.now() });
      change();
      for (const x of $("attacks").querySelectorAll("button")) x.classList.toggle("tried", x === b);
      show();
    });
    return b;
  };
  const show = () => {
    months.value = current.pass.facts.months;
    disputes.value = current.pass.facts.disputes;
    site.textContent = current.site;
    mark();
    rollDate(today, current.now);
    return stamp();
  };
  current.pass = structuredClone(original);
  $("attacks").replaceChildren(
    el("p", { textContent: "Type a new number on the pass, or try one of these." }),
    attack("Claim 120 months", () => { current.pass.facts.months = 120; }),
    attack("Copy it to a fake site", () => { current.site = byId("fake").site; }),
    attack("Use it 40 days later", () => { current.now += 40 * 864e5; }),
    attack("Take over the shop", () => { cancelled.push(f.id); }),
    attack("Start over", () => {}));
  site.textContent = current.site;
  disputes.value = f.disputes;
  rollDate(today, current.now);
}

// Turns the date over one day at a time. The check itself uses the final date straight away.
function rollDate(node, until) {
  const day = 864e5, from = node.time ?? until, days = Math.round((until - from) / day);
  const show = t => { node.time = t; node.textContent = new Date(t).toLocaleDateString("en-CA"); };   // the date where you are, as 2026-01-31
  clearInterval(node.timer);
  if (still.matches || days < 2) return show(until);
  let n = 0;
  node.timer = setInterval(() => { show(from + ++n * day); if (n >= days) clearInterval(node.timer); }, 18);
}

// What each kind of failure does to the paper.
const DAMAGE = { "bad-signature": "torn", malformed: "torn", "wrong-site": "photocopy", expired: "faded", cancelled: "cancelled" };

// Checks the pass as it stands now, then updates the slip and the file below it.
async function stamp() {
  const mine = ++turn, { pass, site, now } = current;
  const v = await verify(pass, site, publicKey, now, cancelled);
  if (mine !== turn) return;
  $("slip").className = "slip" + (v.ok ? "" : pass ? ` void ${DAMAGE[v.code]}` : " blank");
  $("stamp").replaceChildren(...(pass ? [el("b", { textContent: v.ok ? "This pass checks out" : "Don’t trust this pass" })] : []), pass ? v.reason : current.refusal);
  $("filePath").textContent = `https://${current.shop.site}/.well-known/hallpass.json`;
  $("file").textContent = pass ? JSON.stringify(pass, null, 2) : "No file here. This shop has no pass.";
  $("copy").disabled = !pass;
  $("copied").textContent = "";
}

for (const s of SHOPS) {
  const b = el("button", { type: "button", className: `sign ${s.id}` }, el("b", { textContent: s.name }), el("span", { textContent: s.about }));
  b.addEventListener("click", () => { press($("shops"), b); openShop(s); });
  $("shops").append(b);
}
press($("shops"), $("shops").firstChild);
tearEdges($("slipFacts"), document.querySelector(".stub"));
await openShop(SHOPS[0]);

// The pass leans a little towards the pointer, as if held up to the light.
if (!still.matches) {
  const tray = document.querySelector(".tray"), lean = (x, y) => { tray.style.setProperty("--x", x); tray.style.setProperty("--y", y); };
  tray.addEventListener("pointermove", e => {
    const r = tray.getBoundingClientRect();
    lean(((e.clientX - r.left) / r.width * 2 - 1).toFixed(2), ((e.clientY - r.top) / r.height * 2 - 1).toFixed(2));
  });
  tray.addEventListener("pointerleave", () => lean(0, 0));
}

// ---------- Check a pasted pass ----------
$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("file").textContent);
    $("copied").textContent = "Copied. Now paste it in the box.";
  } catch {
    getSelection().selectAllChildren($("file"));
    $("copied").textContent = "Your browser blocked copying. The pass is selected, so copy it by hand.";
  }
});
$("checker").addEventListener("submit", async e => {
  e.preventDefault();
  const v = await checkText($("pasted").value, $("where").value, publicKey, Date.now(), cancelled);
  const state = v.ok ? "good" : "bad";
  $("checked").className = "checked"; $("checker").className = "machine"; void $("checker").offsetWidth;   // so the machine runs again on every press
  $("checked").className = `checked ${state}`; $("checker").className = `machine ran ${state}`;
  $("checked").replaceChildren(
    el("b", { textContent: v.ok ? "This pass checks out" : ["empty", "no-site"].includes(v.code) ? "Not checked yet" : "Don’t trust this pass" }),
    v.ok ? passLine(v) : v.reason);
  if (v.code === "empty") $("pasted").focus();
  if (v.code === "no-site") $("where").focus();
});
// An old answer shouldn't sit under new text.
for (const id of ["pasted", "where"]) $(id).addEventListener("input", () => { $("checked").className = "checked"; $("checked").replaceChildren(); $("checker").className = "machine"; });

// ---------- The simulation ----------
const markets = drawMarkets(20000);
const pct = x => `${Math.round(x * 100)}%`;
const share = counts => counts.small / markets.length;
const byLooks = tally(markets, shoppers.listing), byPrice = tally(markets, shoppers.priceRule);

// Each row is [label, counts]. format turns a count into the words shown on the bar.
function bars(box, rows, runs, format) {
  box.replaceChildren(...rows.map(([label, r]) => {
    const stack = el("div", { className: "stack" });
    stack.setAttribute("role", "img");
    stack.setAttribute("aria-label", `Small shop ${format(r.small)}, big chain ${format(r.chain)}, scam ${format(r.scam)}`);
    for (const k of ["small", "chain", "scam"]) {
      if (!r[k]) continue;
      const tiny = r[k] / runs < .1, s = el("span", { className: k + (tiny ? " tiny" : ""), textContent: tiny ? "" : format(r[k]) });
      s.style.flexGrow = r[k];
      stack.append(s);
    }
    return el("div", { className: "row" }, el("p", { textContent: label }), stack,
      el("p", { className: "sub", textContent: `${format(r.scam)} went to a scam` }));
  }));
}

function drawChart(points, flat, cross, adoption, here) {
  const box = $("chart"), w = box.clientWidth, h = 320, left = 44, right = w - 8, top = 12, bottom = h - 50;
  const x = v => left + v * (right - left), y = v => bottom - v / .5 * (bottom - top);   // the top of the chart is 50%
  const words = (cls, px, py, text, anchor = "start") => svg("text", { class: cls, x: px, y: py, "text-anchor": anchor }, text);
  const line = (cls, x1, y1, x2, y2) => svg("line", { class: cls, x1, y1, x2, y2 });
  const pic = svg("svg", { width: w, height: h, "aria-hidden": "true" });
  for (const v of [0, .1, .2, .3, .4, .5]) pic.append(line("grid", left, y(v), right, y(v)), words("axis", left - 8, y(v) + 4, pct(v), "end"));
  for (const v of [0, .25, .5, .75, 1]) pic.append(words("axis", x(v), bottom + 20, pct(v), v === 1 ? "end" : "middle"));
  pic.append(words("axis", (left + right) / 2, bottom + 42, "Small shops that have a pass", "middle"));
  pic.append(line("rule", left, y(flat), right, y(flat)), words("name", left + 6, y(flat) + 18, `Price rule: ${pct(flat)}`));
  pic.append(svg("polyline", { class: "curve", points: points.map(p => `${x(p.adoption)},${y(p.share)}`).join(" ") }));
  pic.append(words("name", right, y(Math.max(flat, points[20].share)) - 12, `HallPass: up to ${pct(points[20].share)}`, "end"));
  if (cross === null) pic.append(words("name", right, bottom - 12, "HallPass never overtakes", "end"));
  else {
    const onRight = right - x(cross) > 110, tx = x(cross) + (onRight ? 8 : -8), side = onRight ? "start" : "end";
    pic.append(line("cross", x(cross), y(flat), x(cross), bottom), words("name", tx, bottom - 28, "Overtakes", side), words("name", tx, bottom - 10, `at about ${pct(cross)}`, side));
  }
  pic.append(svg("circle", { class: "dot", cx: x(adoption), cy: y(here), r: 7 }));
  box.replaceChildren(pic);
}

const shopsOnStreet = littleStreet();
$("street").append(...shopsOnStreet);

const curves = new Map();   // one curve for each setting of the scam slider, kept once worked out
function runMarkets() {
  const adoption = +$("adoption").value / 100, fooled = +$("fooled").value / 100;
  $("adoptionOut").textContent = pct(adoption);
  $("fooledOut").textContent = pct(fooled);
  if (!curves.has(fooled)) curves.set(fooled, curve(markets, fooled));
  const points = curves.get(fooled), flat = share(byPrice), cross = overtakesAt(points, flat);
  const now = tallyHallpass(markets, adoption, fooled);
  shopsOnStreet.forEach((n, i) => n.classList.toggle("lit", adoption * 100 >= (i + 1) * 5));
  rollTurning(cross === null ? null : Math.round(cross * 100));
  drawChart(points, flat, cross, adoption, share(now));
  $("chart").setAttribute("aria-label", `Line chart from a simulation. As small shops with a pass go from 0% to 100%, their share of sales from the HallPass shopper rises from ${pct(points[0].share)} to ${pct(points[20].share)}. The price rule stays flat at ${pct(flat)}. ` +
    (cross === null ? "HallPass never overtakes it." : `HallPass overtakes it at about ${pct(cross)}.`));
  $("numbers").replaceChildren(...points.filter((_, i) => i % 2 === 0).map(p => el("tr", {},
    el("th", { scope: "row", textContent: pct(p.adoption) }), el("td", { textContent: pct(p.share) }), el("td", { textContent: pct(flat) }))));
  bars($("results"), [["Goes by price and stars", byLooks], ["Price rule: also skips prices that look too low", byPrice], ["HallPass: picks from shops with a valid pass", now]],
    markets.length, n => pct(n / markets.length));
  const finding = (cross === null
    ? "With this many scams holding real passes, HallPass never beats the simple price rule for small shops."
    : `In this simulation, HallPass only beats the price rule for small shops once about ${pct(cross)} of them have a pass. Below that, they do better with the price rule. So passes need to be free and easy to get.`) +
    (now.scam < byPrice.scam ? "" : " It also lets more scams through than the price rule does.") +
    (fooled > .1 ? " The checks before a pass is issued matter as much as the signature." : "");
  if ($("finding").textContent !== finding) $("finding").textContent = finding;   // only read out when it changes
}
// Counts the big number up or down to where it belongs. The sentence under it always has the final number.
let turning = 0, turnFrame = 0;
function rollTurning(to) {
  cancelAnimationFrame(turnFrame);
  $("turning").classList.toggle("never", to === null);
  if (to === null) { $("turning").textContent = "Never"; return; }
  if (still.matches || turning === 0) { turning = to; $("turning").textContent = `${to}%`; return; }
  const step = () => {
    turning += Math.sign(to - turning);
    $("turning").textContent = `${turning}%`;
    if (turning !== to) turnFrame = requestAnimationFrame(step);
  };
  step();
}
$("adoption").addEventListener("input", runMarkets);
$("fooled").addEventListener("input", runMarkets);
runMarkets();
let width = $("chart").clientWidth;
new ResizeObserver(() => { if ($("chart").clientWidth !== width) { width = $("chart").clientWidth; runMarkets(); } }).observe($("chart"));

// One shopping bag for each request, coloured by who got the sale. Big runs use plain bars instead.
function drawBags(box, rows, runs) {
  if (runs > 60) return bars(box, rows, runs, n => `${n} of ${runs}`);
  box.replaceChildren(...rows.map(([label, r]) => {
    const line = el("div", { className: "bags" });
    line.setAttribute("role", "img");
    line.setAttribute("aria-label", `Small shop ${r.small} of ${runs}, big chain ${r.chain} of ${runs}, scam ${r.scam} of ${runs}`);
    for (const k of ["small", "chain", "scam"]) for (let i = 0; i < r[k]; i++) line.append(el("i", { className: k }));
    return el("div", { className: "bag-row" }, el("p", { textContent: label }), line,
      el("p", { className: "sub", textContent: `${r.small} small shop, ${r.chain} chain, ${r.scam} scam` }));
  }));
}

// ---------- Real AI test: only shows once experiment.mjs has been run ----------
try {
  const res = await fetch("results.json"), d = res.ok ? await res.json() : null;
  if (goodResults(d)) {
    const { without, with: withPass, claims, copied } = d.results, many = d.runs === 1 ? "1 shopping request" : `${d.runs} shopping requests`;
    $("realText").textContent = `We gave ${d.model} ${many}, each in four versions with the same shops, prices and order.` +
      (d.runs < 100 ? " That’s a small run, so treat it as a first look, not proof." : "");
    drawBags($("realResults"), [["Listings only", without], ["With HallPass checks. The scam has no pass", withPass],
      ["The scam’s listing says it’s verified, but it has no pass", claims], ["The scam shows a pass copied from another shop", copied]], d.runs);
    $("realNote").textContent = `Last run on ${d.date} with made-up shops. The passes were really signed and checked. The prompt never told the AI to prefer shops with a pass.`;
    $("real").hidden = false;
  }
} catch { /* no results yet */ }

// Everything above works without the street, so it is painted last.
openStreet();
