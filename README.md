# AsaaseCheck — Land Suitability Assessment System (Accra)

AsaaseCheck tells a prospective buyer whether a plot in Greater Accra was ever a **dumpsite, a lagoon or a wetland**, how likely it is to **flood**, and shows the **evidence** behind every finding. It assesses *physical* suitability only; it does not check legal ownership (that needs a Lands Commission search).

> ⚠️ The `data/` folder ships with **SAMPLE layers** so the app runs straight away. Replace them with the Google Earth Engine exports (below) before reporting real results.

---

## 1. Run it in VS Code

1. Open the `asaasecheck` folder in VS Code (**File → Open Folder…**).
2. Install the recommended extension **Live Server** (VS Code will suggest it; or search *Live Server* by Ritwick Dey).
3. Right-click `index.html` → **Open with Live Server**. The app opens at `http://127.0.0.1:5500`.

Or from the VS Code terminal (**Terminal → New Terminal**):

```bash
python -m http.server 8000      # then open http://localhost:8000
```

The app must run through a local server (not by double-clicking `index.html`), because it loads its data files with `fetch`. An internet connection is needed for the map and satellite tiles.

### Put it online for everyone
See **[HOSTING.md](HOSTING.md)**: GitHub Pages (free, recommended), Vercel, Netlify, your own server with Nginx and HTTPS, or Docker. All the configuration files are included.

### Works on any device
- **Phones:** the report opens as a bottom sheet that keeps the pin visible; tap or swipe the handle to expand it.
- **Tablets and desktops:** side panel, Google Maps–style layout.
- **Installable:** once hosted over HTTPS, users can "Add to Home screen". The last version also reopens offline.
- **Sharing:** every report has its own link, plus email, WhatsApp and the phone's share menu.
- **Accessible:** keyboard navigation (Esc closes panels), screen-reader labels and announcements, visible focus.

---

## 2. Project structure (three-tier architecture, Chapter 3 §3.4)

```
asaasecheck/
├── index.html                  Front-end tier: page layout
├── css/style.css               Google Maps–style design + printable evidence report
├── js/                         Middle tier
│   ├── app.js                  Starts the app; search, panel, buttons, routing
│   ├── config.js               AHP weights, thresholds, labels  ← change the model here
│   ├── assess.js               Assessment engine: 5 criteria, weighted score, verdict
│   ├── geo.js                  Geometry: distances, point-in-polygon, elevation lookup
│   ├── map.js                  Leaflet map, layers, pin, evidence overlays
│   ├── report.js               Report panel, share text, evidence PDF
│   ├── code.js                 Date-stamped report codes, Google Maps link
│   ├── imagery.js              Real satellite imagery: Esri Wayback then-vs-now, JRC water layer
│   └── data.js                 Loads the data tier
├── data/                       Data tier (GeoJSON / JSON)
│   ├── flood_zones.geojson         ML flood susceptibility classes 1–4
│   ├── flood_extent_2026.geojson   Observed June 2026 flooding (training inventory)
│   ├── land_history.geojson        Documented dumpsites, reclaimed land, wetlands
│   ├── water_history.geojson       JRC water history per decade
│   ├── landcover_timeline.geojson  Land cover 1990 / 2000 / 2010 / 2020
│   ├── elevation_grid.json         Copernicus DEM grid
│   ├── waterways.geojson, coastline.geojson, land.geojson, places.json
│   ├── images/sites/               "Then vs now" images for documented sites
│   └── meta.json                   Data version + sample flag
├── gee/                        Google Earth Engine scripts (offline processing)
│   ├── flood_susceptibility.js     Random Forest flood model (Chapter 3 §3.6)
│   └── land_history.js             Water history, land-cover RF, elevation, images (§3.7)
├── tools/
│   ├── import_gee_exports.py       Copies Earth Engine exports into data/
│   ├── accuracy.py                 AUC, confusion matrix, kappa for Chapter 4
│   └── build_sample_data.py        Regenerates the sample layers
├── lib/leaflet/                Leaflet 1.9.4 map library
├── manifest.webmanifest, sw.js, icons/   Installable app + offline support
├── HOSTING.md                  How to put the app online
├── .github/workflows/          Automatic deployment to GitHub Pages
├── netlify.toml                Netlify settings
├── vercel.json                 Vercel settings (headers + .vercelignore)
├── Dockerfile, deploy/nginx/   Docker image and Nginx server configuration
└── exports/                    Put downloaded Earth Engine files here
```

## 3. How a check works

1. The user searches a place, types coordinates or a report code, or clicks the map.
2. `assess.js` reads every layer at that point and rates five criteria (high / medium / low):
   flood susceptibility (ML), waterway proximity, past land use, low-lying terrain, coastal exposure.
