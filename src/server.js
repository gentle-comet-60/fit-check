// Fit Check server: static UI + JSON API. No dependencies (Node 20+).
// The Clothsy API key, when present, stays here in the environment; the
// browser only ever talks to this server.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { GARMENTS, getGarment, returnsRisk, compareSizes, fitNotes } from "./fit.js";
import { createClothsyClient, ClothsyError } from "./clothsy.js";

const PUBLIC_DIR = fileURLToPath(new URL("../public/", import.meta.url));
const MIME = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml" };
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // Clothsy upload limit

export function mockPreviewSvg(garment, size) {
  // Labelled fixture: garment colour blocked onto a plain silhouette.
  // This is deliberately not photorealistic and says so on the image.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
<rect width="600" height="750" fill="#f7f4ef"/>
<ellipse cx="300" cy="685" rx="230" ry="26" fill="#e7e0d5"/>
<circle cx="300" cy="112" r="52" fill="#deb896"/>
<rect x="282" y="150" width="36" height="48" fill="#deb896"/>
<path d="M215 200 L385 200 L365 430 L235 430 Z" fill="${garment.color}"/>
<path d="M215 210 L160 470 L205 485 L238 300 Z" fill="${garment.color}"/>
<path d="M385 210 L440 470 L395 485 L362 300 Z" fill="${garment.color}"/>
<path d="M235 430 L298 430 L292 680 L240 680 Z" fill="#5a626e"/>
<path d="M302 430 L365 430 L360 680 L308 680 Z" fill="#5a626e"/>
<rect x="60" y="24" width="480" height="44" rx="10" fill="#212529"/>
<text x="300" y="53" text-anchor="middle" font-family="sans-serif" font-size="21" fill="#ffffff">MOCK PREVIEW - not a Clothsy result</text>
<text x="300" y="725" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#495057">${garment.title} - size ${size}</text>
</svg>`;
}

function parseDataUrl(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || "");
  if (!m) throw new ClothsyError("Photo must be a JPEG or PNG image.", { status: 400, code: "UNSUPPORTED_IMAGE" });
  const buffer = Buffer.from(m[2], "base64");
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new ClothsyError("Photo is larger than 4 MB. Resize it and try again.", { status: 413, code: "IMAGE_TOO_LARGE" });
  }
  return { buffer, contentType: m[1], filename: m[1] === "image/png" ? "person.png" : "person.jpg" };
}

export function createApp({ clothsy = createClothsyClient() } = {}) {
  const jobs = new Map();

  async function handleTryOn(body) {
    const garment = getGarment(body.garmentId);
    const size = body.size;
    if (!garment.chart[size]) throw new ClothsyError(`unknown size: ${size}`, { status: 400, code: "BAD_SIZE" });
    if (body.consent !== true) {
      throw new ClothsyError("Consent is required: only use a photo of an adult who agreed to the try-on.", {
        status: 403, code: "CONSENT_REQUIRED",
      });
    }
    const assessment = {
      risk: returnsRisk(garment, size, body.profile),
      comparison: compareSizes(garment, body.profile),
      notes: fitNotes(garment, size, body.profile),
    };

    if (clothsy.mode === "live" && body.personImageDataUrl) {
      const person = parseDataUrl(body.personImageDataUrl);
      const garmentPng = await readFile(join(PUBLIC_DIR, "assets", `${garment.id}.png`));
      const created = await clothsy.createTryOn({
        person,
        garment: { buffer: garmentPng, contentType: "image/png", filename: `${garment.id}.png` },
        title: garment.title,
        consent: true,
      });
      jobs.set(created.id, { garmentId: garment.id, size });
      return { ...created, assessment };
    }

    // Mock path: no key configured, or the built-in illustrated model is in
    // use (Clothsy needs a real consented photo, so we never send it one).
    const reason = clothsy.mode !== "live"
      ? "Mock mode: no CLOTHSY_API_KEY is configured on the server, so no Clothsy call was made."
      : "Mock preview: the built-in illustrated model is not a real photo. Upload your own consented photo for a live Clothsy try-on.";
    const created = await clothsy.createTryOn({ title: garment.title, consent: true });
    return {
      ...created,
      status: "success",
      message: reason,
      resultUrl: `/api/mock-preview.svg?garment=${garment.id}&size=${size}`,
      assessment,
    };
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const sendJson = (status, obj) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    try {
      if (url.pathname === "/api/health") return sendJson(200, { ok: true, mode: clothsy.mode });
      if (url.pathname === "/api/catalog") {
        return sendJson(200, { mode: clothsy.mode, garments: GARMENTS });
      }
      if (url.pathname === "/api/mock-preview.svg") {
        const garment = getGarment(url.searchParams.get("garment"));
        const size = url.searchParams.get("size") || "M";
        res.writeHead(200, { "Content-Type": "image/svg+xml" });
        return res.end(mockPreviewSvg(garment, size));
      }
      if (url.pathname === "/api/assess" && req.method === "POST") {
        const body = await readJson(req);
        const garment = getGarment(body.garmentId);
        return sendJson(200, {
          risk: returnsRisk(garment, body.size, body.profile),
          comparison: compareSizes(garment, body.profile),
          notes: fitNotes(garment, body.size, body.profile),
        });
      }
      if (url.pathname === "/api/tryon" && req.method === "POST") {
        return sendJson(200, await handleTryOn(await readJson(req)));
      }
      const poll = /^\/api\/tryon\/([\w-]+)$/.exec(url.pathname);
      if (poll && req.method === "GET") return sendJson(200, await clothsy.getTryOn(poll[1]));

      // Static files
      const path = normalize(url.pathname === "/" ? "/index.html" : url.pathname);
      if (path.includes("..")) return sendJson(400, { error: "bad path" });
      const file = await readFile(join(PUBLIC_DIR, path));
      res.writeHead(200, { "Content-Type": MIME[extname(path)] || "application/octet-stream" });
      return res.end(file);
    } catch (err) {
      const status = err instanceof ClothsyError ? err.status : err.code === "ENOENT" ? 404 : 400;
      return sendJson(status, { error: err.message, code: err.code || "ERROR" });
    }
  });
  return server;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; if (data.length > 8 * 1024 * 1024) reject(new Error("request too large")); });
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch { reject(new Error("invalid JSON")); } });
    req.on("error", reject);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT || 3000);
  const clothsy = createClothsyClient();
  createApp({ clothsy }).listen(port, () => {
    console.log(`Fit Check listening on http://localhost:${port} (Clothsy mode: ${clothsy.mode})`);
    if (clothsy.mode === "mock") console.log("Set CLOTHSY_API_KEY in the environment for live try-ons.");
  });
}
