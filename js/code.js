// AsaaseCheck — date-stamped report codes
// Format: AC-<lat×1e5>-<lng×1e5>-<YYYYMMDD>, "m" marks a negative number.
// Example: AC-555100-m22800-20261202  →  5.55100, -0.22800, generated 2 Dec 2026
const enc = n => (n < 0 ? "m" : "") + Math.round(Math.abs(n) * 1e5);
const dateStamp = d => d.toISOString().slice(0, 10).replace(/-/g, "");

export function makeCode(p, date = new Date()) {
  return `AC-${enc(p[0])}-${enc(p[1])}-${dateStamp(date)}`;
}

export function parseCode(text) {
  const m = String(text).trim().match(/^(?:#?r-|AC-)(m?)(\d+)-(m?)(\d+)(?:-(\d{8}))?$/i);
  if (!m) return null;
  const p = [(m[1] ? -1 : 1) * Number(m[2]) / 1e5, (m[3] ? -1 : 1) * Number(m[4]) / 1e5];
  const date = m[5] ? new Date(`${m[5].slice(0, 4)}-${m[5].slice(4, 6)}-${m[5].slice(6)}T12:00:00Z`) : null;
  return { p, date };
}

export const hashFor = (p, date) => `#r-${makeCode(p, date).slice(3)}`;

export function formatDate(d) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export function googleMapsUrl(p) {
  // Official Google Maps URL format; opens the location in satellite view
  return `https://www.google.com/maps/@?api=1&map_action=map&center=${p[0].toFixed(6)},${p[1].toFixed(6)}&zoom=18&basemap=satellite`;
}
