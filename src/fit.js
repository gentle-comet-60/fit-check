// Fit Check scoring core: deterministic, explainable size recommendation and
// returns-risk score. Pure logic, no network, no dependencies. Every point
// added to the risk score carries a human-readable reason, so a shopper (or
// a retailer) can audit why a size was flagged and override it with evidence.
// Scoring style adapted from the Context Triage explainable scorer.

export const SIZES = ["XS", "S", "M", "L", "XL"];

export const GARMENTS = [
  {
    id: "denim-jacket",
    title: "Cropped denim jacket",
    category: "outerwear",
    color: "#3b5bdb",
    accent: "#2b3a67",
    stretch: 0.02, // fraction of ease the fabric gives
    fit: "regular",
    structured: true,
    finalSale: false,
    // Finished garment measurements in cm, per size.
    chart: { XS: { chest: 92, waist: 78, length: 52 }, S: { chest: 97, waist: 83, length: 54 },
             M: { chest: 102, waist: 88, length: 56 }, L: { chest: 108, waist: 94, length: 58 },
             XL: { chest: 114, waist: 100, length: 60 } },
    notes: "Rigid denim with almost no stretch. Cropped length sits at the waist.",
  },
  {
    id: "linen-dress",
    title: "Linen summer dress",
    category: "dress",
    color: "#e8590c",
    accent: "#a63d06",
    stretch: 0.01,
    fit: "relaxed",
    structured: false,
    finalSale: false,
    chart: { XS: { chest: 88, waist: 70, length: 104 }, S: { chest: 93, waist: 75, length: 106 },
             M: { chest: 98, waist: 80, length: 108 }, L: { chest: 104, waist: 86, length: 110 },
             XL: { chest: 110, waist: 92, length: 112 } },
    notes: "Woven linen, no elastane. Defined waist; length matters if you are petite or tall.",
  },
  {
    id: "knit-sweater",
    title: "Ribbed knit sweater",
    category: "knitwear",
    color: "#2f9e44",
    accent: "#1e6b2e",
    stretch: 0.18,
    fit: "slim",
    structured: false,
    finalSale: false,
    chart: { XS: { chest: 84, waist: 76, length: 58 }, S: { chest: 89, waist: 81, length: 60 },
             M: { chest: 94, waist: 86, length: 62 }, L: { chest: 100, waist: 92, length: 64 },
             XL: { chest: 106, waist: 98, length: 66 } },
    notes: "High-stretch rib knit, worn close to the body. Forgiving across one size either way.",
  },
  {
    id: "tailored-trousers",
    title: "Tailored wide-leg trousers",
    category: "trousers",
    color: "#7048e8",
    accent: "#4a2d99",
    stretch: 0.03,
    fit: "regular",
    structured: true,
    finalSale: true,
    chart: { XS: { chest: 0, waist: 70, length: 98 }, S: { chest: 0, waist: 75, length: 100 },
             M: { chest: 0, waist: 80, length: 102 }, L: { chest: 0, waist: 86, length: 104 },
             XL: { chest: 0, waist: 92, length: 106 } },
    notes: "Structured waistband, wide leg, final sale. Waist fit is the whole decision.",
  },
];

export function getGarment(id) {
  const g = GARMENTS.find((x) => x.id === id);
  if (!g) throw new TypeError(`unknown garment: ${id}`);
  return g;
}

const PREFERENCE_EASE = { close: 2, regular: 6, relaxed: 11 }; // target ease in cm

function validateProfile(p) {
  if (!p || typeof p !== "object") throw new TypeError("profile is required");
  for (const k of ["chestCm", "waistCm", "heightCm"]) {
    if (!Number.isFinite(p[k]) || p[k] < 40 || p[k] > 250) {
      throw new TypeError(`profile.${k} must be a number between 40 and 250`);
    }
  }
  if (p.usualSize && !SIZES.includes(p.usualSize)) throw new TypeError("profile.usualSize is invalid");
  if (p.preference && !(p.preference in PREFERENCE_EASE)) throw new TypeError("profile.preference is invalid");
}

// Ease = garment measurement (plus fabric give) minus body measurement.
export function easeFor(garment, size, profile) {
  const row = garment.chart[size];
  if (!row) throw new TypeError(`unknown size: ${size}`);
  // Fabric give is capped: even a stretch knit does not grow without limit.
  const give = (cm) => cm + Math.min(cm * garment.stretch, 6);
  return {
    chest: row.chest ? Math.round((give(row.chest) - profile.chestCm) * 10) / 10 : null,
    waist: Math.round((give(row.waist) - profile.waistCm) * 10) / 10,
    length: row.length,
  };
}

