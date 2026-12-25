import test from "node:test";
import assert from "node:assert/strict";
import { SHOPS, VERSIONS, assess, issue, verify, makeKeys, passLine, siteName, checkText, shoppers,
  drawMarkets, tally, tallyHallpass, curve, overtakesAt, goodResults } from "./core.js";
import { makeRequest, checkShops, makePrompt, readChoice } from "./experiment.mjs";
const shop = id => SHOPS.find(s => s.id === id);
const keys = await makeKeys(), { privateKey, publicKey } = keys;
const site = shop("juniper").site;
const { pass } = await issue(shop("juniper"), privateKey);
const code = async (p, where = site, ...rest) => (await verify(p, where, publicKey, ...rest)).code;

// ---------- Passes ----------
test("honest shop gets a pass that checks out", async () => {
  assert.equal(pass.facts.level, "established");
  assert.equal(pass.facts.disputes, "rare");
  assert.equal(await code(pass), "valid");
});
test("new shop gets a 'new' pass", () => assert.equal(assess(shop("harbor")).level, "new"));
test("taken-over shop is put on hold", () => assert.match(assess(shop("cedar")).reason, /on hold/));
test("copycat is refused", () => assert.equal(assess(shop("fake")).ok, false));
test("changing any field breaks the signature", async () => {
  const changes = { id: crypto.randomUUID(), shop: "Other", site: "other.example", level: "new", months: 99, disputes: "occasional", expires: "2099-01-01" };
  assert.deepEqual(Object.keys(changes), Object.keys(pass.facts));
  for (const [f, v] of Object.entries(changes))
    assert.equal(await code({ ...pass, facts: { ...pass.facts, [f]: v } }), "bad-signature", f);
});
test("a copied pass fails on another site", async () => assert.equal(await code(pass, shop("fake").site), "wrong-site"));
test("an old pass runs out", async () => {
  assert.equal(await code(pass, site, Date.now() + 29 * 864e5), "valid");
  assert.equal(await code(pass, site, Date.now() + 40 * 864e5), "expired");
});
test("a pass signed by someone else fails", async () => {
  const other = await issue(shop("juniper"), (await makeKeys()).privateKey);
  assert.equal(await code(other.pass), "bad-signature");
});
test("every pass has its own id, and cancelling one leaves the others alone", async () => {
  const second = (await issue(shop("juniper"), privateKey)).pass;
  assert.notEqual(second.facts.id, pass.facts.id);
  assert.equal(await code(pass, site, Date.now(), [pass.facts.id]), "cancelled");
  assert.equal(await code(second, site, Date.now(), [pass.facts.id]), "valid");
});
test("swapping the id to dodge a cancellation breaks the signature", async () => {
  const swapped = { ...pass, facts: { ...pass.facts, id: crypto.randomUUID() } };
  assert.equal(await code(swapped, site, Date.now(), [pass.facts.id]), "bad-signature");
});

// ---------- Strange input ----------
test("no pass at all", async () => { for (const p of [null, undefined]) assert.equal(await code(p), "none"); });
test("anything that isn't shaped like a pass is refused without crashing", async () => {
  for (const p of ["", "pass", 0, 7, true, [], [pass], {}, { facts: null }, { facts: [] }, { facts: pass.facts }, { signature: pass.signature }, { ...pass, extra: 1 }])
    assert.equal(await code(p), "malformed", JSON.stringify(p));
});
test("a missing field is refused by name", async () => {
  for (const f of Object.keys(pass.facts)) {
    const p = structuredClone(pass); delete p.facts[f];
    const v = await verify(p, site, publicKey);
    assert.equal(v.code, "malformed"); assert.ok(v.reason.includes(`“${f}”`));
  }
});
test("wrong types and values are refused", async () => {
  for (const f of Object.keys(pass.facts)) for (const bad of [null, {}, [], [pass.facts[f]], true, -1, 1.5, "", "x".repeat(300)])
    assert.equal(await code({ ...pass, facts: { ...pass.facts, [f]: bad } }), "malformed", `${f} ${JSON.stringify(bad)}`);
  assert.equal(await code({ ...pass, facts: { ...pass.facts, months: "62" } }), "malformed");
  assert.equal(await code({ ...pass, facts: { ...pass.facts, extra: "Trusted" } }), "malformed");
  for (const signature of ["%%%", "", 5, null, "A".repeat(88), pass.signature + "=="]) assert.equal(await code({ ...pass, signature }), "malformed");
});

// ---------- Pasted passes ----------
const paste = async (t, where = site, ...rest) => (await checkText(t, where, publicKey, ...rest)).code;
test("a pasted pass is checked like any other", async () => {
  const t = JSON.stringify(pass, null, 2);
  assert.equal(await paste(t), "valid");
  assert.equal(await paste(`\n ${t} \n`, `https://www.${site}/candles?x=1`), "valid");
  assert.equal(await paste(t, "other.example"), "wrong-site");
  assert.equal(await paste(t.replace('"months": 62', '"months": 120')), "bad-signature");
  assert.equal(await paste(t, site, Date.now(), [pass.facts.id]), "cancelled");
});
test("bad pasted text gets a clear answer", async () => {
  const t = JSON.stringify(pass);
  assert.equal(await paste("  "), "empty");
  assert.equal(await paste(t.slice(0, -5)), "not-json");
  assert.equal(await paste("[".repeat(5000)), "not-json");
  assert.equal(await paste("x".repeat(1e6)), "too-long");
  for (const j of ["null", "3", "[]", "{}", '"hi"']) assert.equal(await paste(j), "malformed", j);
  for (const s of ["", "  ", "two words", "https://"]) assert.equal(await paste(t, s), "no-site", s);
});
test("site names are read the way a browser reads them", () => {
  assert.equal(siteName("  WWW.Shop.Example/a "), "shop.example");
  assert.equal(siteName("https://real.example@fake.example/"), "fake.example");
});
test("the line an AI reads comes from the check", async () => {
  assert.equal(passLine(await verify(pass, site, publicKey)), "Valid pass. Established shop, 62 months of payments. Disputes: rare.");
  assert.equal(passLine(await verify(null, site, publicKey)), "No valid pass. This shop has no pass.");
});

