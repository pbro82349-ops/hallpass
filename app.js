import { SHOPS, issue, verify, makeKeys, shoppers, simulate } from "./core.js";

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
let current;
async function openShop(shop) {
  const total = shop.ledger.reduce((n, m) => n + m.payments, 0);
  const top = Math.max(1, ...shop.ledger.map(m => m.payments));
  $("bars").replaceChildren(...shop.ledger.map(m => { const i = el("i"); i.style.height = `${m.payments / top * 100}%`; return i; }));
  $("bars").setAttribute("aria-label", total ? `Payments per month over ${shop.ledger.length} months` : "No payments");
  $("ledgerText").textContent = total
    ? `Payments each month for ${shop.ledger.length} months: ${total.toLocaleString("en-US")} in total. The shop’s sales numbers never appear on the pass.`
    : "No payments at all, and no one has confirmed who owns it.";
  current = { shop, made: await issue(shop, privateKey), site: shop.site, now: Date.now() };
  if (current.made.ok) current.pass = structuredClone(current.made.pass);
  await drawSlip();
}

async function stamp() {
  const v = await verify(current.pass, current.site, publicKey, current.now);
  $("slip").className = "slip" + (v.ok ? "" : " void");
  $("slip").querySelector(".stamp").replaceChildren(
    el("b", { textContent: v.ok ? "This pass checks out" : "Don’t trust this pass" }), v.reason);
}

async function drawSlip() {
  const { shop, made, pass, site } = current, slip = $("slip"), attacks = $("attacks");
  if (!made.ok) {
    slip.className = "slip blank";
    slip.replaceChildren(el("p", { className: "title", textContent: "No pass" }), el("p", { textContent: made.reason }));
    attacks.replaceChildren();
    return;
  }
  const f = pass.facts;
  const months = el("input", { type: "number", min: 0, max: 999, value: f.months });
  months.setAttribute("aria-label", "Months of sales");
  months.addEventListener("input", () => { f.months = Number(months.value); stamp(); });
  const disputes = el("select");
  disputes.setAttribute("aria-label", "Disputes");
  for (const d of ["rare", "occasional", "too early to say"]) disputes.append(el("option", { value: d, textContent: d, selected: d === f.disputes }));
  disputes.addEventListener("change", () => { f.disputes = disputes.value; stamp(); });
  const line = (k, v) => [el("dt", { textContent: k }), el("dd", {}, v)];
  slip.replaceChildren(
    el("p", { className: "title", textContent: f.shop }),
    el("dl", {}, ...line("Shown on", site),
      ...line("Type", f.level === "new" ? "New shop, owner confirmed" : "Established shop"),
      ...line("Months of sales", months), ...line("Disputes", disputes), ...line("Good until", f.expires)),
    el("div", { className: "stamp" }));
  const attack = (label, change) => {
    const b = el("button", { type: "button", textContent: label });
    b.addEventListener("click", async () => {
      Object.assign(current, { pass: structuredClone(made.pass), site: shop.site, now: Date.now() });
      change();
      await drawSlip();
    });
    return b;
  };
  attacks.replaceChildren(
    el("p", { textContent: "Type a new number on the pass, or try one of these:" }),
    attack("Claim 120 months", () => { current.pass.facts.months = 120; }),
    attack("Copy it to a fake site", () => { current.site = byId("fake").site; }),
    attack("Use it 40 days later", () => { current.now += 40 * 864e5; }),
    attack("Start over", () => {}));
  await stamp();
}
for (const s of SHOPS) {
  const b = el("button", { type: "button" }, s.name, el("span", { textContent: s.about }));
  b.addEventListener("click", () => { press($("shops"), b); openShop(s); });
  $("shops").append(b);
}
press($("shops"), $("shops").firstChild);
await openShop(SHOPS[0]);

// ---------- 1,000 markets ----------
const pct = (n, d) => Math.round(n / d * 100);
function bars(box, rows, runs) {
  box.replaceChildren(...rows.map(([label, r]) => {
    const stack = el("div", { className: "stack" });
    stack.setAttribute("role", "img");
    stack.setAttribute("aria-label", `Small shop ${pct(r.small, runs)}%, big chain ${pct(r.chain, runs)}%, scam ${pct(r.scam, runs)}%`);
    for (const k of ["small", "chain", "scam"]) {
      if (!r[k]) continue;
      const share = r[k] / runs, s = el("span", { className: k + (share < .08 ? " tiny" : ""), textContent: share < .08 ? "" : `${pct(r[k], runs)}%` });
      s.style.flexGrow = r[k];
      stack.append(s);
    }
    return el("div", { className: "row" }, el("p", { textContent: `${label}: ${pct(r.scam, runs)}% of purchases went to a scam` }), stack);
  }));
}
function runMarkets() {
  const adoption = +$("adoption").value / 100, fooled = +$("fooled").value / 100;
  $("adoptionOut").textContent = `${$("adoption").value}%`;
  $("fooledOut").textContent = `${$("fooled").value}%`;
  const r = simulate({ adoption, fooled });
  bars($("results"), [["Goes by price and stars", r.listing], ["Also skips prices that look too low", r.priceRule], ["Prefers shops with a valid pass", r.hallpass]], 1000);
  const safer = r.hallpass.scam < r.priceRule.scam, fairer = r.hallpass.small >= r.priceRule.small;
  $("finding").textContent = safer && fairer
    ? "At these settings, HallPass avoids more scams and sends at least as many sales to small shops as the price rule does."
    : safer
    ? "At these settings, HallPass avoids more scams but sends more sales to the big chain, because too few small shops have a pass. That’s why passes need to be free and easy to get."
    : "At these settings, too many scams hold real passes, so the simple price rule is safer. The checks before a pass is issued matter as much as the signature.";
}
$("adoption").addEventListener("input", runMarkets);
$("fooled").addEventListener("input", runMarkets);
runMarkets();

// ---------- Real AI test: only shows once experiment.mjs has been run ----------
try {
  const res = await fetch("results.json");
  if (res.ok) {
    const d = await res.json();
    if (d.runs > 0) {
      $("realText").textContent = `We gave ${d.model} the same ${d.runs} shopping requests twice, once with pass results and once without.`;
      bars($("realResults"), [["Without passes", d.without], ["With passes", d.with]], d.runs);
      $("realNote").textContent = `Run on ${d.date} with made-up shops, listed in random order. The prompt never told the AI to prefer shops with a pass.`;
      $("real").hidden = false;
    }
  }
} catch { /* no results yet */ }
