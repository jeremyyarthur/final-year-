// AsaaseCheck — Google Maps-style search (local gazetteer, coordinates, report codes, live OSM geocoding)
import { STUDY_AREA } from "./config.js";
import { distance } from "./geo.js";
import { isOnLand } from "./assess.js";
import { parseCode } from "./code.js";

const RECENT_KEY = "asaasecheck_recent_searches";
const MAX_RECENT = 5;
const remoteCache = new Map();

/* ---------------- coordinate & URL parsing ---------------- */
function dmsToDec(deg, min, sec, dir) {
  const val = Number(deg) + Number(min || 0) / 60 + Number(sec || 0) / 3600;
  return /[SW]/i.test(dir) ? -val : val;
}

export function parseCoords(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;

  // Google Maps URLs: /@lat,lng, ?q=lat,lng, ll=lat,lng, or !3dlat!4dlng
  const urlMatch = s.match(/(?:@|[?&](?:q|ll|center)=|!3d)(-?\d+(?:\.\d+)?)(?:,|!4d)(-?\d+(?:\.\d+)?)/i);
  if (urlMatch) {
    const p = [Number(urlMatch[1]), Number(urlMatch[2])];
    if (Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180) return p;
  }

  // Decimal coordinates: "5.6037, -0.1870" or "5.6037 -0.1870"
  const dec = s.match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*\)?$/);
  if (dec) {
    const p = [Number(dec[1]), Number(dec[2])];
    if (Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180) return p;
  }

  // DMS coordinates: 5°36'13"N 0°11'13"W
  const dms = s.match(/(\d+)[°\s]+(\d+)?['′\s]*(\d+(?:\.\d+)?)?["″\s]*([NS])\s*[,;\s]+\s*(\d+)[°\s]+(\d+)?['′\s]*(\d+(?:\.\d+)?)?["″\s]*([EW])/i);
  if (dms) {
    const lat = dmsToDec(dms[1], dms[2], dms[3], dms[4]);
    const lng = dmsToDec(dms[5], dms[6], dms[7], dms[8]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return [lat, lng];
  }
  return null;
}

/* ---------------- local gazetteer ---------------- */
function ringCenter(pts) {
  let lat = 0, lng = 0;
  for (const c of pts) { lng += c[0]; lat += c[1]; }
  return [lat / pts.length, lng / pts.length];
}

function featureCenter(f) {
  const g = f.geometry;
  if (!g) return null;
  if (g.type === "Point") return [g.coordinates[1], g.coordinates[0]];
  if (g.type === "LineString" && g.coordinates.length) {
    const mid = g.coordinates[Math.floor(g.coordinates.length / 2)];
    return [mid[1], mid[0]];
  }
  if (g.type === "MultiLineString" && g.coordinates.length && g.coordinates[0].length) {
    const line = g.coordinates[0], mid = line[Math.floor(line.length / 2)];
    return [mid[1], mid[0]];
  }
  if (g.type === "Polygon" && g.coordinates[0]?.length) return ringCenter(g.coordinates[0]);
  if (g.type === "MultiPolygon" && g.coordinates[0]?.[0]?.length) return ringCenter(g.coordinates[0][0]);
  return null;
}

export function buildLocalIndex(data) {
  const entries = [];
  for (const [name, p] of Object.entries(data.places || {})) {
    entries.push({ t: name, d: "Accra, Ghana · Area", p, label: name, ic: "📍", zoom: 15, kind: "place" });
  }
  for (const f of (data.landHistory?.features || [])) {
    const p = featureCenter(f);
    if (!p || !f.properties?.name) continue;
    const kindLab = f.properties.kind === "wetland" ? "Protected wetland"
      : f.properties.kind === "reclaimed" ? "Reclaimed land" : "Former dumpsite";
    entries.push({
      t: f.properties.name, d: `${kindLab} · Documented site`, p,
      label: f.properties.name, ic: f.properties.kind === "wetland" ? "🌿" : "⚠️", zoom: 16, kind: "site"
    });
  }
  const seenWater = new Set();
  for (const f of (data.waterways?.features || [])) {
    const name = f.properties?.name;
    const p = featureCenter(f);
    if (!name || !p || seenWater.has(name.toLowerCase())) continue;
    seenWater.add(name.toLowerCase());
    entries.push({
      t: name, d: "Waterway / lagoon · Greater Accra", p,
      label: name, ic: "🌊", zoom: 15, kind: "water"
    });
  }
  return entries;
}

const normText = s => String(s || "").trim().toLowerCase().replace(/[-_]+/g, " ");

function matchScore(name, q) {
  const low = normText(name), query = normText(q);
  if (low === query) return 0;
  if (low.startsWith(query)) return 1;
  if (low.includes(" " + query)) return 2;
  const idx = low.indexOf(query);
  return idx >= 0 ? 3 + idx : -1;
}

export function searchLocal(query, index) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits = [];
  for (const item of index) {
    const s = matchScore(item.t, q);
    if (s >= 0) hits.push({ item, s });
  }
  hits.sort((a, b) => a.s - b.s || a.item.t.localeCompare(b.item.t));
  return hits.slice(0, 6).map(h => h.item);
}

/* ---------------- live OSM geocoding (Photon + Nominatim) ---------------- */
function categoryMeta(key, val, type) {
  const k = String(key || "").toLowerCase();
  const v = String(val || type || "").toLowerCase();
  if (k === "highway" || ["street", "road", "residential", "primary", "secondary", "tertiary", "trunk", "motorway", "unclassified", "service", "footway"].includes(v)) {
    return { ic: "🛣️", zoom: 16, tag: "Road" };
  }
  if (["hospital", "clinic", "pharmacy", "doctors"].includes(v)) return { ic: "🏥", zoom: 17, tag: "Health" };
  if (["school", "university", "college", "kindergarten"].includes(v)) return { ic: "🏫", zoom: 16, tag: "Education" };
  if (["marketplace", "mall", "supermarket", "shop", "commercial", "retail"].includes(v) || k === "shop") return { ic: "🏪", zoom: 17, tag: "Commercial" };
  if (["hotel", "guest_house", "hostel"].includes(v)) return { ic: "🏨", zoom: 17, tag: "Lodging" };
  if (["fuel", "gas_station"].includes(v)) return { ic: "⛽", zoom: 17, tag: "Fuel station" };
  if (["aerodrome", "airport", "terminal"].includes(v) || k === "aeroway") return { ic: "✈️", zoom: 15, tag: "Airport" };
  if (["church", "mosque", "place_of_worship"].includes(v)) return { ic: "⛪", zoom: 17, tag: "Landmark" };
  if (["park", "garden", "recreation_ground", "pitch", "stadium"].includes(v)) return { ic: "🌳", zoom: 16, tag: "Park / recreation" };
  if (["river", "stream", "canal", "drain", "lagoon", "water"].includes(v) || k === "waterway") return { ic: "🌊", zoom: 15, tag: "Waterway" };
  if (["suburb", "neighbourhood", "quarter", "town", "city", "village", "hamlet", "locality", "district"].includes(v) || k === "place") {
    return { ic: "📍", zoom: 15, tag: v ? v[0].toUpperCase() + v.slice(1) : "Area" };
  }
  return { ic: "📍", zoom: 17, tag: v ? v.replace(/_/g, " ") : "Place" };
}

function photonToItem(f, data) {
  const coords = f.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const p = [coords[1], coords[0]];
  if (!isOnLand(p, data)) return null;
  const pr = f.properties || {};
  const title = pr.name || pr.street || pr.district || pr.city;
  if (!title) return null;
  const parts = [pr.street && pr.street !== title ? pr.street : null, pr.district || pr.locality, pr.city || pr.county || "Greater Accra"]
    .filter((v, i, a) => v && v !== title && a.indexOf(v) === i);
  const meta = categoryMeta(pr.osm_key, pr.osm_value, pr.type);
  const sub = [...parts, meta.tag].filter(Boolean).join(" · ");
  return { t: title, d: sub || "Greater Accra, Ghana", p, label: title, ic: meta.ic, zoom: meta.zoom, kind: "remote" };
}

function nominatimToItem(r, data) {
  const p = [Number(r.lat), Number(r.lon)];
  if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !isOnLand(p, data)) return null;
  const addr = r.address || {};
  const rawParts = String(r.display_name || "").split(",").map(s => s.trim()).filter(Boolean);
  const title = r.name || addr.road || addr.suburb || addr.neighbourhood || rawParts[0];
  if (!title) return null;
  const parts = [
    addr.road && addr.road !== title ? addr.road : null,
    addr.neighbourhood || addr.suburb || addr.city_district,
    addr.city || addr.town || "Greater Accra"
  ].filter((v, i, a) => v && v !== title && a.indexOf(v) === i);
  const meta = categoryMeta(r.category, r.type, r.addresstype);
  const sub = [...parts, meta.tag].filter(Boolean).join(" · ");
  return { t: title, d: sub || "Greater Accra, Ghana", p, label: title, ic: meta.ic, zoom: meta.zoom, kind: "remote" };
}

