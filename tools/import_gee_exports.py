"""
AsaaseCheck — import the Google Earth Engine exports into the app's data tier
----------------------------------------------------------------------------
1. Download the exported files from Google Drive into the  exports/  folder
   (keep the names Earth Engine gives them, e.g. asaasecheck_flood_zones.geojson).
2. Optional: export rivers/drains/lagoons from OpenStreetMap (see README) as
   exports/osm_waterways.geojson
3. Run:   python tools/import_gee_exports.py --auc 0.81
   (--auc = the flood model's AUC printed by the Earth Engine script)

Only the files present in exports/ are imported; the others stay as sample data.
"""
import argparse, json, os, datetime

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
EXP, DATA = os.path.join(ROOT, "exports"), os.path.join(ROOT, "data")

def load(name):
    path = os.path.join(EXP, name)
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)

def save(name, obj):
    with open(os.path.join(DATA, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False)
    print("  updated data/" + name)

def as_dict(v):
    return json.loads(v) if isinstance(v, str) else v

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--auc", type=float, help="AUC of the flood model on the test set")
    args = ap.parse_args()
    replaced = []

    fz = load("asaasecheck_flood_zones.geojson")
    if fz:
        for f in fz["features"]:
            f["properties"] = {"class": int(f["properties"].get("class", 1)), "prob": f["properties"].get("prob")}
        fz.update(source="Random Forest flood susceptibility model (Google Earth Engine)",
                  model={"auc": args.auc, "trained_on": "June 2026 flood inventory"})
        save("flood_zones.geojson", fz); replaced.append("flood")

    fe = load("asaasecheck_flood_extent_2026.geojson")
    if fe:
        fe["source"] = "Sentinel-1 change detection (June 2026)"
        save("flood_extent_2026.geojson", fe); replaced.append("extent")

    wh = load("asaasecheck_water_history.geojson")
    if wh:
        for f in wh["features"]:
            p = f["properties"]; f["properties"] = {"name": p.get("name", "Water record"), "decades": as_dict(p["decades"])}
        wh["source"] = "JRC Global Surface Water (Pekel et al., 2016)"
        save("water_history.geojson", wh); replaced.append("water history")

    lc = load("asaasecheck_landcover_timeline.geojson")
    if lc:
        for f in lc["features"]:
            p = f["properties"]; f["properties"] = {"name": "Land-cover timeline", "epochs": as_dict(p["epochs"])}
        lc.update(source="Random Forest classification of Landsat/Sentinel-2 composites", classes=["water", "vegetation", "bare", "built"])
        save("landcover_timeline.geojson", lc); replaced.append("land cover")

    el = load("asaasecheck_elevation_grid.geojson")
    if el:
        rows = as_dict(el["features"][0]["properties"]["DEM"])
        save("elevation_grid.json", {"source": "Copernicus GLO-30 DEM", "west": -0.45, "north": 5.80, "step": 0.0025, "rows": rows})
        replaced.append("elevation")

    ww = load("osm_waterways.geojson")
    if ww:
        keep = []
        for f in ww["features"]:
            p, g = f.get("properties", {}), f["geometry"]["type"]
            if g not in ("LineString", "MultiLineString", "Polygon", "MultiPolygon"):
                continue
            kind = "lagoon" if g.endswith("Polygon") else (p.get("waterway") or "stream")
            keep.append({"type": "Feature", "geometry": f["geometry"], "properties": {"name": p.get("name") or f"Unnamed {kind}", "type": kind}})
        save("waterways.geojson", {"type": "FeatureCollection", "source": "OpenStreetMap waterways", "features": keep}); replaced.append("waterways")

    meta_path = os.path.join(DATA, "meta.json")
    meta = json.load(open(meta_path, encoding="utf-8"))
    core = {"flood", "water history", "land cover", "elevation"}
    meta["replaced"] = sorted(set(meta.get("replaced", [])) | set(replaced))
    meta["sample"] = not core.issubset(set(meta["replaced"]))
    meta["dataVersion"] = datetime.date.today().strftime("%Y-%m") + ("-partial" if meta["sample"] else "")
    meta["notice"] = "Some layers are still sample data." if meta["sample"] else "All core layers come from the Earth Engine exports."
    save("meta.json", meta)
    print("Imported:", ", ".join(replaced) or "nothing (no files found in exports/)")
    print("Remember: land_history.geojson (documented dumpsites) is edited by hand — see README.")

if __name__ == "__main__":
    main()
