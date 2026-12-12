# Fit Check

Virtual try-on with an explainable size and returns-risk check, built on the
Clothsy AI try-on API for HackTheFashion Global'26 (Try-On Commerce track).

A shopper picks a garment, adds a consented photo (or uses the built-in
illustrated model), and enters height, chest, waist, usual size and fit
preference. Fit Check returns the try-on image plus a returns-risk score for
the chosen size. Every point in the score carries a reason — negative ease,
distance from the recommended size, fabric stretch, structured waistbands —
so the shopper can audit the recommendation instead of trusting a black box.
All five sizes are compared side by side.

## Mock mode and live mode

The app runs in two modes, and says which one it is in, in the UI banner and
in every API response:

- **Mock mode (default, no key):** no Clothsy call is made. The preview is a
  locally generated fixture, labelled "MOCK PREVIEW — not a Clothsy result"
  on the image itself. The fit assessment is still computed for real from
  the measurements and size charts.
- **Live mode (`CLOTHSY_API_KEY` set on the server):** uploading a consented
  photo runs a real Clothsy try-on. The server uploads the photo and garment
  image (`POST /images`), creates the try-on (`POST /tryons` with
  `consent: true` and an `Idempotency-Key`), and the browser polls
  `GET /api/tryon/:id` until Clothsy returns the result image. The API key
  stays in the server environment; it is never sent to the browser or
  committed to this repo. The built-in illustrated model always uses the
  mock preview, because Clothsy needs a real photo of a consenting adult.

Consent is enforced on both sides: the form requires the confirmation
checkbox, and the server rejects try-ons without `consent: true` (the
Clothsy API does the same). All garment and model artwork in this repo is
generated illustration; no real person is shown.

## Run

Requires Node.js 20 or later. No dependencies to install.

```sh
npm start            # http://localhost:3000, mock mode
npm test             # 17 unit/integration tests, Node test runner

# Live try-ons:
CLOTHSY_API_KEY=<your key> npm start
```

Get a key from the hackathon's API access form (100 free try-ons per team).
API reference: https://clothsyai.fabricvton.com/docs/api/

## How it works

- `src/fit.js` — the scoring core. Pure, deterministic, dependency-free.
  Ease is garment measurement plus capped fabric give, minus body
  measurement. Size recommendation minimises weighted ease error (chest-led
  for tops, waist-led for trousers, both for dresses; outerwear gets extra
  layering ease; too-tight is penalised three times harder than too-loose).
  The returns-risk score (0–100, Low/Moderate/High) lists a reason for
  every point. Scoring style adapted from Context Triage, an earlier
  explainable-scoring project by the same author.
- `src/clothsy.js` — server-side Clothsy client (upload, create, poll) with
  mock mode when no key is configured. The fetch implementation is
  injectable, so live request shaping is unit-tested without a key.
- `src/server.js` — dependency-free HTTP server: static UI, `/api/catalog`,
  `/api/assess`, `/api/tryon`, `/api/tryon/:id`, labelled mock preview SVG.
  Photos are validated as JPEG/PNG up to the API's 4 MB limit.
- `public/` — the shopper UI. `scripts/make_assets.py` generates the
  garment/model illustrations; `scripts/make_media.py` renders the
  screenshots and demo slides from the app's own assets and computed values.

## Tests

`npm test` covers size recommendation, score determinism and reason
accounting, stretch/final-sale signals, consent enforcement, mock-mode
labelling (including zero network calls), live Clothsy request shaping with
a fake fetch, and the HTTP API end to end.
