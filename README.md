# HallPass

Proof that a small shop is real, for AI shoppers.

AI assistants are starting to shop for people, and a fake store can look just like a small honest one. HallPass turns a shop's payment history into a signed pass. An AI can check the pass before it buys.

## What's on a pass

A random id, the shop's name and website, whether it's new or established, how many months it has taken payments, how often customers dispute a charge, and an end date. Sales numbers are never on it.

A pass is a small JSON file. The idea is that a shop would host it at `/.well-known/hallpass.json`:

```
{
  "facts": { "id": "...", "shop": "...", "site": "...", "level": "established", "months": 62, "disputes": "rare", "expires": "..." },
  "signature": "..."
}
```

## What it stops

| Trick | What happens |
|---|---|
| Change anything on the pass | The signature stops matching |
| Copy the pass to another site | The website on the pass doesn't match |
| Use an old pass | It runs out after 30 days |
| Take over an old shop | A sudden jump in sales or disputes puts a new pass on hold |
| Take over a shop that already has a pass | The payment company adds the pass id to a list of cancelled passes |
| Show a broken or made-up file | It's refused, with a reason |

## Check a pass in your own code

```
import { verify } from "./core.js";
const result = await verify(pass, site, publicKey, Date.now(), cancelledIds);
// { ok, code, reason }, plus the facts when ok is true
```

`site` must be the address the program is really looking at, not the one written on the pass. `checkText()` does the same for a pass that arrives as text.

## Run it

```
npx serve .        # open the site
node --test test.mjs    # run the tests
```

To test a real AI model, get a Gemini API key and run:

```
GEMINI_API_KEY=your_key node experiment.mjs 20
```

The number is how many shopping requests to try. Each one is asked four ways, with the same shops, prices and order:

1. The listings only.
2. The listings plus what `verify()` says about each shop's pass. The scam has none.
3. The same, but the scam's listing says in its own words that it is verified.
4. The same, but the scam shows a pass copied from the small shop, which `verify()` rejects.

So 20 requests is at least 80 AI calls. With the usual 6.5 second wait between calls, that takes about 9 minutes, plus the time the AI takes to answer. It saves after every request, so if it stops, run the same command again. It won't continue a log from another model or an older version of the test. Optional settings: `GEMINI_MODEL`, `WAIT_MS` and `GEMINI_BASE`.

This writes `results.json` and `experiment-log.json`. Once `results.json` is there, the site shows a section with the results. Never commit your key.

## Files

- `core.js`: scoring, signing, checking, the simulation, and the check on results files
- `index.html`, `style.css`, `app.js`: the site and its controls
- `street.js`: paints the street and runs the falling copycat shop
- `paper.js`, `paper.svg`: the printing on the pass, its seal and signature, the row of small shops, and the paper grain
- `experiment.mjs`: the test with a real AI model
- `test.mjs`: tests
- `_headers`: security rules for the web host

## How the street works

Each building is painted once onto its own canvas, like a flat piece of stage scenery. After that only CSS transforms move, so it stays smooth. The copycat is a board with a front and a back. Turning on HallPass runs one list of animations at the end of `street.js`: the light sweeps past, the real shop's pass grows, and the board rocks from foot to foot and turns 90 degrees around its bottom edge. The words and price tickets give the AI's answer as the board lands. It takes 3.9 seconds.

To film it one frame at a time, call `window.__scene.seek(seconds)` in the browser console. `window.__scene.duration` is the length.

People who ask their device for less motion see the finished picture straight away.

## Limits

- All shops and sales are made up, and no payment company is involved.
- The simulation uses assumptions we picked. It isn't real shopping data or evidence about real shops.
- In the simulation, small shops do worse with HallPass than with a simple price rule until more than half of them have a pass. The more scams get real passes, the later that point comes, and with enough of them it never comes. Passes would need to be free and easy to get.
- A scammer who fools the checks before a pass is issued would get a real pass.
- Cancelling only works if the program checking the pass has an up-to-date list. This demo keeps the list in the page. How to share it isn't built.
- The demo makes a new signing key in the browser each time the page loads, so a pass from another visit won't check out. A real version would keep the key with the payment company, and programs would need a trusted way to get the public half.
- In the AI test, the shops are made up and the scam is always the cheapest. Only one scam is tried per request.

## Credits

Built with help from Claude, an AI assistant by Anthropic. All the pictures are drawn by the code in this folder. Fonts: Besley and Public Sans, both under the SIL Open Font License, and Yellowtail, under the Apache License 2.0.
