// AsaaseCheck — assessment engine (Chapter 3, Sections 3.6–3.8)
import { WEIGHTS, POINTS, OVERALL, RULES, CRITERIA, FLOOD_CLASSES, LANDCOVER_LABELS } from "./config.js";
import { distance, inFeature, nearestFeature, gridValue, formatDistance } from "./geo.js";

export function isOnLand(p, data) {
  return data.land.features.some(f => inFeature(p, f));
}

export function nearestPlace(p, places) {
  let best = null, bd = Infinity;
  for (const [name, c] of Object.entries(places)) {
    const d = distance(p, c);
    if (d < bd) { bd = d; best = name; }
  }
  if (bd < 500) return best;
  if (bd < 2500) return `Near ${best}`;
  return "Greater Accra";
}

/* ---------- 1. Flood susceptibility (ML model output) ---------- */
function floodFactor(p, data) {
  let cls = 1, prob = null, area = null;
  for (const f of data.floodZones.features) {
    if (f.properties.class > cls && inFeature(p, f)) { cls = f.properties.class; prob = f.properties.prob; area = f.properties.area; }
  }
  const observed = data.floodExtent.features.find(f => inFeature(p, f));
  const level = cls >= 3 ? "high" : cls === 2 ? "medium" : "low";
  const label = FLOOD_CLASSES[cls];
  return {
    key: "flood", name: CRITERIA.flood, level,
    value: `${label} susceptibility${prob != null ? ` (probability ${prob.toFixed(2)})` : ""}`,
    why: level === "high"
      ? "The flood model predicts a high chance of flooding here, based on elevation, slope, drainage, land cover and rainfall."
      : level === "medium"
        ? "The flood model predicts a moderate chance of flooding. Good site drainage is needed."
        : "The flood model predicts a low chance of flooding at this location.",
    evidence: [
      `Model class: ${label}${area ? ` (zone near ${area})` : ""}`,
      observed ? `Inside the area mapped as flooded on ${observed.properties.event}` : "Outside the areas mapped as flooded in June 2026",
      data.floodZones.model && data.floodZones.model.auc ? `Model accuracy on unseen data: AUC ${data.floodZones.model.auc}` : "Model accuracy (AUC): reported after the model is trained"
    ],
    source: data.floodZones.source, floodClass: cls, observed: !!observed
  };
}

/* ---------- 2. Waterway proximity ---------- */
function waterFactor(p, data) {
  const n = nearestFeature(p, data.waterways);
  const d = n.d, name = n.feature.properties.name;
  const level = d < RULES.waterwayHigh ? "high" : d < RULES.waterwayMedium ? "medium" : "low";
  return {
    key: "water", name: CRITERIA.water, level,
    value: d === 0 ? `Inside ${name}` : `${formatDistance(d)} from ${name}`,
    why: level === "high"
      ? "The location is on or right beside a watercourse. Buildings on waterways block drainage, face flash floods and can be ordered removed, as after the June 2026 floods."
      : level === "medium"
        ? "The location is near a watercourse. Check the buffer zone the planning authority requires and whether the drain is blocked upstream."
        : "No river, drain or lagoon recorded close to the location.",
    evidence: [`Measured distance: ${formatDistance(d)} (line drawn on the map)`],
    source: data.waterways.source, nearest: { d, at: n.at, name }
  };
}

/* ---------- 3. Past land use (land-use history, Section 3.7) ---------- */
function waterHistoryAt(p, data) {
  const hits = data.waterHistory.features.filter(f => inFeature(p, f));
  if (!hits.length) return null;
  // use the record with the highest past water share
  const f = hits.sort((a, b) => Math.max(...Object.values(b.properties.decades)) - Math.max(...Object.values(a.properties.decades)))[0];
  const dec = f.properties.decades, keys = Object.keys(dec).sort();
  const latest = dec[keys[keys.length - 1]];
  const maxPast = Math.max(...keys.slice(0, -1).map(k => dec[k]));
  const former = maxPast >= RULES.formerWaterShare && latest < RULES.formerWaterShare;
  const current = latest >= RULES.formerWaterShare;
  return { name: f.properties.name, decades: dec, former, current };
}

