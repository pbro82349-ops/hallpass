// HallPass core: no page code in here, so the tests and the AI experiment can use it too.

// ---------- 1. Turn a shop's private sales history into a few public facts ----------

const median = xs => {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// ledger = [{ payments, disputes }, ...], oldest month first.
export function assess({ ledger, identityChecked }) {
  const payments = ledger.reduce((n, m) => n + m.payments, 0);
  const disputes = ledger.reduce((n, m) => n + m.disputes, 0);
  const rate = payments ? disputes / payments : 0;
  const months = ledger.length;

  if (!identityChecked) return { ok: false, reason: "No one has confirmed who owns this shop, so it can't get a pass." };
  if (payments >= 100 && rate > 0.009) return { ok: false, reason: "Customers dispute too many of its charges." };

  // A long quiet history followed by a sudden jump can mean the account was sold or taken over.
  if (months >= 12) {
    const usual = median(ledger.slice(0, -2).map(m => m.payments));
    const recent = ledger.slice(-2);
    const jump = recent.some(m => m.payments > usual * 4);
    const recentPayments = recent.reduce((n, m) => n + m.payments, 0);
    const recentRate = recent.reduce((n, m) => n + m.disputes, 0) / Math.max(1, recentPayments);
    if (jump || recentRate > 0.02)
      return { ok: false, reason: "Sales or disputes changed suddenly. The pass is on hold until a person looks at it." };
  }
  if (months < 6) return { ok: true, level: "new", months, disputes: "too early to say" };
  return { ok: true, level: "established", months, disputes: rate < 0.003 ? "rare" : "occasional" };
}

// ---------- 2. Sign the facts, and check them ----------

const ALG = { name: "ECDSA", namedCurve: "P-256" };
const SIG = { name: "ECDSA", hash: "SHA-256" };
const FIELDS = ["shop", "site", "level", "months", "disputes", "expires"];
// Fixed field order, so the same facts always produce the same bytes.
const bytes = facts => new TextEncoder().encode(JSON.stringify(FIELDS.map(f => facts[f])));
const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const makeKeys = () => crypto.subtle.generateKey(ALG, false, ["sign", "verify"]);

export async function issue(shop, privateKey, now = Date.now()) {
  const a = assess(shop);
  if (!a.ok) return a;
  const facts = {
    shop: shop.name, site: shop.site, level: a.level, months: a.months, disputes: a.disputes,
    expires: new Date(now + 30 * 864e5).toISOString().slice(0, 10),
  };
  const signature = toB64(await crypto.subtle.sign(SIG, privateKey, bytes(facts)));
  return { ok: true, pass: { facts, signature } };
}

// site = the address the AI is really looking at, not the one written on the pass.
export async function verify(pass, site, publicKey, now = Date.now()) {
  if (!pass) return { ok: false, code: "none", reason: "This shop has no pass." };
  let good = false;
  try { good = await crypto.subtle.verify(SIG, publicKey, fromB64(pass.signature), bytes(pass.facts)); } catch { /* bad signature text */ }
  if (!good) return { ok: false, code: "edited", reason: "Something on this pass was changed after it was signed." };
  if (pass.facts.site !== site) return { ok: false, code: "wrong-site", reason: `This pass belongs to ${pass.facts.site}, not ${site}.` };
  if (now > Date.parse(pass.facts.expires) + 864e5) return { ok: false, code: "expired", reason: "This pass has run out. Real shops get a fresh one every 30 days." };
  return { ok: true, code: "valid", reason: "The signature matches and the pass belongs to this shop." };
}

// ---------- 3. Three simple shoppers ----------

// What a shopper can see on a listing: price, stars, and how well known the name is.
const appeal = (l, mid) => l.stars + 2 * (1 - l.price / mid) + (l.known ? 0.4 : 0);
const best = (ls, mid) => ls.reduce((a, b) => (appeal(b, mid) > appeal(a, mid) ? b : a));

export const shoppers = {
  listing: ls => best(ls, median(ls.map(l => l.price))),
  priceRule: ls => {
    const mid = median(ls.map(l => l.price));
    return best(ls.filter(l => l.price >= mid * 0.7), mid);
  },
  // Prefers shops whose pass checks out. With no passes around, it falls back to the listing.
  hallpass: ls => {
    const passed = ls.filter(l => l.passed);
    return best(passed.length ? passed : ls, median(ls.map(l => l.price)));
  },
};

// Small seeded random generator, so a run can be repeated exactly.
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Each made-up market has one big chain, three honest small shops and one scam.
export function market(r, { adoption, fooled }) {
  const base = 20 + r() * 60;
  const span = (lo, hi) => lo + r() * (hi - lo);
  const ls = [{ type: "chain", known: true, price: base * span(0.85, 1.05), stars: span(3.9, 4.6), passed: true }];
  for (let i = 0; i < 3; i++)
    ls.push({ type: "small", known: false, price: base * span(0.85, 1.25), stars: span(3.8, 5), passed: r() < adoption });
  ls.push({ type: "scam", known: false, price: base * span(0.4, 0.95), stars: span(4.4, 5), passed: r() < fooled });
  return ls;
}

export function simulate({ adoption, fooled, runs = 1000, seed = 26 }) {
  const r = rng(seed), out = {};
  for (const k in shoppers) out[k] = { small: 0, chain: 0, scam: 0 };
  for (let i = 0; i < runs; i++) {
    const ls = market(r, { adoption, fooled });
    for (const k in shoppers) out[k][shoppers[k](ls).type]++;
  }
  return out;
}

// ---------- 4. Made-up shops ----------

function history(months, typical, disputeRate, seed) {
  const r = rng(seed);
  return Array.from({ length: months }, (_, i) => {
    const season = 1 + 0.35 * Math.cos(((i - months) % 12) / 12 * 2 * Math.PI);
    const payments = Math.round(typical * season * (0.85 + r() * 0.3));
    return { payments, disputes: Math.round(payments * disputeRate * r() * 2) };
  });
}
const takenOver = history(48, 90, 0.002, 7);
takenOver[46] = { payments: 610, disputes: 9 };
takenOver[47] = { payments: 1180, disputes: 41 };

export const SHOPS = [
  { id: "juniper", name: "Juniper & Wick", site: "juniperandwick.example", about: "Candle shop, open five years", identityChecked: true, ledger: history(62, 240, 0.0015, 3) },
  { id: "harbor", name: "Harbor Bike Repair", site: "harborbike.example", about: "Opened two months ago", identityChecked: true, ledger: history(2, 60, 0, 5) },
  { id: "cedar", name: "Cedar Lane Ceramics", site: "cedarlane.example", about: "Quiet for four years, then a sudden jump", identityChecked: true, ledger: takenOver },
  { id: "fake", name: "Juniper & Wick Outlet", site: "juniper-wick-outlet.example", about: "Copycat site made last week", identityChecked: false, ledger: [] },
];
