import test from "node:test";
import assert from "node:assert/strict";
import { createApp, mockPreviewSvg } from "../src/server.js";
import { createClothsyClient } from "../src/clothsy.js";
import { getGarment } from "../src/fit.js";

async function withServer(fn) {
  const server = createApp({ clothsy: createClothsyClient({ apiKey: "" }) });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { server.close(); }
}

const profile = { heightCm: 168, chestCm: 92, waistCm: 76, usualSize: "M", preference: "regular" };

test("catalog reports mock mode and lists garments", async () => {
  await withServer(async (base) => {
    const body = await (await fetch(`${base}/api/catalog`)).json();
    assert.equal(body.mode, "mock");
    assert.equal(body.garments.length, 4);
  });
});

test("try-on without consent is rejected", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/tryon`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ garmentId: "denim-jacket", size: "M", profile, consent: false }),
    });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, "CONSENT_REQUIRED");
  });
});

test("mock try-on returns labelled preview plus a real assessment", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/tryon`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ garmentId: "denim-jacket", size: "XS", profile, consent: true }),
    });
    const body = await res.json();
    assert.equal(body.mode, "mock");
    assert.match(body.message, /Mock mode/);
    assert.match(body.resultUrl, /mock-preview\.svg/);
    assert.equal(body.assessment.risk.band, "High");
    assert.equal(body.assessment.comparison.length, 5);
  });
});

test("mock preview image is labelled as a mock on the image itself", () => {
  const svg = mockPreviewSvg(getGarment("linen-dress"), "M");
  assert.match(svg, /MOCK PREVIEW - not a Clothsy result/);
});

test("assess endpoint and homepage respond", async () => {
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/assess`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ garmentId: "knit-sweater", size: "M", profile }),
    });
    assert.equal(res.status, 200);
    const home = await fetch(`${base}/`);
    assert.match(await home.text(), /Fit Check/);
  });
});