export function recommendSize(garment, profile) {
  validateProfile(profile);
  // Outerwear is worn over layers, so it needs more ease than a base layer.
  const target = PREFERENCE_EASE[profile.preference ?? "regular"] + (garment.category === "outerwear" ? 5 : 0);
  let best = null;
  for (const size of SIZES) {
    const ease = easeFor(garment, size, profile);
    const weights = garment.category === "trousers" ? { waist: 1 }
      : garment.category === "dress" ? { chest: 1, waist: 1 }
      : { chest: 1, waist: 0.4 };
    // Penalise negative ease (too tight) three times harder than extra ease.
    const cost = Object.entries(weights).reduce((sum, [key, w]) => {
      const d = ease[key] - target;
      return sum + w * (d < 0 ? Math.abs(d) * 3 : d);
    }, 0);
    if (!best || cost < best.cost) best = { size, ease, cost: Math.round(cost * 10) / 10 };
  }
  return best;
}

// Returns-risk score, 0-100. Higher = more likely to come back.
// Deterministic: same inputs, same score, same reasons, same order.
export function returnsRisk(garment, size, profile) {
  validateProfile(profile);
  const ease = easeFor(garment, size, profile);
  const recommended = recommendSize(garment, profile).size;
  const reasons = [];
  let score = 10;
  reasons.push({ points: 10, text: "baseline return rate for online apparel (+10)" });
  const add = (points, text) => { score += points; reasons.push({ points, text: `${text} (${points > 0 ? "+" : ""}${points})` }); };

  const tightest = Math.min(...[ease.chest, ease.waist].filter((v) => v !== null));
  if (tightest < 0) add(35, `negative ease (${tightest} cm): garment is smaller than the body at the tightest point`);
  else if (tightest < 3) add(20, `very close fit (${tightest} cm ease): little room to move or layer`);
  else if (tightest > 16) add(15, `very loose fit (${tightest} cm ease): likely to look oversized versus the product photo`);
  else add(-5, `comfortable ease (${tightest} cm) at the tightest point`);

  const sizeGap = Math.abs(SIZES.indexOf(size) - SIZES.indexOf(recommended));
  if (sizeGap === 1) add(12, `one size away from the recommended ${recommended}`);
  else if (sizeGap >= 2) add(25, `${sizeGap} sizes away from the recommended ${recommended}`);

  if (profile.usualSize && profile.usualSize !== size) {
    add(8, `differs from your usual size ${profile.usualSize}: brand sizing may surprise`);
  }
  if (garment.stretch < 0.03 && tightest < 6) {
    add(12, "low-stretch fabric: the fit you see is the fit you get, no give during wear");
  }
  if (garment.stretch >= 0.1) add(-8, "high-stretch fabric forgives small measurement errors");
  if (garment.structured) add(8, "structured garment (shoulders/waistband): fit errors are hard to alter away");
  if (garment.category === "dress" && (profile.heightCm < 158 || profile.heightCm > 178)) {
    add(10, `dress length ${ease.length} cm at height ${profile.heightCm} cm: hem position is a common return reason`);
  }
  if (garment.category === "trousers" && Math.abs(ease.waist) > 4) {
    add(12, `waist ease ${ease.waist} cm on trousers: waistbands rarely forgive`);
  }
  if (garment.finalSale) add(6, "final sale: a wrong size cannot be exchanged, so the cost of a miss is higher");

  score = Math.max(0, Math.min(100, score));
  const band = score >= 55 ? "High" : score >= 30 ? "Moderate" : "Low";
  const advice =
    band === "High"
      ? `Try size ${recommended} instead, or check the measurements before ordering.`
      : band === "Moderate"
        ? `Size ${size} can work; compare the ease figures with a garment you already like.`
        : `Size ${size} looks like a confident order.`;
  return { score, band, size, recommendedSize: recommended, ease, reasons, advice };
}

export function compareSizes(garment, profile) {
  return SIZES.map((size) => {
    const r = returnsRisk(garment, size, profile);
    return { size, score: r.score, band: r.band, ease: r.ease };
  });
}

export function fitNotes(garment, size, profile) {
  const ease = easeFor(garment, size, profile);
  const notes = [garment.notes];
  if (ease.chest !== null) notes.push(`Chest ease in ${size}: ${ease.chest} cm.`);
  notes.push(`Waist ease in ${size}: ${ease.waist} cm. Garment length: ${ease.length} cm.`);
  notes.push(
    garment.stretch >= 0.1
      ? "Fabric gives noticeably, so the try-on image will look closer than the flat measurements suggest."
      : "Fabric has little give, so judge the try-on image by shoulder, waist and hem placement.",
  );
  return notes;
}