function landcoverAt(p, data) {
  const f = data.landcover.features.find(x => inFeature(p, x));
  return f ? f.properties.epochs : null;
}

function landuseFactor(p, data) {
  const n = nearestFeature(p, data.landHistory);
  const site = n.feature.properties, d = n.d;
  const wh = waterHistoryAt(p, data);
  const lc = landcoverAt(p, data);
  let level, kind = null, verdict;

  if (d === 0) { level = "high"; kind = site.kind; }
  else if (wh && wh.former) { level = "high"; kind = "former-water"; }
  else if (d < RULES.landuseNear) { level = "medium"; kind = site.kind; }
  else level = "low";

  const kindText = { dump: "a former dumping site", reclaimed: "reclaimed (filled-in) land", wetland: "a protected wetland", "former-water": "land that was once water or wetland" };
  if (level === "high") verdict = {
    cls: "high",
    title: kind === "dump" ? "This land was a dumping site" : kind === "reclaimed" ? "This is reclaimed (filled-in) land" : kind === "wetland" ? "This is a protected wetland" : "This land was once water or wetland",
    text: kind === "former-water" ? `Satellite records show water here in the past (${wh.name}); it is no longer water today.` : `On ${site.name}.`
  };
  else if (level === "medium") verdict = {
    cls: "medium",
    title: kind === "dump" ? "Close to a former dumping site" : kind === "reclaimed" ? "Close to reclaimed land" : "Close to a protected wetland",
    text: `${formatDistance(d)} from ${site.name}. Old site boundaries are often wider than records show.`
  };
  else verdict = {
    cls: "low", title: "No record of a dumpsite here",
    text: "The available records and the satellite archive show no former dumpsite, reclaimed land or wetland at or near this spot. This is not proof that the land was never used for dumping."
  };

  const evidence = [];
  if (d === 0 || d < RULES.landuseNear) evidence.push(`Recorded site: ${site.name} (${site.confidence})`);
  if (wh) evidence.push(wh.current ? `Water today: ${wh.name}` : `Water history: ${wh.name}`);
  if (lc) evidence.push("Land-cover timeline: " + Object.keys(lc).sort().map(y => `${y} ${LANDCOVER_LABELS[lc[y]]}`).join(" → "));

  return {
    key: "landuse", name: CRITERIA.landuse, level,
    value: d === 0 ? `On ${site.name}` : (wh && wh.former) ? `Former water or wetland (${wh.name})` : d < RULES.landuseNear ? `${formatDistance(d)} from ${site.name}` : "No recorded dumpsite, reclaimed land or wetland nearby",
    why: level === "high"
      ? (kind === "wetland" ? "The location is inside a protected wetland: building is restricted and the land naturally holds water."
        : `The location is on ${kindText[kind]}. Filled or contaminated ground can settle unevenly and may hold gas, leachate or toxins, so a geotechnical and environmental investigation is essential.`)
      : level === "medium" ? `The location is close to ${kindText[kind]}. Check how far the old use extended.`
      : "Nothing in the available records suggests a problem with how this land was used in the past.",
    evidence, source: data.landHistory.source,
    verdict, site: (d < RULES.landuseNear) ? site : null, siteDistance: d, waterHistory: wh, landcover: lc
  };
}

/* ---------- 4. Low-lying terrain ---------- */
function terrainFactor(p, data, waterDist) {
  const e = gridValue(data.elevation, p);
  const elev = e == null ? null : Math.round(e);
  const valley = waterDist < RULES.valleyDistance;
  let level = "low";
  if (elev != null && (elev < RULES.terrainHigh || (valley && elev < RULES.terrainValleyHigh))) level = "high";
  else if (elev != null && elev < RULES.terrainMedium) level = "medium";
  return {
    key: "terrain", name: CRITERIA.terrain, level,
    value: elev == null ? "Elevation not available" : `About ${elev} m above sea level${valley ? ", valley floor" : ""}`,
    why: level === "high" ? "The location sits low compared with its surroundings, so rainwater collects and drains slowly."
      : level === "medium" ? "Moderate elevation. Water may pool in heavy rain without good site drainage."
      : "Higher ground. Rainwater is more likely to run off than collect here.",
    evidence: [`Elevation: ${elev ?? "n/a"} m`], source: data.elevation.source, elevation: elev
  };
}

