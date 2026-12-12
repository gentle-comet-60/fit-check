import test from "node:test";
import assert from "node:assert/strict";
import { createClothsyClient, ClothsyError } from "../src/clothsy.js";

const img = { buffer: Buffer.from("fake-png"), contentType: "image/png", filename: "x.png" };

test("mock mode makes no network call and labels itself", async () => {
  let calls = 0;
  const client = createClothsyClient({ apiKey: "", fetchImpl: async () => { calls++; throw new Error("no"); } });
  assert.equal(client.mode, "mock");
  const r = await client.createTryOn({ person: img, garment: img, title: "Jacket", consent: true });
  assert.equal(r.mode, "mock");
  assert.match(r.message, /Mock mode/);
  assert.equal(calls, 0);
});

test("consent is required in both modes", async () => {
  const client = createClothsyClient({ apiKey: "" });
  await assert.rejects(
    () => client.createTryOn({ person: img, garment: img, title: "Jacket", consent: false }),
    (e) => e instanceof ClothsyError && e.code === "CONSENT_REQUIRED",
  );
});

test("live mode uploads both images, then creates a try-on with consent and idempotency", async () => {
  const seen = [];
  const fetchImpl = async (url, options) => {
    seen.push({ url, options });
    if (url.endsWith("/images")) {
      return { ok: true, status: 201, json: async () => ({ id: `img_${seen.length}`, expiresAt: "2026-12-13T00:00:00Z" }) };
    }
    return { ok: true, status: 202, json: async () => ({ id: "tryon-1", status: "pending", pollUrl: "/api/v1/tryons/tryon-1" }) };
  };
  const client = createClothsyClient({ apiKey: "test-key-not-real", fetchImpl });
  const r = await client.createTryOn({ person: img, garment: img, title: "Cropped denim jacket", consent: true, idempotencyKey: "test-key-1234" });
  assert.equal(r.id, "tryon-1");
  assert.equal(seen.length, 3);
  const create = seen[2];
  assert.match(create.url, /\/tryons$/);
  assert.equal(create.options.headers.Authorization, "Bearer test-key-not-real");
  assert.equal(create.options.headers["Idempotency-Key"], "test-key-1234");
  const body = JSON.parse(create.options.body);
  assert.equal(body.consent, true);
  assert.ok(body.personImageId.startsWith("img_"));
  assert.ok(body.garmentImageId.startsWith("img_"));
  assert.equal(body.title, "Cropped denim jacket");
});

test("live poll returns resultUrl; API errors surface code and status", async () => {
  const ok = createClothsyClient({
    apiKey: "k",
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ id: "t1", status: "success", resultUrl: "https://example.invalid/r.jpg" }) }),
  });
  assert.equal((await ok.getTryOn("t1")).status, "success");

  const bad = createClothsyClient({
    apiKey: "k",
    fetchImpl: async () => ({ ok: false, status: 402, json: async () => ({ code: "INSUFFICIENT_CREDITS", message: "No credits left" }) }),
  });
  await assert.rejects(() => bad.getTryOn("t1"), (e) => e.code === "INSUFFICIENT_CREDITS" && e.status === 402);
});