function fetchWithTimeout(url, opts, timeoutMs, parentSignal) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onParentAbort = () => ctrl.abort();
  if (parentSignal) {
    if (parentSignal.aborted) ctrl.abort();
    else parentSignal.addEventListener("abort", onParentAbort, { once: true });
  }
  return fetch(url, { ...opts, signal: ctrl.signal }).finally(() => {
    clearTimeout(timer);
    if (parentSignal) parentSignal.removeEventListener("abort", onParentAbort);
  });
}

async function fetchPhoton(query, data, signal) {
  const { west, south, east, north, center } = STUDY_AREA;
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lat=${center[0]}&lon=${center[1]}&bbox=${west},${south},${east},${north}&lang=en&limit=8`;
  const res = await fetchWithTimeout(url, {}, 3500, signal);
  if (!res.ok) throw new Error(`Photon ${res.status}`);
  const json = await res.json();
  return (json.features || []).map(f => photonToItem(f, data)).filter(Boolean);
}

async function fetchNominatim(query, data, signal) {
  const { west, south, east, north } = STUDY_AREA;
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=jsonv2&addressdetails=1&countrycodes=gh&viewbox=${west},${south},${east},${north}&bounded=1&limit=8`;
  const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 5000, signal);
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const json = await res.json();
  return (Array.isArray(json) ? json : []).map(r => nominatimToItem(r, data)).filter(Boolean);
}