/* ---------- 5. Coastal exposure ---------- */
function coastFactor(p, data) {
  const n = nearestFeature(p, data.coastline);
  const d = n.d;
  const level = d < RULES.coastHigh ? "high" : d < RULES.coastMedium ? "medium" : "low";
  return {
    key: "coast", name: CRITERIA.coast, level,
    value: `${formatDistance(d)} from the shoreline`,
    why: level === "high" ? "Very close to the sea: erosion, tidal surges and salt damage to steel reinforcement are real risks."
      : level === "medium" ? "Near the coast. Allow for salt exposure in building materials and check erosion trends."
      : "Far enough from the shore that coastal processes are not a direct concern.",
    evidence: [`Distance to shoreline: ${formatDistance(d)}`], source: data.coastline.source || "OpenStreetMap coastline"
  };
}

/* ---------- Overall: AHP-weighted score + override rules ---------- */
export function assess(p, data, placeName = null) {
  const water = waterFactor(p, data);
  const factors = {
    flood: floodFactor(p, data),
    water,
    landuse: landuseFactor(p, data),
    terrain: terrainFactor(p, data, water.nearest.d),
    coast: coastFactor(p, data)
  };
  let score = 0;
  for (const k of Object.keys(WEIGHTS)) score += WEIGHTS[k] * POINTS[factors[k].level];
  score = Math.round(score);

  let overall = score >= OVERALL.high ? "high" : score >= OVERALL.medium ? "medium" : "low";
  const highs = Object.values(factors).filter(f => f.level === "high");
  if (highs.length && overall === "low") overall = "medium";                            // rule 1
  // rule 2: a serious single risk cannot be averaged away
  if (factors.flood.level === "high" || factors.water.level === "high" || factors.landuse.level === "high") overall = "high";
  // keep the displayed score consistent with the final rating
  if (overall === "high") score = Math.max(score, OVERALL.high);
  else if (overall === "medium") score = Math.max(Math.min(score, OVERALL.high - 1), OVERALL.medium);
  else score = Math.min(score, OVERALL.medium - 1);

  return {
    p, place: placeName || nearestPlace(p, data.places), generated: new Date(), dataVersion: data.meta.dataVersion,
    factors, score, overall, highs: highs.map(f => f.name)
  };
}

export function nextSteps(a) {
  const f = a.factors, s = [];
  if (f.landuse.level !== "low") s.push("Commission a geotechnical and environmental site investigation (bearing capacity, contamination, landfill gas) before buying.");
  if (f.landuse.level !== "low") s.push("Ask long-time residents and the municipal assembly what the land was used for in the past.");
  if (f.flood.level !== "low" || f.water.level !== "low") s.push("Visit the site after heavy rain and ask neighbours how high floodwater has reached.");
  if (f.water.level === "high") s.push("Confirm with the Land Use and Spatial Planning Authority or the municipal assembly whether the plot lies within a waterway buffer; if it does, a building permit is unlikely.");
  if (f.terrain.level !== "low") s.push("Budget for raised foundations, site grading and drainage that carries water away.");
  if (f.coast.level !== "low") s.push("Use corrosion-resistant reinforcement and check the shoreline erosion history.");
  s.push("Conduct an official search at the Lands Commission to confirm legal ownership and that the land is not under dispute. AsaaseCheck does not check ownership.");
  s.push("Have a licensed surveyor confirm the plot boundaries match the site plan.");
  return s;
}

export function headline(a) {
  if (a.overall === "high") return `Not recommended without expert investigation. Main concerns: ${a.highs.join(", ").toLowerCase()}.`;
  if (a.overall === "medium") return "Buildable with care. Address the flagged risks before buying.";
  return "No major risks found in the available data. Still do the standard checks.";
}

export const label = l => l === "high" ? "High risk" : l === "medium" ? "Medium risk" : "Low risk";
