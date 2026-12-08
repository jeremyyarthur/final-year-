"""
AsaaseCheck — sample data generator
-----------------------------------
Writes the SAMPLE data-tier files in ../data/ so the app runs before the
real Google Earth Engine exports are ready.

Every file it writes has the same structure as the real exports
(see README.md, "Replacing the sample data"), so swapping is a copy-paste.

Everything here is an APPROXIMATION for demonstration only.
Run:  python tools/build_sample_data.py
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "data")
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- base data
COAST = [[5.470,-0.450],[5.482,-0.400],[5.493,-0.365],[5.500,-0.345],[5.512,-0.322],[5.520,-0.300],[5.525,-0.275],[5.528,-0.255],[5.531,-0.235],[5.533,-0.215],[5.537,-0.205],[5.542,-0.195],[5.547,-0.180],[5.552,-0.165],[5.558,-0.148],[5.565,-0.130],[5.572,-0.112],[5.580,-0.095],[5.590,-0.075],[5.600,-0.055],[5.610,-0.035],[5.620,-0.015],[5.628,0.000],[5.632,0.015],[5.640,0.040],[5.655,0.070],[5.668,0.100]]
RIVERS = [
  ("Odaw River","river",[[5.745,-0.180],[5.715,-0.185],[5.690,-0.195],[5.665,-0.200],[5.640,-0.203],[5.620,-0.205],[5.605,-0.210],[5.592,-0.215],[5.580,-0.220],[5.570,-0.222],[5.560,-0.224],[5.550,-0.222],[5.544,-0.218]]),
  ("Onyasia stream","stream",[[5.670,-0.175],[5.650,-0.180],[5.630,-0.190],[5.612,-0.198],[5.598,-0.208],[5.592,-0.215]]),
  ("Kaneshie drain","drain",[[5.592,-0.247],[5.578,-0.236],[5.566,-0.226]]),
  ("Kpeshie drain","drain",[[5.640,-0.152],[5.620,-0.150],[5.600,-0.147],[5.585,-0.139],[5.573,-0.131]]),
  ("Densu River","river",[[5.700,-0.390],[5.660,-0.375],[5.630,-0.368]]),
  ("Densu River (below Weija dam)","river",[[5.567,-0.334],[5.552,-0.330],[5.538,-0.325],[5.518,-0.318]]),
  ("Lafa stream","stream",[[5.605,-0.292],[5.585,-0.282],[5.565,-0.273],[5.545,-0.266],[5.532,-0.262]]),
  ("Sakumono stream","stream",[[5.690,-0.072],[5.660,-0.062],[5.632,-0.052],[5.617,-0.047]]),
  ("Chemu stream","stream",[[5.690,-0.012],[5.660,-0.006],[5.636,-0.004]]),
]
LAGOONS = [
  ("Korle Lagoon",[[5.548,-0.222],[5.546,-0.212],[5.538,-0.209],[5.534,-0.214],[5.540,-0.222]]),
  ("Weija Reservoir",[[5.632,-0.372],[5.616,-0.352],[5.592,-0.342],[5.570,-0.336],[5.578,-0.349],[5.600,-0.361],[5.620,-0.378]]),
  ("Kpeshie Lagoon",[[5.575,-0.134],[5.574,-0.126],[5.569,-0.125],[5.568,-0.132]]),
  ("Sakumono Lagoon",[[5.620,-0.055],[5.616,-0.036],[5.607,-0.031],[5.604,-0.048],[5.611,-0.058]]),
  ("Chemu Lagoon",[[5.636,-0.008],[5.635,0.002],[5.629,0.002],[5.630,-0.007]]),
  ("Gbegbe Lagoon",[[5.535,-0.268],[5.534,-0.257],[5.529,-0.257],[5.529,-0.267]]),
]
FLOOD_AREAS = [
  ("Kwame Nkrumah Circle – Odaw",[5.571,-0.218],500),("Kaneshie – Avenor",[5.577,-0.229],450),
  ("Alajo",[5.595,-0.213],450),("Dzorwulu – Abelemkpe",[5.612,-0.205],420),
  ("Adabraka – Agbogbloshie",[5.556,-0.223],430),("Agbogbloshie – Old Fadama",[5.550,-0.226],460),
  ("Weija – Tetegu (Densu floodplain)",[5.553,-0.331],900),("Sakumono",[5.616,-0.047],600),
  ("Teshie",[5.585,-0.101],350),("La – Kpeshie",[5.576,-0.136],400),
  ("Ofankor",[5.660,-0.268],450),("Ashaiman",[5.690,-0.030],500),
]
SITES = [
  ("agbogbloshie","Agbogbloshie (former scrap and e-waste yard)",[5.551,-0.229],350,"dump",
   [["Before 1990s","Part of the Korle Lagoon wetland margins"],["1990s – 2021","Scrap metal and e-waste yard; open burning reported"],["2021","Site cleared by city authorities"],["Today","Possible soil contamination; investigate before building"]]),
  ("old-fadama","Old Fadama (reclaimed Korle Lagoon edge)",[5.548,-0.217],300,"reclaimed",
   [["Before 1980s","Korle Lagoon wetland"],["1980s – present","Filled and settled informally"],["Today","Made ground on former wetland; poor bearing capacity likely"]]),
  ("mallam","Mallam former dumpsite",[5.577,-0.288],300,"dump",
   [["1990s","Used as a city waste dumpsite"],["Later","Closed and built over as the area grew"],["Today","Buried waste may remain: risk of uneven settlement and gas"]]),
  ("kwashieman","Kwashieman former dumpsite",[5.586,-0.266],280,"dump",
   [["1990s","Used as a city waste dumpsite"],["Later","Closed and redeveloped"],["Today","Buried waste may remain; investigate the ground before building"]]),
  ("lavender-hill","Lavender Hill (former liquid-waste discharge site)",[5.531,-0.221],250,"dump",
   [["Until 2016","Liquid waste from septic trucks discharged here into the sea"],["2016","Discharge stopped after a treatment plant opened"],["Today","Contaminated coastal ground"]]),
  ("oblogo","Oblogo dumpsite",[5.553,-0.309],350,"dump",
   [["2000s – 2010s","Used as a city waste dumpsite"],["Today","Decomposing waste: settlement, gas and leachate risks"]]),
  ("kpone","Kpone landfill",[5.700,0.040],400,"dump",
   [["2013 – present","Engineered landfill serving Tema and Accra"],["Today","Not suitable for residential construction"]]),
  ("sakumono-ramsar","Sakumono Ramsar wetland",[5.613,-0.045],1400,"wetland",
   [["1992","Designated a Ramsar wetland of international importance"],["Today","Protected; building restricted"]]),
  ("densu-ramsar","Densu Delta Ramsar wetland",[5.528,-0.318],1800,"wetland",
   [["1992","Designated a Ramsar wetland of international importance"],["Today","Protected; floodplain and lagoons; building restricted"]]),
]
PLACES = {"Accra Central":[5.550,-0.205],"Jamestown":[5.537,-0.210],"Osu":[5.556,-0.180],"Labone":[5.565,-0.168],"Cantonments":[5.580,-0.170],"Airport Residential":[5.602,-0.180],"East Legon":[5.637,-0.160],"Legon":[5.650,-0.188],"Madina":[5.682,-0.165],"Adenta":[5.706,-0.155],"Achimota":[5.616,-0.232],"Dzorwulu":[5.612,-0.200],"Abelemkpe":[5.608,-0.209],"Alajo":[5.595,-0.214],"Kwame Nkrumah Circle":[5.571,-0.217],"Adabraka":[5.560,-0.211],"Kaneshie":[5.576,-0.236],"Avenor":[5.579,-0.224],"Dansoman":[5.542,-0.268],"Mamprobi":[5.537,-0.236],"Korle Bu":[5.538,-0.228],"Agbogbloshie":[5.551,-0.228],"Old Fadama":[5.548,-0.217],"Lapaz":[5.606,-0.252],"Dome":[5.650,-0.235],"Taifa":[5.661,-0.245],"Ofankor":[5.660,-0.268],"Pokuase":[5.690,-0.285],"Amasaman":[5.705,-0.300],"Weija":[5.566,-0.336],"Tetegu":[5.548,-0.330],"Mallam":[5.576,-0.290],"McCarthy Hill":[5.565,-0.302],"Kasoa":[5.535,-0.420],"Spintex":[5.632,-0.110],"Teshie":[5.585,-0.100],"Nungua":[5.601,-0.077],"Sakumono":[5.620,-0.052],"Tema Community 1":[5.642,0.006],"Ashaiman":[5.690,-0.030],"Kpone":[5.690,0.040],"La":[5.566,-0.150],"Labadi":[5.562,-0.145],"Ashaley Botwe":[5.666,-0.140],"Haatso":[5.670,-0.200],"Kwabenya":[5.690,-0.215],"Abokobi":[5.730,-0.180],"Oyarifa":[5.752,-0.170],"Tesano":[5.600,-0.231],"Nima":[5.586,-0.200],"Kokomlemle":[5.576,-0.205],"Oblogo":[5.553,-0.309],"Gbawe":[5.580,-0.310],"Kokrobite":[5.497,-0.370],"Ayi Mensah":[5.770,-0.170],"Kwashieman":[5.586,-0.266],"Korle Gonno":[5.533,-0.228],"Agbogba":[5.6919,-0.1984],"Tse Addo":[5.5858,-0.1397],"Ashongman":[5.7035,-0.2099],"North Legon":[5.6704,-0.1816],"Adjiringanor":[5.6458,-0.1340],"Odorkor":[5.5740,-0.2678],"Awoshie":[5.5873,-0.2781],"Sowutuom":[5.6237,-0.2788],"Darkuman":[5.5903,-0.2520],"Tantra Hill":[5.6375,-0.2513],"Roman Ridge":[5.6041,-0.1949],"Kanda":[5.5824,-0.1905],"Maamobi":[5.5932,-0.1967],"Baatsona":[5.6333,-0.0901],"Lashibi":[5.6382,-0.0628],"Bortianor":[5.5079,-0.3362],"Chorkor":[5.5276,-0.2445],"Asylum Down":[5.5684,-0.2083],"Accra New Town":[5.5860,-0.2049]}

# ---------------------------------------------------------------- helpers
R = 6371000.0
def ll(p): return [round(p[1], 6), round(p[0], 6)]            # [lat,lng] -> GeoJSON [lng,lat]
def ring_circle(c, r, n=48):
    lat, lng = c; pts = []
    for i in range(n + 1):
        a = 2 * math.pi * i / n
        dlat = (r * math.cos(a)) / R * 180 / math.pi
        dlng = (r * math.sin(a)) / (R * math.cos(math.radians(lat))) * 180 / math.pi
        pts.append([round(lng + dlng, 6), round(lat + dlat, 6)])
    return pts
def scale_ring(pts, k):
    cy = sum(p[0] for p in pts) / len(pts); cx = sum(p[1] for p in pts) / len(pts)
    out = [[round(cx + (p[1] - cx) * k, 6), round(cy + (p[0] - cy) * k, 6)] for p in pts]
    return out + [out[0]]
def closed(pts): r = [ll(p) for p in pts]; return r + [r[0]]
def fc(features, **meta): return {"type": "FeatureCollection", **meta, "features": features}
def feat(geom, props): return {"type": "Feature", "geometry": geom, "properties": props}
def dump(name, obj):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
    print("wrote data/" + name)

SAMPLE_NOTE = "SAMPLE DATA for demonstration. Replace with the real export (see README)."

# ---------------------------------------------------------------- files
dump("places.json", PLACES)

land = [ll(p) for p in COAST] + [[0.10, 5.95], [-0.45, 5.95]]
dump("land.geojson", fc([feat({"type": "Polygon", "coordinates": [land + [land[0]]]}, {"name": "Land (study area)"})], note=SAMPLE_NOTE))
dump("coastline.geojson", fc([feat({"type": "LineString", "coordinates": [ll(p) for p in COAST]}, {"name": "Coastline"})], note=SAMPLE_NOTE))

ww = [feat({"type": "LineString", "coordinates": [ll(p) for p in pts]}, {"name": n, "type": t}) for n, t, pts in RIVERS]
ww += [feat({"type": "Polygon", "coordinates": [closed(pts)]}, {"name": n, "type": "lagoon"}) for n, pts in LAGOONS]
dump("waterways.geojson", fc(ww, note=SAMPLE_NOTE, source="OpenStreetMap waterways (sample simplification)"))

# flood susceptibility zones (model output format: class 1-4, mean probability)
zones = []
for name, c, r in FLOOD_AREAS:
    outer2, outer3, core = ring_circle(c, r * 1.9), ring_circle(c, r * 1.45), ring_circle(c, r)
    zones.append(feat({"type": "Polygon", "coordinates": [outer2, outer3]}, {"class": 2, "prob": 0.38, "area": name}))
    zones.append(feat({"type": "Polygon", "coordinates": [outer3, core]}, {"class": 3, "prob": 0.62, "area": name}))
    zones.append(feat({"type": "Polygon", "coordinates": [core]}, {"class": 4, "prob": 0.84, "area": name}))
dump("flood_zones.geojson", fc(zones, note=SAMPLE_NOTE + " Locations outside all zones are class 1 (low).",
     source="Random Forest flood susceptibility model (Google Earth Engine)", model={"auc": None, "trained_on": "June 2026 flood inventory"}))

# observed June 2026 flood extent (training inventory) — shown as evidence
obs = [feat({"type": "Polygon", "coordinates": [ring_circle(c, r * 0.6)]}, {"event": "28–29 June 2026", "area": n}) for n, c, r in FLOOD_AREAS]
dump("flood_extent_2026.geojson", fc(obs, note=SAMPLE_NOTE, source="Sentinel-1 change detection / Copernicus EMS"))

# land-use history: documented & verified sites
sites = []
for sid, name, c, r, kind, tl in SITES:
    sites.append(feat({"type": "Polygon", "coordinates": [ring_circle(c, r)]}, {
        "id": sid, "name": name, "kind": kind, "timeline": tl,
        "confidence": "documented (sample boundary)",
        "sources": [{"title": "Documentary review — add the citation (news report, AMA/EPA record or Ramsar listing)", "url": None}],
        "images": None   # e.g. {"then": {"file": "images/sites/oblogo_then.jpg", "year": 2005, "credit": "Landsat / USGS"}, "now": {...}}
    }))
dump("land_history.geojson", fc(sites, note=SAMPLE_NOTE, source="Documentary review + visual verification on historical imagery"))

# water history (JRC Global Surface Water): share of observations with water, per decade
wh = []
def water_ring(name, pts, k, decades):
    outer = scale_ring(pts, k); inner = closed(pts)
    wh.append(feat({"type": "Polygon", "coordinates": [outer, inner]}, {"name": name + " — former margins", "decades": decades}))
water_ring("Korle Lagoon", LAGOONS[0][1], 1.7, {"1980s": 0.62, "1990s": 0.48, "2000s": 0.31, "2010s": 0.12, "2020s": 0.04})
water_ring("Sakumono Lagoon", LAGOONS[3][1], 1.8, {"1980s": 0.55, "1990s": 0.44, "2000s": 0.30, "2010s": 0.18, "2020s": 0.09})
water_ring("Gbegbe Lagoon", LAGOONS[5][1], 2.0, {"1980s": 0.40, "1990s": 0.33, "2000s": 0.20, "2010s": 0.08, "2020s": 0.03})
water_ring("Kpeshie Lagoon", LAGOONS[2][1], 2.0, {"1980s": 0.35, "1990s": 0.28, "2000s": 0.15, "2010s": 0.06, "2020s": 0.02})
for n, pts in LAGOONS:
    wh.append(feat({"type": "Polygon", "coordinates": [closed(pts)]}, {"name": n, "decades": {"1980s": 0.95, "1990s": 0.94, "2000s": 0.93, "2010s": 0.92, "2020s": 0.92}}))
dump("water_history.geojson", fc(wh, note=SAMPLE_NOTE, source="JRC Global Surface Water (Pekel et al., 2016)"))

# land-cover timeline (Random Forest classification per epoch)
LC = [
  ("Agbogbloshie", [5.551,-0.229], 380, {"1990": "water", "2000": "bare", "2010": "bare", "2020": "bare"}),
  ("Old Fadama", [5.548,-0.217], 320, {"1990": "water", "2000": "built", "2010": "built", "2020": "built"}),
  ("Oblogo", [5.553,-0.309], 380, {"1990": "vegetation", "2000": "bare", "2010": "bare", "2020": "bare"}),
  ("Mallam", [5.577,-0.288], 330, {"1990": "bare", "2000": "bare", "2010": "built", "2020": "built"}),
  ("Kwashieman", [5.586,-0.266], 300, {"1990": "bare", "2000": "built", "2010": "built", "2020": "built"}),
  ("East Legon", [5.637,-0.160], 1500, {"1990": "vegetation", "2000": "vegetation", "2010": "built", "2020": "built"}),
  ("Ashaley Botwe", [5.666,-0.140], 1300, {"1990": "vegetation", "2000": "vegetation", "2010": "vegetation", "2020": "built"}),
  ("McCarthy Hill", [5.565,-0.302], 900, {"1990": "vegetation", "2000": "built", "2010": "built", "2020": "built"}),
  ("Accra Central", [5.550,-0.205], 1200, {"1990": "built", "2000": "built", "2010": "built", "2020": "built"}),
  ("Sakumono fringe", [5.618,-0.046], 700, {"1990": "water", "2000": "vegetation", "2010": "vegetation", "2020": "built"}),
]
lc = [feat({"type": "Polygon", "coordinates": [ring_circle(c, r)]}, {"name": n, "epochs": e}) for n, c, r, e in LC]
dump("landcover_timeline.geojson", fc(lc, note=SAMPLE_NOTE + " Real export covers every pixel.", source="Random Forest classification of Landsat/Sentinel-2 composites",
     classes=["water", "vegetation", "bare", "built"], accuracy=None))

# elevation grid (Copernicus GLO-30 sampled to a coarse grid) — sample from a simple terrain model
HILLS = [([5.565,-0.300],40,1600),([5.650,-0.188],28,1600),([5.640,-0.245],18,2200),([5.600,-0.165],12,2000)]
def dist(a, b):
    x = math.radians(b[1]-a[1]) * R * math.cos(math.radians(a[0])); y = math.radians(b[0]-a[0]) * R
    return math.hypot(x, y)
def dseg(p, a, b):
    ax, ay = math.radians(a[1]-p[1])*R*math.cos(math.radians(p[0])), math.radians(a[0]-p[0])*R
    bx, by = math.radians(b[1]-p[1])*R*math.cos(math.radians(p[0])), math.radians(b[0]-p[0])*R
    dx, dy = bx-ax, by-ay; L = dx*dx+dy*dy
    t = 0 if L == 0 else max(0, min(1, -(ax*dx+ay*dy)/L))
    return math.hypot(ax+t*dx, ay+t*dy)
def dline(p, pts): return min(dseg(p, pts[i], pts[i+1]) for i in range(len(pts)-1))
W, S, E, N, STEP = -0.45, 5.47, 0.10, 5.80, 0.0025
rows = []
lat = N
while lat >= S - 1e-9:
    row = []; lng = W
    while lng <= E + 1e-9:
        p = [lat, lng]; dc = dline(p, COAST) / 1000
        e = 3 + 4.6 * min(dc, 14) + max(0, dc - 14) * 3
        for c, h, s in HILLS: e += h * math.exp(-(dist(p, c) ** 2) / (2 * s * s))
        dw = min(dline(p, pts) for _, _, pts in RIVERS)
        e *= 1 - min(0.85, 0.85 * math.exp(-dw / 350)) * 0.55
        row.append(round(max(1, e), 1)); lng += STEP
    rows.append(row); lat -= STEP
dump("elevation_grid.json", {"note": SAMPLE_NOTE, "source": "Copernicus GLO-30 DEM (sample terrain model)", "west": W, "north": N, "step": STEP, "rows": rows})

dump("meta.json", {"dataVersion": "sample-2026-12", "sample": True, "generated": "2026-12-02",
                   "notice": "This version uses SAMPLE data layers for demonstration. Results are not real assessments."})
