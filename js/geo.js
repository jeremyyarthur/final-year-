// AsaaseCheck — geometry helpers
// Points are [lat, lng]. GeoJSON coordinates are [lng, lat].
const R = 6371000;
const rad = Math.PI / 180;

// Local x/y in metres of point b relative to point a (equirectangular; accurate at city scale)
function xy(b, a) {
  return [(b[1] - a[1]) * rad * R * Math.cos(a[0] * rad), (b[0] - a[0]) * rad * R];
}

export function distance(a, b) {
  const [x, y] = xy(b, a);
  return Math.hypot(x, y);
}

// Distance from p to segment a–b, plus the nearest point on the segment
function segment(p, a, b) {
  const A = xy(a, p), B = xy(b, p);
  const dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, -(A[0] * dx + A[1] * dy) / L)) : 0;
  return { d: Math.hypot(A[0] + t * dx, A[1] + t * dy), at: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] };
}

const toLatLng = c => [c[1], c[0]];

// Nearest point on a line (array of [lat,lng])
export function nearestOnLine(p, pts) {
  let best = { d: Infinity, at: null };
  for (let i = 0; i < pts.length - 1; i++) {
    const s = segment(p, pts[i], pts[i + 1]);
    if (s.d < best.d) best = s;
  }
  return best;
}

// Ray casting on one ring of GeoJSON coordinates
function inRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i][1], xi = ring[i][0], yj = ring[j][1], xj = ring[j][0];
    if ((yi > p[0]) !== (yj > p[0]) && p[1] < (xj - xi) * (p[0] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Polygon with holes (GeoJSON Polygon coordinates)
function inPolygonCoords(p, coords) {
  if (!inRing(p, coords[0])) return false;
  for (let k = 1; k < coords.length; k++) if (inRing(p, coords[k])) return false;
  return true;
}

export function inFeature(p, f) {
  const g = f.geometry;
  if (g.type === "Polygon") return inPolygonCoords(p, g.coordinates);
  if (g.type === "MultiPolygon") return g.coordinates.some(c => inPolygonCoords(p, c));
  return false;
}

// Distance from p to a feature (0 if inside a polygon) and the nearest point
export function distanceToFeature(p, f) {
  const g = f.geometry;
  const lines = [];
  if (g.type === "LineString") lines.push(g.coordinates);
  else if (g.type === "MultiLineString") lines.push(...g.coordinates);
  else if (g.type === "Polygon") { if (inFeature(p, f)) return { d: 0, at: p }; lines.push(...g.coordinates); }
  else if (g.type === "MultiPolygon") { if (inFeature(p, f)) return { d: 0, at: p }; g.coordinates.forEach(c => lines.push(...c)); }
  let best = { d: Infinity, at: null };
  for (const line of lines) {
    const s = nearestOnLine(p, line.map(toLatLng));
    if (s.d < best.d) best = s;
  }
  return best;
}

// Nearest feature in a FeatureCollection
export function nearestFeature(p, fc) {
  let best = { d: Infinity, at: null, feature: null };
  for (const f of fc.features) {
    const r = distanceToFeature(p, f);
    if (r.d < best.d) best = { ...r, feature: f };
  }
  return best;
}

// Bilinear lookup on a regular grid {west, north, step, rows}
export function gridValue(grid, p) {
  const fx = (p[1] - grid.west) / grid.step, fy = (grid.north - p[0]) / grid.step;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const row0 = grid.rows[y0], row1 = grid.rows[y0 + 1];
  if (!row0 || !row1 || row0[x0] == null || row0[x0 + 1] == null) return null;
  const tx = fx - x0, ty = fy - y0;
  const top = row0[x0] * (1 - tx) + row0[x0 + 1] * tx;
  const bot = row1[x0] * (1 - tx) + row1[x0 + 1] * tx;
  return top * (1 - ty) + bot * ty;
}

export function formatDistance(d) {
  return d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`;
}
