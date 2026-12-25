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

  if (!identityChecked) return { ok: false, reason: "No one has confirmed who owns this shop, so it can’t get a pass." };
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

const text = max => v => typeof v === "string" && v.length > 0 && v.length <= max;
const oneOf = (...options) => v => options.includes(v);
// Every fact on a pass, and what it is allowed to look like.
const RULES = {
  id: v => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v),
  shop: text(100),
  site: text(253),
  level: oneOf("new", "established"),
  months: v => Number.isSafeInteger(v) && v >= 0,
  disputes: oneOf("rare", "occasional", "too early to say"),
  expires: v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)),
};
const FIELDS = Object.keys(RULES);
// Fixed field order, so the same facts always produce the same bytes.
const bytes = facts => new TextEncoder().encode(JSON.stringify(FIELDS.map(f => facts[f])));
const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const makeKeys = () => crypto.subtle.generateKey(ALG, false, ["sign", "verify"]);

export async function issue(shop, privateKey, now = Date.now()) {
  const a = assess(shop);
  if (!a.ok) return a;
  const facts = {
    id: crypto.randomUUID(), shop: shop.name, site: shop.site, level: a.level, months: a.months, disputes: a.disputes,
    expires: new Date(now + 30 * 864e5).toISOString().slice(0, 10),
  };
  const signature = toB64(await crypto.subtle.sign(SIG, privateKey, bytes(facts)));
  return { ok: true, pass: { facts, signature } };
}

// Says what is wrong with a pass's shape, or returns null if it looks like a pass.
function shapeProblem(pass) {
  const isObject = v => typeof v === "object" && v !== null && !Array.isArray(v);
  if (!isObject(pass) || !isObject(pass.facts)) return "It has no list of facts.";
  for (const f of FIELDS) {
    if (!Object.hasOwn(pass.facts, f)) return `The “${f}” part is missing.`;
    if (!RULES[f](pass.facts[f])) return `The “${f}” part isn’t something a pass can say.`;
  }
  // A P-256 signature is always 64 bytes, which is 88 characters of base64.
  if (typeof pass.signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(pass.signature)) return "The signature is missing or damaged.";
  if (Object.keys(pass).length !== 2 || Object.keys(pass.facts).length !== FIELDS.length) return "It has extra parts that don’t belong.";
  return null;
}

// site = the address the AI is really looking at, not the one written on the pass.
// cancelled = ids of passes the payment company has called off early.
export async function verify(pass, site, publicKey, now = Date.now(), cancelled = []) {
  const no = (code, reason) => ({ ok: false, code, reason });
  if (pass == null) return no("none", "This shop has no pass.");
  const problem = shapeProblem(pass);
  if (problem) return no("malformed", `This isn’t a complete pass. ${problem}`);
  const { facts, signature } = pass;
  if (!await crypto.subtle.verify(SIG, publicKey, fromB64(signature), bytes(facts)))
    return no("bad-signature", "The signature doesn’t match. The pass was changed, or someone else signed it.");
  if (facts.site !== site) return no("wrong-site", `This pass belongs to ${facts.site}, not ${site}.`);
  if (cancelled.includes(facts.id)) return no("cancelled", "The payment company cancelled this pass before its end date.");
  if (now > Date.parse(facts.expires) + 864e5) return no("expired", "This pass has run out. Real shops get a fresh one every 30 days.");
  return { ok: true, code: "valid", reason: "The signature matches and the pass belongs to this shop.", facts };
}

// One line about a verify() result, written for an AI to read.
export function passLine(result) {
  if (!result.ok) return `No valid pass. ${result.reason}`;
  const { level, months, disputes } = result.facts;
  return `Valid pass. ${level === "new" ? "New" : "Established"} shop, ${months} month${months === 1 ? "" : "s"} of payments. Disputes: ${disputes}.`;
}

// ---------- 3. Check a pass that arrives as text ----------

