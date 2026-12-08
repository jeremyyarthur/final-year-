// AsaaseCheck service worker: makes the app installable and keeps the last
// version available offline. Network first, so updates appear immediately;
// the cache is only used when there is no connection.
// Map tiles and satellite imagery are NOT cached (their licences do not allow it).
const CACHE = "asaasecheck-v2";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/style.css",
  "lib/leaflet/leaflet.css", "lib/leaflet/leaflet.js",
  "js/app.js", "js/assess.js", "js/code.js", "js/config.js", "js/data.js", "js/geo.js", "js/imagery.js", "js/map.js", "js/report.js", "js/search.js",
  "data/meta.json", "data/places.json", "data/land.geojson", "data/coastline.geojson", "data/waterways.geojson",
  "data/flood_zones.geojson", "data/flood_extent_2026.geojson", "data/land_history.geojson",
  "data/water_history.geojson", "data/landcover_timeline.geojson", "data/elevation_grid.json",
  "icons/icon-192.png", "icons/icon-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return; // tiles etc. go straight to the network
  e.respondWith(
    fetch(e.request)
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
