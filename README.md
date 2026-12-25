# HallPass

Proof that a small shop is real, for AI shoppers.

AI assistants are starting to shop for people, and a fake store can look just like a small honest one. HallPass turns a shop's payment history into a signed pass. An AI can check the pass before it buys.

## What's on a pass

The shop's name and website, whether it's new or established, how many months it has taken payments, how often customers dispute a charge, and an end date. Sales numbers are never on it.

## What it stops

| Trick | What happens |
|---|---|
| Change a number on the pass | The signature stops matching |
| Copy the pass to another site | The website on the pass doesn't match |
| Use an old pass | It runs out after 30 days |
| Take over an old shop | A sudden jump in sales or disputes puts the pass on hold |

## Run it

```
npx serve .        # open the site
node --test test.mjs    # run the tests
```

To test a real AI model, get a Gemini API key and run:

```
GEMINI_API_KEY=your_key node experiment.mjs 20
```

This writes `results.json`. The site then shows a section with the results. Never commit your key.

## Files

- `core.js`: scoring, signing, checking and the simulation
- `app.js`, `index.html`, `style.css`: the site
- `experiment.mjs`: the test with a real AI model
- `test.mjs`: tests

## Limits

- All shops and sales are made up, and no payment company is involved.
- The simulation uses assumptions we picked. It isn't real shopping data.
- If few small shops have a pass, an AI that prefers passes sends more sales to big chains. Passes would need to be free and easy to get.
- A scammer who fools the checks before a pass is issued would get a real pass.
- The demo makes its signing key in the browser. A real version would keep it with the payment company.

## Credits

Built with help from Claude, an AI assistant by Anthropic. Fonts: Besley and Public Sans, both under the SIL Open Font License.