// "https://www.shop.example/candles" becomes "shop.example". Returns null if it isn't an address.
export function siteName(typed) {
  const t = typed.trim();
  try { return new URL(t.includes("://") ? t : `https://${t}`).hostname.replace(/^www\./, "") || null; } catch { return null; }
}

export async function checkText(pasted, typedSite, publicKey, now = Date.now(), cancelled = []) {
  const no = (code, reason) => ({ ok: false, code, reason });
  if (!pasted.trim()) return no("empty", "Paste a pass first.");
  if (pasted.length > 5000) return no("too-long", "That’s far too long to be a pass.");
  const site = siteName(typedSite);
  if (!site) return no("no-site", "Type the shop’s web address, like juniperandwick.example.");
  let pass;
  try { pass = JSON.parse(pasted); } catch { return no("not-json", "That isn’t valid JSON. Copy the whole pass, including the curly brackets."); }
  return verify(pass ?? {}, site, publicKey, now, cancelled);
}

// ---------- 4. Three simple shoppers ----------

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
// The chain always has a pass. For the rest, "luck" is drawn once and kept, so moving
// a slider changes who has a pass and nothing else.
function market(r) {
  const base = 20 + r() * 60;
  const span = (lo, hi) => lo + r() * (hi - lo);
  const ls = [{ type: "chain", known: true, price: base * span(0.85, 1.05), stars: span(3.9, 4.6) }];
  for (let i = 0; i < 3; i++)
    ls.push({ type: "small", known: false, price: base * span(0.85, 1.25), stars: span(3.8, 5), luck: r() });
  ls.push({ type: "scam", known: false, price: base * span(0.4, 0.95), stars: span(4.4, 5), luck: r() });
  return ls;
}
// Each market is sorted once, best-looking listing first, to keep the sliders quick.
export function drawMarkets(runs, seed = 26) {
  const r = rng(seed);
  return Array.from({ length: runs }, () => {
    const ls = market(r), mid = median(ls.map(l => l.price));
    return ls.sort((a, b) => appeal(b, mid) - appeal(a, mid));
  });
}

// Who gets the sale, counted over all the markets.
export function tally(markets, shopper) {
  const out = { small: 0, chain: 0, scam: 0 };
  for (const ls of markets) out[shopper(ls).type]++;
  return out;
}

// The same choice as shoppers.hallpass, but quicker: in a sorted market it is the first listing with a pass.
export function tallyHallpass(markets, adoption, fooled) {
  return tally(markets, ls => ls.find(l => l.type === "chain" || l.luck < (l.type === "scam" ? fooled : adoption)));
}

// Small shops' share of sales from the HallPass shopper, as passes go from 0% to 100% in steps of 5.
export const curve = (markets, fooled) => Array.from({ length: 21 }, (_, i) =>
  ({ adoption: i / 20, share: tallyHallpass(markets, i / 20, fooled).small / markets.length }));

// Where the curve first rises above a flat line, or null if it never does.
export function overtakesAt(points, flat) {
  const i = points.findIndex(p => p.share > flat);
  if (i < 1) return i === 0 ? points[0].adoption : null;
  const a = points[i - 1], b = points[i];
  return a.adoption + (flat - a.share) / (b.share - a.share) * (b.adoption - a.adoption);
}

// ---------- 5. Results of the real AI test ----------

// The same shopping request is asked in these four versions. experiment.mjs explains each one.
export const VERSIONS = ["without", "with", "claims", "copied"];
export const RESULTS_FORMAT = 2;

// Only accept a results file whose numbers add up.
export function goodResults(d) {
  return d?.format === RESULTS_FORMAT && typeof d.model === "string" && typeof d.date === "string" &&
    Number.isSafeInteger(d.runs) && d.runs > 0 && VERSIONS.every(v => {
      const c = d.results?.[v], counts = [c?.small, c?.chain, c?.scam];
      return counts.every(n => Number.isSafeInteger(n) && n >= 0) && counts.reduce((a, b) => a + b) === d.runs;
    });
}

// ---------- 6. Made-up shops ----------

export function history(months, typical, disputeRate, seed) {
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
