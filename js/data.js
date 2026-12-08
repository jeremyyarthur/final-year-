// AsaaseCheck — data tier loader
// All layers are GeoJSON/JSON files in /data. Replace the sample files with the
// Google Earth Engine exports (same structure) to switch to real data.
const FILES = {
  meta: "data/meta.json",
  places: "data/places.json",
  land: "data/land.geojson",
  coastline: "data/coastline.geojson",
  waterways: "data/waterways.geojson",
  floodZones: "data/flood_zones.geojson",
  floodExtent: "data/flood_extent_2026.geojson",
  landHistory: "data/land_history.geojson",
  waterHistory: "data/water_history.geojson",
  landcover: "data/landcover_timeline.geojson",
  elevation: "data/elevation_grid.json"
};

export async function loadData() {
  const entries = await Promise.all(Object.entries(FILES).map(async ([key, url]) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
    return [key, await res.json()];
  }));
  return Object.fromEntries(entries);
}