export async function searchRemote(query, data, signal) {
  const key = normText(query);
  if (key.length < 2) return [];
  if (remoteCache.has(key)) return remoteCache.get(key);

  let results = [];
  try {
    results = await fetchNominatim(query, data, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
  }
  if (results.length < 2 && !signal?.aborted) {
    try {
      const ph = await fetchPhoton(query, data, signal);
      results = mergeUnique(results, ph);
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  if (results.length) remoteCache.set(key, results);
  return results;
}

export function mergeUnique(primary, secondary) {
  const out = [...primary];
  for (const item of secondary) {
    const norm = normText(item.t);
    const dup = out.some(existing =>
      existing.p && item.p &&
      normText(existing.t) === norm &&
      distance(existing.p, item.p) < 350
    );
    if (!dup) out.push(item);
  }
  return out;
}

/* ---------------- quick instant matches (codes + coords) ---------------- */
export function instantSpecialMatch(raw) {
  const q = String(raw || "").trim();
  if (!q) return null;
  const code = parseCode(q);
  if (code) {
    return { t: q.toUpperCase(), d: "Reopen a shared report", p: code.p, opened: code, ic: "📋", zoom: 16, kind: "code" };
  }
  const coords = parseCoords(q);
  if (coords) {
    return {
      t: `${coords[0].toFixed(5)}, ${coords[1].toFixed(5)}`,
      d: "Check these coordinates", p: coords, ic: "🧭", zoom: 17, kind: "coords"
    };
  }
  return null;
}

/* ---------------- recent searches ---------------- */
export function getRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(list) ? list.filter(x => x && x.t && Array.isArray(x.p)) : [];
  } catch (e) {
    return [];
  }
}

export function addRecent(item) {
  if (!item || !item.t || !item.p || item.kind === "code") return;
  try {
    const clean = { t: item.t, d: item.d || "Greater Accra, Ghana", p: item.p, label: item.label || item.t, zoom: item.zoom || 16 };
    const next = [clean, ...getRecent().filter(x => x.t.toLowerCase() !== clean.t.toLowerCase())].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch (e) { /* ignore storage quota/privacy mode */ }
}

export function clearRecent() {
  try { localStorage.removeItem(RECENT_KEY); } catch (e) { /* ignore */ }
}
