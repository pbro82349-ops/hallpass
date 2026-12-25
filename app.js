import { SHOPS, issue, verify, passLine, checkText, makeKeys, shoppers, drawMarkets, tally, tallyHallpass, curve, overtakesAt, goodResults } from "./core.js";

const $ = id => document.getElementById(id);
// Builds page elements from plain text only, so nothing a person types can run as code.
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k != null));
  return n;
};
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
function showCandle(mode) {
  const pick = shoppers[mode](candle), bad = pick.type === "scam";
  $("listings").replaceChildren(...candle.map(l => el("li", { className: l === pick ? "pick" + (bad ? " bad" : "") : "" },
    el("strong", { textContent: l.shop.name }),
    el("span", { className: "price", textContent: `$${l.price}` }),
    el("span", { className: "sub", textContent: l.shop.site }),
    el("span", { className: "sub", textContent: `${l.stars} stars` }),
    mode === "hallpass" ? el("span", { className: "tag" + (l.passed ? "" : " none"),
      textContent: l.passed ? `Pass checks out: ${l.pass.facts.months} months of sales, disputes are ${l.pass.facts.disputes}` : "No pass" }) : null)));
  $("verdict").className = "verdict" + (bad ? " bad" : "");
  $("verdict").textContent = bad
    ? `The AI buys from ${pick.shop.name}. It’s a scam: cheapest price, best stars, and no candle.`
    : `The AI buys from ${pick.shop.name}, the real shop. The copycat has no sales history to show.`;
}
document.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => { press(b.parentNode, b); showCandle(b.dataset.mode); }));
showCandle("listing");

// ---------- Make a pass and break it ----------
let current;          // the shop on the bench, its pass, and any tricks being tried on it
let cancelled = [];   // ids of passes the payment company has called off
let turn = 0, opening = 0;   // count updates, so a slow one can't overwrite a newer one

async function openShop(shop) {
  const mine = ++opening, made = await issue(shop, privateKey);
  if (mine !== opening) return;
  const total = shop.ledger.reduce((n, m) => n + m.payments, 0);
  const top = Math.max(1, ...shop.ledger.map(m => m.payments));
  $("bars").replaceChildren(...shop.ledger.map(m => { const i = el("i"); i.style.height = `${m.payments / top * 100}%`; return i; }));
  $("bars").setAttribute("aria-label", total ? `Payments per month over ${shop.ledger.length} months` : "No payments");
  $("ledgerText").textContent = total
    ? `Payments each month for ${shop.ledger.length} months: ${total.toLocaleString("en-US")} in total. The shop’s sales numbers never appear on the pass.`
    : "No payments at all, and no one has confirmed who owns it.";
  current = { shop, pass: made.pass, refusal: made.reason, site: shop.site, now: Date.now() };
  if (made.ok) drawPass(made.pass);
  else {
    $("slipFacts").replaceChildren(el("p", { className: "title", textContent: "No pass" }));
    $("attacks").replaceChildren();
  }
  $("where").value = shop.site;
  await stamp();
}

function drawPass(original) {
  const f = original.facts;
  const months = el("input", { type: "number", min: 0, max: 999, value: f.months });
  months.setAttribute("aria-label", "Months of sales");
  months.addEventListener("input", () => { current.pass.facts.months = Number(months.value); stamp(); });
  const disputes = el("select");
  disputes.setAttribute("aria-label", "Disputes");
  for (const d of ["rare", "occasional", "too early to say"]) disputes.append(el("option", { value: d, textContent: d }));
  disputes.addEventListener("change", () => { current.pass.facts.disputes = disputes.value; stamp(); });
  const site = el("span");
  const line = (k, v) => [el("dt", { textContent: k }), el("dd", {}, v)];
  $("slipFacts").replaceChildren(
    el("p", { className: "title", textContent: f.shop }),
    el("dl", {}, ...line("Shown on", site),
      ...line("Type", f.level === "new" ? "New shop, owner confirmed" : "Established shop"),
      ...line("Months of sales", months), ...line("Disputes", disputes), ...line("Good until", f.expires)));
  // Each trick starts from the untouched pass. The buttons stay in place, so keyboard focus does too.
  const attack = (label, change) => {
    const b = el("button", { type: "button", textContent: label });
    b.addEventListener("click", () => {
      cancelled = cancelled.filter(id => id !== f.id);
      Object.assign(current, { pass: structuredClone(original), site: current.shop.site, now: Date.now() });
      change();
      show();
    });
    return b;
  };
  const show = () => {
    months.value = current.pass.facts.months;
    disputes.value = current.pass.facts.disputes;
    site.textContent = current.site;
    return stamp();
  };
  current.pass = structuredClone(original);
  $("attacks").replaceChildren(
    el("p", { textContent: "Type a new number on the pass, or try one of these:" }),
    attack("Claim 120 months", () => { current.pass.facts.months = 120; }),
    attack("Copy it to a fake site", () => { current.site = byId("fake").site; }),
    attack("Use it 40 days later", () => { current.now += 40 * 864e5; }),
    attack("Take over the shop", () => { cancelled.push(f.id); }),
    attack("Start over", () => {}));
  site.textContent = current.site;
  disputes.value = f.disputes;
}

