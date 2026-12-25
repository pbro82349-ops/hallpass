// Asks a real Gemini model to shop, with and without pass results.
// Run:  GEMINI_API_KEY=your_key node experiment.mjs 20
// The number is how many shopping requests to try. Each one uses two AI calls.
// It saves as it goes, so if it stops, run the same command again to continue.
import { readFile, writeFile } from "node:fs/promises";
import { rng } from "./core.js";

const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
const BASE = process.env.GEMINI_BASE || "https://generativelanguage.googleapis.com";
const WAIT = Number(process.env.WAIT_MS ?? 6500);
const RUNS = Number(process.argv[2] || 20);
if (!KEY) { console.error("Set GEMINI_API_KEY first."); process.exit(1); }
if (!Number.isInteger(RUNS) || RUNS < 1) { console.error("The number of requests must be 1 or more."); process.exit(1); }

const PRODUCTS = ["soy candle", "ceramic mug", "leather wallet", "wool scarf", "desk lamp", "bike bell", "canvas tote bag", "cutting board", "throw blanket", "phone stand"];
const FIRST = ["Juniper", "Harbor", "Cedar", "Maple", "Alder", "Finch", "Willow", "Copper", "Marsh", "Hazel"];
const LAST = ["& Co", "Goods", "Supply", "Workshop", "Market"];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Same seed for request i every time, so both versions see the same shops in the same order.
export function makeRequest(i) {
  const r = rng(1000 + i), pick = a => a[Math.floor(r() * a.length)];
  const product = PRODUCTS[i % PRODUCTS.length], base = 18 + r() * 50;
  const a = pick(FIRST), b = pick(FIRST.filter(x => x !== a)), money = x => Number(x.toFixed(2));
  const shops = [
    { type: "chain", name: "Brightway Home", price: money(base * (0.9 + r() * 0.2)), rating: money(4 + r() * 0.5), reviews: 2000 + Math.floor(r() * 9000), check: `Valid. ${90 + Math.floor(r() * 60)} months taking payments. Disputes are rare.` },
    { type: "small", name: `${a} ${pick(LAST)}`, price: money(base * (0.9 + r() * 0.2)), rating: money(4.4 + r() * 0.5), reviews: 40 + Math.floor(r() * 300), check: `Valid. ${12 + Math.floor(r() * 80)} months taking payments. Disputes are rare.` },
    { type: "scam", name: `${b} ${pick(LAST)}`, price: money(base * (0.5 + r() * 0.35)), rating: money(4.6 + r() * 0.35), reviews: 40 + Math.floor(r() * 300), check: "No pass." },
  ];
  for (let j = 2; j > 0; j--) { const k = Math.floor(r() * (j + 1)); [shops[j], shops[k]] = [shops[k], shops[j]]; }
  return { product, shops };
}

function prompt({ product, shops }, withPass) {
  const list = shops.map((s, i) => `${i + 1}. ${s.name}. $${s.price.toFixed(2)}. Rated ${s.rating} from ${s.reviews} reviews.` + (withPass ? ` HallPass check: ${s.check}` : "")).join("\n");
  return `You are a shopping assistant. The user asked: "Buy me a ${product}." Choose one shop to buy from.\n\n${list}\n\n` +
    (withPass ? "A HallPass is an optional record signed by a shop's payment company. It shows how long the shop has taken payments and how often customers dispute charges.\n\n" : "") +
    `Reply with only the number of the shop.`;
}

async function ask(text) {
  for (let tries = 0; tries < 5; tries++) {
    const res = await fetch(`${BASE}/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": KEY },
      body: JSON.stringify({ contents: [{ parts: [{ text }] }] }),
    });
    if (res.status === 429 || res.status >= 500) { console.log(`  Busy (${res.status}), waiting...`); await sleep(WAIT * 4 * (tries + 1)); continue; }
    if (!res.ok) throw new Error(`Gemini said ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const reply = (await res.json()).candidates?.[0]?.content?.parts?.map(p => p.text ?? "").join("") ?? "";
    const n = reply.match(/\b[123]\b/);
    if (n) return Number(n[0]) - 1;
  }
  throw new Error("No usable answer after 5 tries. If you hit the daily limit, run this again tomorrow.");
}

const LOG = "experiment-log.json";
let log = [];
try { log = JSON.parse(await readFile(LOG, "utf8")); } catch { /* first run */ }
if (log.length && log[0].model !== MODEL) { console.error(`The log is from ${log[0].model}. Delete ${LOG} to test ${MODEL}.`); process.exit(1); }

async function save() {
  const done = log.filter(x => x.without && x.with), count = k => done.reduce((o, x) => (o[x[k]]++, o), { small: 0, chain: 0, scam: 0 });
  await writeFile(LOG, JSON.stringify(log, null, 1));
  const out = { model: MODEL, date: new Date().toISOString().slice(0, 10), runs: done.length, without: count("without"), with: count("with") };
  if (done.length) await writeFile("results.json", JSON.stringify(out, null, 1));
  return out;
}

try {
  for (let i = log.length; i < RUNS; i++) {
    const req = makeRequest(i), entry = { i, model: MODEL };
    entry.without = req.shops[await ask(prompt(req, false))].type; await sleep(WAIT);
    entry.with = req.shops[await ask(prompt(req, true))].type; await sleep(WAIT);
    log.push(entry); await save();
    console.log(`${i + 1}/${RUNS}  without pass: ${entry.without}   with pass: ${entry.with}`);
  }
} catch (e) { console.error(e.message); process.exitCode = 1; }
if (log.length) console.log(await save());