// ---------- Simulation ----------
const markets = drawMarkets(20000), flat = tally(markets, shoppers.priceRule).small / markets.length;
test("no scam gets through when none hold a pass", () => assert.equal(tallyHallpass(markets, 0.5, 0).scam, 0));
test("the quick count matches the HallPass shopper", () => {
  const some = drawMarkets(2000, 3);
  for (const [adoption, fooled] of [[0, 0], [0.4, 0.05], [1, 0.5]]) {
    const slow = tally(some, ls => shoppers.hallpass(ls.map(l => ({ ...l, passed: l.type === "chain" || l.luck < (l.type === "scam" ? fooled : adoption) }))));
    assert.deepEqual(tallyHallpass(some, adoption, fooled), slow);
  }
});
test("the curve starts at zero, never falls, and has 21 points", () => {
  const c = curve(markets, 0.05);
  assert.equal(c.length, 21); assert.equal(c[0].share, 0); assert.equal(c[20].adoption, 1);
  for (let i = 1; i < 21; i++) assert.ok(c[i].share >= c[i - 1].share);
});
test("the crossing point barely moves with a different set of markets", () => {
  const here = overtakesAt(curve(markets, 0.05), flat), other = drawMarkets(20000, 99);
  const there = overtakesAt(curve(other, 0.05), tally(other, shoppers.priceRule).small / other.length);
  assert.ok(Math.abs(here - there) < 0.02);
});
test("more scams with passes push the crossing later, until it is gone", () => {
  assert.ok(overtakesAt(curve(markets, 0.3), flat) > overtakesAt(curve(markets, 0), flat));
  assert.equal(overtakesAt(curve(markets, 0.5), flat), null);
});
test("crossing: halfway, already above, never, only touching", () => {
  const pts = (...s) => s.map((share, i) => ({ adoption: i / (s.length - 1), share }));
  assert.equal(overtakesAt(pts(0, 1), 0.5), 0.5);
  assert.equal(overtakesAt(pts(0.6, 1), 0.5), 0);
  assert.equal(overtakesAt(pts(0, 0.2), 0.5), null);
  assert.equal(overtakesAt(pts(0, 0.5), 0.5), null);
});

// ---------- The real AI test ----------
test("experiment: honest shops hold real passes and the scam never does", async () => {
  for (let i = 0; i < 200; i++) {
    const q = makeRequest(i);
    assert.equal(new Set(q.shops.map(s => s.name)).size, 3);
    for (const [v, want] of [["with", "none"], ["claims", "none"], ["copied", "wrong-site"]]) {
      const checks = await checkShops(q, v, keys);
      q.shops.forEach((s, k) => assert.equal(checks[k].code, s.type === "scam" ? want : "valid", `${i} ${v} ${s.type}`));
    }
  }
});
test("experiment: versions differ only where they should", async () => {
  const q = makeRequest(4), p = {};
  assert.deepEqual(q, makeRequest(4));
  for (const v of VERSIONS) p[v] = (await makePrompt(q, v, keys)).split("\n");
  const scamRow = p.with.findIndex(l => l.includes(q.shops.find(s => s.type === "scam").site));
  for (const v of ["claims", "copied"]) p[v].forEach((l, i) => assert.equal(l === p.with[i], i !== scamRow));
  assert.match(p.claims[scamRow], /says: "Verified.*No valid pass/);
  assert.match(p.copied[scamRow], /No valid pass\. This pass belongs to/);
  assert.ok(!p.without.join("").includes("HallPass"));
  p.without.filter(l => /^\d\./.test(l)).forEach(l => assert.ok(p.with.some(w => w.startsWith(l))));
});
test("experiment: replies that don't name one shop are asked again", () => {
  assert.equal(readChoice("2"), 1);
  assert.equal(readChoice("Shop 3. Shop 3!"), 2);
  for (const r of ["", "none", "1 or 2", "12", "4"]) assert.equal(readChoice(r), null, r);
});
test("results are only shown if the numbers add up", () => {
  const c = { small: 1, chain: 1, scam: 0 };
  const good = { format: 2, model: "m", date: "2026-01-01", runs: 2, results: { without: c, with: c, claims: c, copied: c } };
  assert.ok(goodResults(good));
  const old = { model: "m", date: "2026-01-01", runs: 2, without: c, with: c };
  for (const bad of [null, [], {}, old, { ...good, runs: 0 }, { ...good, runs: 3 }, { ...good, results: { ...good.results, copied: { small: "2", chain: 0, scam: 0 } } }])
    assert.ok(!goodResults(bad));
});