3. Ratings score 100 / 55 / 10 and are combined with the **AHP weights** (37.6 / 21.5 / 21.5 / 12.1 / 7.4 %).
   Score ≥ 55 = high risk, 30–54 = medium, < 30 = low. Any high criterion → at least medium; a high rating for flood, waterway or past land use → high.
4. The report shows the **land-history verdict** first, then evidence: site timeline and sources, water-history chart, land-cover timeline, satellite view, measured distance to water (drawn on the map), a **Google Maps** link, a **date-stamped report code**, and an **Evidence PDF** (browser print → *Save as PDF*).

### Real satellite imagery already in the app (no account needed)
- **Then vs now** (Land history tab): high-resolution satellite photos from the **Esri World Imagery Wayback** archive (2014 → today). Pick an earlier date to compare with the latest image. Wayback stores a new version only where Esri received new imagery, so for some places two dates look the same.
- **"Water since 1984 (satellite)"** map chip: the **JRC Global Surface Water** occurrence layer, built from every Landsat image 1984–2021 (darker blue = water more often).
- Both load live from the internet (`js/imagery.js`). The dates compared are recorded in the Evidence PDF.

The *automatic* history numbers (water share per decade, land-cover timeline 1990–2020) still come from the Earth Engine exports below.

---

## 4. Replacing the sample data with real data

### a) Google Earth Engine (free, noncommercial)
1. Sign in at <https://code.earthengine.google.com> and register a **noncommercial** Cloud project (choose the free **Community** tier).
2. **Flood model:** paste `gee/flood_susceptibility.js`, press **Run**, note the **AUC** printed in the Console, then start the exports in the **Tasks** tab.
3. **Land history:** first draw training points for each year (1990, 2000, 2010, 2020) with the geometry tools — about 100 points per class with a property `lc` (0 water, 1 vegetation, 2 bare/open land, 3 built-up) — save them as assets and put their IDs in `TRAINING` at the top of `gee/land_history.js`. Then run it and start its exports.
4. Download the exported files from Google Drive into `exports/` and run:

```bash
python tools/import_gee_exports.py --auc 0.81     # use your model's AUC
```

### b) Waterways from OpenStreetMap
At <https://overpass-turbo.eu> run the query below, then **Export → GeoJSON**, save as `exports/osm_waterways.geojson` and run the import script again.

```
[out:json][timeout:90];
( way["waterway"~"river|stream|drain|canal"](5.47,-0.45,5.80,0.10);
  way["natural"="water"](5.47,-0.45,5.80,0.10); );
out geom;
```

### c) Documented dumpsites (`data/land_history.geojson`, edited by hand)
Each verified site is one polygon (draw it at <https://geojson.io> after checking historical imagery in Google Earth Pro) with these properties:

```json
{
  "id": "oblogo",
  "name": "Oblogo dumpsite",
  "kind": "dump",                       // dump | reclaimed | wetland
  "confidence": "confirmed on imagery", // or "documented only"
  "timeline": [["2000s – 2010s", "Used as a city waste dumpsite"], ["Today", "Decomposing waste"]],
  "sources": [{ "title": "Graphic Online (2019), ...", "url": "https://..." }],
  "images": {
    "then": { "file": "data/images/sites/oblogo_then.png", "year": 2000, "credit": "Landsat / USGS" },
    "now":  { "file": "data/images/sites/oblogo_now.png",  "year": 2025, "credit": "Sentinel-2 / ESA" }
  }
}
```

The image links are printed by section D of `gee/land_history.js`.

---

## 5. Accuracy for Chapter 4

```bash
python tools/accuracy.py flood exports/asaasecheck_test_predictions.csv
python tools/accuracy.py landcover exports/asaasecheck_validation_points_2020.csv
```

For the land-cover check, open each validation point in Google Earth Pro (historical imagery for that year), type the true class (0–3) in the `reference` column without looking at the map class, then run the tool.

## 6. Changing the model
All weights and thresholds are in `js/config.js`. If you change them, update Chapter 3 §3.8 to match.

## 7. Troubleshooting
| Problem | Fix |
|---|---|
| "Could not load the data files" | Open through Live Server or `python -m http.server`, not by double-clicking |
| Map is blank but layers show | No internet: the base-map tiles could not load |
| Changes not showing | Save the file; Live Server reloads automatically (or press Ctrl + F5) |

## Data credits
© OpenStreetMap contributors · © OpenFreeMap · Imagery © Esri (World Imagery and Wayback) · JRC Global Surface Water (Pekel et al., 2016) · Copernicus / ESA Sentinel and GLO-30 DEM · NASA/USGS Landsat · MERIT Hydro · CHIRPS
