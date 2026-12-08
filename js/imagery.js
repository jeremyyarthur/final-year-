// AsaaseCheck — real satellite imagery for the land-history evidence
//
// 1. Esri World Imagery Wayback: every archived version of Esri's high-resolution
//    satellite basemap since 2014. Used for the "then vs now" comparison.
//    https://livingatlas.arcgis.com/wayback/
// 2. JRC Global Surface Water occurrence (Landsat, 1984–2021): map layer
//    https://global-surface-water.appspot.com/
//
// Note: Wayback keeps a new version only where Esri received new imagery,
// so for some places two dates can show the same picture.

const L = window.L;
const WAYBACK_CONFIG = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json";
export const JRC_OCCURRENCE_TILES = "https://storage.googleapis.com/global-surface-water/tiles2021/occurrence/{z}/{x}/{y}.png";

let releases = null;   // [{num, date, year, url}] one per year + the latest

export async function loadWayback() {
  if (releases) return releases;
  const res = await fetch(WAYBACK_CONFIG);
  if (!res.ok) throw new Error(`Wayback list unavailable (${res.status})`);
  const cfg = await res.json();
  const all = Object.entries(cfg).map(([num, r]) => {
    const m = String(r.itemTitle || "").match(/(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const url = (r.itemURL && r.itemURL.includes("{level}"))
      ? r.itemURL.replace("{level}", "{z}").replace("{row}", "{y}").replace("{col}", "{x}")
      : `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${num}/{z}/{y}/{x}`;
    return { num: Number(num), date: `${m[1]}-${m[2]}-${m[3]}`, year: Number(m[1]), url };
  }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
  if (!all.length) throw new Error("Wayback list was empty");
  const perYear = [];
  for (const r of all) if (!perYear.length || perYear[perYear.length - 1].year !== r.year) perYear.push(r);
  const latest = all[all.length - 1];
  if (perYear[perYear.length - 1].num !== latest.num) perYear.push(latest);
  releases = perYear;
  return releases;
}

const fmt = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function miniMap(el, p, layer) {
  const m = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false,
    doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false }).setView(p, 17);
  layer.addTo(m);
  L.circleMarker(p, { radius: 7, color: "#fff", weight: 2, fillColor: "#ea4335", fillOpacity: 1 }).addTo(m);
  return m;
}

let maps = [];
// Fills the then/now viewer that report.js renders; onChange(thenDate, nowDate) records the dates for the PDF
export async function initThenNow(p, onChange) {
  const thenEl = document.getElementById("mmThen"), nowEl = document.getElementById("mmNow");
  if (!thenEl || !nowEl) return;
  maps.forEach(m => m.remove()); maps = [];
  const note = document.getElementById("tnNote");
  try {
    const list = await loadWayback();
    const first = list[0], last = list[list.length - 1];
    const tile = r => L.tileLayer(r.url, { maxZoom: 19 });
    const thenMap = miniMap(thenEl, p, tile(first));
    const nowMap = miniMap(nowEl, p, tile(last));
    maps = [thenMap, nowMap];
    let thenLayer = null;
    thenMap.eachLayer(l => { if (l instanceof L.TileLayer) thenLayer = l; });

    const sel = document.getElementById("thenYear");
    sel.innerHTML = list.slice(0, -1).map((r, i) => `<option value="${i}">${fmt(r.date)}</option>`).join("");
    document.getElementById("nowCap").textContent = fmt(last.date);
    sel.onchange = () => {
      const r = list[Number(sel.value)];
      thenMap.removeLayer(thenLayer); thenLayer = tile(r).addTo(thenMap);
      onChange && onChange(r.date, last.date);
    };
    onChange && onChange(first.date, last.date);
    if (note) note.textContent = "Real satellite imagery: Esri World Imagery Wayback archive. Pick an earlier date to compare. Where Esri has no newer imagery, two dates can look the same.";
  } catch (err) {
    // Fallback: current imagery only
    maps = [miniMap(nowEl, p, L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19 }))];
    thenEl.parentElement.style.display = "none";
    document.getElementById("nowCap").textContent = "Current imagery";
    if (note) note.textContent = "The historical imagery archive could not be reached (check your internet connection). Showing current Esri imagery only.";
    onChange && onChange(null, null);
  }
}
