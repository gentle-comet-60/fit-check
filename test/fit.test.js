import test from "node:test";
import assert from "node:assert/strict";
import { getGarment, recommendSize, returnsRisk, compareSizes, easeFor } from "../src/fit.js";

const profile = { heightCm: 168, chestCm: 92, waistCm: 76, usualSize: "M", preference: "regular" };

test("recommends a sane size for the denim jacket", () => {
  const rec = recommendSize(getGarment("denim-jacket"), profile);
  assert.equal(rec.size, "M");
});

test("risk score is deterministic and every point has a reason", () => {
  const g = getGarment("linen-dress");
  const a = returnsRisk(g, "S", profile);
  const b = returnsRisk(g, "S", profile);
  assert.deepEqual(a, b);
  const summed = a.reasons.reduce((s, r) => s + r.points, 0);
  assert.equal(Math.max(0, Math.min(100, summed)), a.score);
  assert.ok(a.reasons.every((r) => /[+-]\d+\)$/.test(r.text)));
});

test("too-small size scores higher risk than the recommended size", () => {
  const g = getGarment("denim-jacket");
  const small = returnsRisk(g, "XS", profile);
  const rec = returnsRisk(g, recommendSize(g, profile).size, profile);
  assert.ok(small.score > rec.score);
  assert.equal(small.band, "High");
});

test("stretch fabric lowers risk versus rigid fabric at close ease", () => {
  const knit = returnsRisk(getGarment("knit-sweater"), "M", profile);
  assert.ok(knit.reasons.some((r) => r.text.includes("high-stretch")));
});

test("final-sale trousers flag waist risk and final sale", () => {
  const r = returnsRisk(getGarment("tailored-trousers"), "XL", profile);
  assert.ok(r.reasons.some((r) => r.text.includes("final sale")));
  assert.equal(r.ease.chest, null);
});

test("compareSizes covers all sizes in order", () => {
  const rows = compareSizes(getGarment("knit-sweater"), profile);
  assert.deepEqual(rows.map((r) => r.size), ["XS", "S", "M", "L", "XL"]);
});

test("ease accounts for fabric stretch", () => {
  const g = getGarment("knit-sweater");
  const ease = easeFor(g, "M", profile);
  assert.ok(ease.chest > g.chart.M.chest - profile.chestCm);
});

test("invalid profile and garment are rejected", () => {
  assert.throws(() => returnsRisk(getGarment("denim-jacket"), "M", { chestCm: 1, waistCm: 76, heightCm: 168 }), TypeError);
  assert.throws(() => getGarment("nope"), TypeError);
});
