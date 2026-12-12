// Clothsy AI try-on client (server-side only: the API key must never reach
// browser code or a public repo).
//
// Live mode, when CLOTHSY_API_KEY is set in the environment:
//   POST {base}/images   multipart upload -> { id, expiresAt }
//   POST {base}/tryons   { personImageId, garmentImageId, title, consent }
//                        + Authorization: Bearer <key> + Idempotency-Key
//   GET  {base}/tryons/{id} -> { status: pending|success|failed, resultUrl }
// Docs: https://clothsyai.fabricvton.com/docs/api/
//
// Mock mode, when no key is configured (the default for this repo):
// returns a locally generated fixture preview, clearly labelled as a mock.
// No network call is made and no credit is spent. Mock results are never
// presented as real Clothsy output, in the UI or in the API response.

import { randomUUID } from "node:crypto";

export const DEFAULT_BASE_URL = "https://api.clothsyai.fabricvton.com/api/v1";

export class ClothsyError extends Error {
  constructor(message, { status = 502, code = "CLOTHSY_ERROR" } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function createClothsyClient({
  apiKey = process.env.CLOTHSY_API_KEY || "",
  baseUrl = process.env.CLOTHSY_API_BASE_URL || DEFAULT_BASE_URL,
  fetchImpl = globalThis.fetch,
} = {}) {
  const live = Boolean(apiKey);

  async function request(path, options = {}) {
    const res = await fetchImpl(`${baseUrl}${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${apiKey}`, ...(options.headers || {}) },
    });
    let body = null;
    try { body = await res.json(); } catch { /* non-JSON error body */ }
    if (!res.ok) {
      throw new ClothsyError(body?.message || `Clothsy request failed (${res.status})`, {
        status: res.status,
        code: body?.code || "CLOTHSY_ERROR",
      });
    }
    return body;
  }

  async function uploadImage(buffer, contentType, filename) {
    const form = new FormData();
    form.append("file", new Blob([buffer], { type: contentType }), filename);
    const body = await request("/images", { method: "POST", body: form });
    if (!body?.id) throw new ClothsyError("Clothsy upload returned no image id");
    return body.id;
  }

  return {
    mode: live ? "live" : "mock",

    // person/garment: { buffer, contentType, filename }
    async createTryOn({ person, garment, title, consent, idempotencyKey = randomUUID() }) {
      if (consent !== true) {
        throw new ClothsyError("Consent is required: only use a photo of an adult who agreed to the try-on.", {
          status: 403, code: "CONSENT_REQUIRED",
        });
      }
      if (!live) {
        return {
          id: `mock-${idempotencyKey}`,
          status: "success",
          mode: "mock",
          resultUrl: null, // server renders a labelled fixture preview instead
          message: "Mock mode: no CLOTHSY_API_KEY configured, so no Clothsy call was made.",
        };
      }
      const [personImageId, garmentImageId] = await Promise.all([
        uploadImage(person.buffer, person.contentType, person.filename),
        uploadImage(garment.buffer, garment.contentType, garment.filename),
      ]);
      const body = await request("/tryons", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({
          personImageId,
          garmentImageId,
          title: String(title || "").slice(0, 120),
          consent: true,
        }),
      });
      return { id: body.id, status: body.status || "pending", mode: "live", resultUrl: null };
    },

    async getTryOn(id) {
      if (!live || String(id).startsWith("mock-")) {
        return { id, status: "success", mode: "mock", resultUrl: null };
      }
      const body = await request(`/tryons/${encodeURIComponent(id)}`);
      return { id: body.id, status: body.status, mode: "live", resultUrl: body.resultUrl ?? null, message: body.message };
    },
  };
}