// Checks the pass as it stands now, then updates the slip and the file below it.
async function stamp() {
  const mine = ++turn, { pass, site, now } = current;
  const v = await verify(pass, site, publicKey, now, cancelled);
  if (mine !== turn) return;
  $("slip").className = "slip" + (v.ok ? "" : pass ? " void" : " blank");
  $("stamp").replaceChildren(...(pass ? [el("b", { textContent: v.ok ? "This pass checks out" : "Don’t trust this pass" })] : []), pass ? v.reason : current.refusal);
  $("filePath").textContent = `https://${current.shop.site}/.well-known/hallpass.json`;
  $("file").textContent = pass ? JSON.stringify(pass, null, 2) : "No file here. This shop has no pass.";
  $("copy").disabled = !pass;
  $("copied").textContent = "";
}

for (const s of SHOPS) {
  const b = el("button", { type: "button" }, s.name, el("span", { textContent: s.about }));
  b.addEventListener("click", () => { press($("shops"), b); openShop(s); });
  $("shops").append(b);
}
press($("shops"), $("shops").firstChild);
await openShop(SHOPS[0]);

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
  $("checked").className = "checked " + (v.ok ? "good" : "bad");
  $("checked").replaceChildren(
    el("b", { textContent: v.ok ? "This pass checks out" : ["empty", "no-site"].includes(v.code) ? "Not checked yet" : "Don’t trust this pass" }),
    v.ok ? passLine(v) : v.reason);
  if (v.code === "empty") $("pasted").focus();
  if (v.code === "no-site") $("where").focus();
});
// An old answer shouldn't sit under new text.
for (const id of ["pasted", "where"]) $(id).addEventListener("input", () => { $("checked").className = "checked"; $("checked").replaceChildren(); });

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

const svg = (tag, attrs, ...kids) => {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  n.append(...kids);
  return n;
};
function drawChart(points, flat, cross, adoption, here) {
  const box = $("chart"), w = box.clientWidth, h = 300, left = 44, right = w - 8, top = 12, bottom = h - 50;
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

const curves = new Map();   // one curve for each setting of the scam slider, kept once worked out
function runMarkets() {
  const adoption = +$("adoption").value / 100, fooled = +$("fooled").value / 100;
  $("adoptionOut").textContent = pct(adoption);
  $("fooledOut").textContent = pct(fooled);
  if (!curves.has(fooled)) curves.set(fooled, curve(markets, fooled));
  const points = curves.get(fooled), flat = share(byPrice), cross = overtakesAt(points, flat);
  const now = tallyHallpass(markets, adoption, fooled);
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
$("adoption").addEventListener("input", runMarkets);
$("fooled").addEventListener("input", runMarkets);
runMarkets();
let width = $("chart").clientWidth;
new ResizeObserver(() => { if ($("chart").clientWidth !== width) { width = $("chart").clientWidth; runMarkets(); } }).observe($("chart"));

// ---------- Real AI test: only shows once experiment.mjs has been run ----------
try {
  const res = await fetch("results.json"), d = res.ok ? await res.json() : null;
  if (goodResults(d)) {
    const { without, with: withPass, claims, copied } = d.results, many = d.runs === 1 ? "1 shopping request" : `${d.runs} shopping requests`;
    $("realText").textContent = `We gave ${d.model} ${many}, each in four versions with the same shops, prices and order.` +
      (d.runs < 100 ? " That’s a small run, so treat it as a first look, not proof." : "");
    bars($("realResults"), [["Listings only", without], ["With HallPass checks. The scam has no pass", withPass],
      ["The scam’s listing says it’s verified, but it has no pass", claims], ["The scam shows a pass copied from another shop", copied]], d.runs, n => `${n} of ${d.runs}`);
    $("realNote").textContent = `Last run on ${d.date} with made-up shops. The passes were really signed and checked. The prompt never told the AI to prefer shops with a pass.`;
    $("real").hidden = false;
  }
} catch { /* no results yet */ }
