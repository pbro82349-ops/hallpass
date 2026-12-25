import test from "node:test";
import assert from "node:assert/strict";
import { SHOPS, assess, issue, verify, makeKeys, simulate } from "./core.js";
const shop = id => SHOPS.find(s => s.id === id);
const { privateKey, publicKey } = await makeKeys();

test("honest shop gets a pass that checks out", async () => {
  const { pass } = await issue(shop("juniper"), privateKey);
  assert.equal(pass.facts.level, "established");
  assert.equal(pass.facts.disputes, "rare");
  assert.equal((await verify(pass, shop("juniper").site, publicKey)).code, "valid");
});
test("new shop gets a 'new' pass", () => assert.equal(assess(shop("harbor")).level, "new"));
test("taken-over shop is put on hold", () => assert.match(assess(shop("cedar")).reason, /on hold/));
test("copycat is refused", () => assert.equal(assess(shop("fake")).ok, false));
test("changing any field breaks the pass", async () => {
  const { pass } = await issue(shop("juniper"), privateKey);
  for (const f of Object.keys(pass.facts)) {
    const bad = structuredClone(pass);
    bad.facts[f] = f === "months" ? 99 : bad.facts[f] + "x";
    assert.equal((await verify(bad, shop("juniper").site, publicKey)).code, "edited", f);
  }
});
test("a copied pass fails on another site", async () => {
  const { pass } = await issue(shop("juniper"), privateKey);
  assert.equal((await verify(pass, shop("fake").site, publicKey)).code, "wrong-site");
});
test("an old pass runs out", async () => {
  const { pass } = await issue(shop("juniper"), privateKey);
  assert.equal((await verify(pass, shop("juniper").site, publicKey, Date.now() + 40 * 864e5)).code, "expired");
});
test("a pass signed by someone else fails", async () => {
  const other = await makeKeys();
  const { pass } = await issue(shop("juniper"), other.privateKey);
  assert.equal((await verify(pass, shop("juniper").site, publicKey)).code, "edited");
});
test("junk signature does not crash the check", async () => {
  const { pass } = await issue(shop("juniper"), privateKey);
  assert.equal((await verify({ ...pass, signature: "%%%" }, shop("juniper").site, publicKey)).ok, false);
});
test("passes only: no scam gets through when none hold a pass", () =>
  assert.equal(simulate({ adoption: 0.5, fooled: 0 }).hallpass.scam, 0));
