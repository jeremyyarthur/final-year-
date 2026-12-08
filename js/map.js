// AsaaseCheck — map (front-end tier): base maps, data layers, pin and evidence overlays
import { STUDY_AREA, FLOOD_CLASSES } from "./config.js";
import { formatDistance } from "./geo.js";
import { JRC_OCCURRENCE_TILES } from "./imagery.js";

const L = window.L;
const FLOOD_COLORS = { 1: "#34a853", 2: "#fbbc04", 3: "#fb8c00", 4: "#ea4335" };

export function createMap(data, onClick) {
  const map = L.map("map", { zoomControl: false, minZoom: 10, maxZoom: 19 }).setView(STUDY_AREA.center, 12);
  map.setMaxBounds([[5.30, -0.65], [6.00, 0.30]]);
  map.attributionControl.setPrefix(false);
  L.control.scale({ imperial: false, position: "bottomright" }).addTo(map);

  // Base maps
  const street = L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    { subdomains: "abcd", maxZoom: 20, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>' });
  const satellite = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" });
  const labels = L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager_only_labels/{z}/{x}/{y}{r}.png", { subdomains: "abcd", maxZoom: 20 });
  street.addTo(map);

  // Fallback land shape so the map is readable even if tiles cannot load (offline)
  const fallback = map.createPane("fallback"); fallback.style.zIndex = 150;
  L.geoJSON(data.land, { pane: "fallback", interactive: false, style: { stroke: false, fillColor: "#f5f3ef", fillOpacity: 1 } }).addTo(map);

  // Data layers
  const layers = {
    flood: L.geoJSON(data.floodZones, {
      style: f => ({ stroke: false, fillColor: FLOOD_COLORS[f.properties.class], fillOpacity: 0.16 }),
      onEachFeature: (f, l) => l.bindTooltip(`Flood susceptibility: ${FLOOD_CLASSES[f.properties.class]}`, { sticky: true })
    }),
    extent: L.geoJSON(data.floodExtent, {
      style: { color: "#1a73e8", weight: 1, dashArray: "3 3", fillColor: "#1a73e8", fillOpacity: 0.15 },
      onEachFeature: (f, l) => l.bindTooltip(`Flooded on ${f.properties.event}`, { sticky: true })
    }),
    water: L.geoJSON(data.waterways, {
      style: f => f.geometry.type === "Polygon" ? { color: "#4285f4", weight: 1, fillColor: "#aadaff", fillOpacity: 0.95 } : { color: "#4285f4", weight: 3.5 },
      onEachFeature: (f, l) => l.bindTooltip(f.properties.name, { sticky: true })
    }),
    history: L.geoJSON(data.landHistory, {
      style: f => f.properties.kind === "wetland"
        ? { color: "#34a853", weight: 1.2, dashArray: "5 5", fillColor: "#34a853", fillOpacity: 0.12 }
        : { color: "#a0522d", weight: 1.2, fillColor: "#a0522d", fillOpacity: 0.3 },
      onEachFeature: (f, l) => l.bindTooltip(f.properties.name, { sticky: true })
    }),
    jrc: L.tileLayer(JRC_OCCURRENCE_TILES, { maxNativeZoom: 13, maxZoom: 19, opacity: 0.85,
      attribution: "Water occurrence 1984–2021: EC JRC / Google (Pekel et al., 2016)" }),
    formerWater: L.geoJSON({ ...data.waterHistory, features: data.waterHistory.features.filter(f => f.properties.name.includes("former")) }, {
      style: { color: "#4285f4", weight: 1, dashArray: "2 4", fillColor: "#4285f4", fillOpacity: 0.12 },
      onEachFeature: (f, l) => l.bindTooltip(f.properties.name, { sticky: true })
    })
  };
  ["flood", "history", "formerWater", "water"].forEach(k => layers[k].addTo(map));

  // Place labels (shown when tiles are unavailable, e.g. offline)
  const labelGroup = L.layerGroup().addTo(map);
  Object.entries(data.places).forEach(([n, c]) => L.tooltip({ permanent: true, direction: "center", className: "lbl", interactive: false }).setLatLng(c).setContent(n).addTo(labelGroup));
  let tilesOK = false;
  const updateLabels = () => {
    const show = !tilesOK && map.getZoom() >= 13;
    labelGroup.eachLayer(l => { const el = l.getElement && l.getElement(); if (el) el.style.display = show ? "" : "none"; });
  };
  [street, satellite].forEach(t => {
    t.on("tileload", () => { tilesOK = true; document.getElementById("offline").style.display = "none"; updateLabels(); });
    t.on("tileerror", () => { if (!tilesOK) document.getElementById("offline").style.display = "block"; });
  });
  map.on("zoomend", updateLabels); setTimeout(updateLabels, 0);

  map.on("click", e => onClick([e.latlng.lat, e.latlng.lng]));

  // Pin + evidence overlays for the current report
  const pinIcon = L.divIcon({ className: "", iconSize: [27, 43], iconAnchor: [13.5, 43],
    html: '<svg width="27" height="43" viewBox="0 0 27 43"><path d="M13.5 1C6.6 1 1 6.6 1 13.5c0 9.4 12.5 28 12.5 28S26 22.9 26 13.5C26 6.6 20.4 1 13.5 1z" fill="#ea4335" stroke="#b31412"/><circle cx="13.5" cy="13.5" r="4.6" fill="#b31412"/></svg>' });
  let pin = null;
  const evidence = L.layerGroup().addTo(map);

  function showResult(a) {
    if (pin) pin.setLatLng(a.p); else pin = L.marker(a.p, { icon: pinIcon }).addTo(map);
    pin.unbindTooltip();
    if (a.place) pin.bindTooltip(a.place, { direction: "top", offset: [0, -40] });
    evidence.clearLayers();
    const w = a.factors.water.nearest;
    if (w.d > 0 && w.at) {
      L.polyline([a.p, w.at], { color: "#1a73e8", weight: 2, dashArray: "6 6" }).addTo(evidence);
      L.circleMarker(w.at, { radius: 4, color: "#1a73e8", fillOpacity: 1 }).addTo(evidence);
      L.tooltip({ permanent: true, direction: "center", className: "measure" })
        .setLatLng([(a.p[0] + w.at[0]) / 2, (a.p[1] + w.at[1]) / 2]).setContent(formatDistance(w.d)).addTo(evidence);
    }
    const site = a.factors.landuse.site;
    if (site) {
      const f = data.landHistory.features.find(x => x.properties.id === site.id);
      if (f) L.geoJSON(f, { style: { color: "#d93025", weight: 2.5, fill: false } }).addTo(evidence);
    }
  }
  function clearResult() { if (pin) { map.removeLayer(pin); pin = null; } evidence.clearLayers(); }

  let mode = "map";
  function toggleBase() {
    if (mode === "map") { map.removeLayer(street); satellite.addTo(map); labels.addTo(map); mode = "satellite"; }
    else { map.removeLayer(satellite); map.removeLayer(labels); street.addTo(map); mode = "map"; }
    document.body.classList.toggle("sat", mode === "satellite");
    return mode;
  }

  return { map, layers, showResult, clearResult, toggleBase };
}

