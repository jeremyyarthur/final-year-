"""
AsaaseCheck — accuracy assessment for Chapter 4 (Chapter 3, Section 3.10)
-------------------------------------------------------------------------
Flood model (test-set predictions exported by gee/flood_susceptibility.js):
    python tools/accuracy.py flood exports/asaasecheck_test_predictions.csv

Land-cover maps (validation points after the team fills in the "reference" column
in Google Earth Pro; classes 0 water, 1 vegetation, 2 bare, 3 built):
    python tools/accuracy.py landcover exports/asaasecheck_validation_points_2020.csv

Prints AUC, confusion matrix, accuracy, precision/recall (user's/producer's accuracy)
and kappa (Fawcett, 2006; Cohen, 1960; Congalton, 1991; Olofsson et al., 2014).
"""
import csv, sys

def confusion(actual, predicted, classes):
    m = {a: {p: 0 for p in classes} for a in classes}
    for a, p in zip(actual, predicted):
        m[a][p] += 1
    return m

def report_matrix(m, classes, names):
    n = sum(m[a][p] for a in classes for p in classes)
    correct = sum(m[c][c] for c in classes)
    oa = correct / n
    pe = sum(sum(m[c][p] for p in classes) * sum(m[a][c] for a in classes) for c in classes) / (n * n)
    kappa = (oa - pe) / (1 - pe) if pe < 1 else 0
    w = max(len(x) for x in names.values()) + 2
    print("\nConfusion matrix (rows = reference/actual, columns = map/predicted)")
    print(" " * w + "".join(f"{names[c]:>{w}}" for c in classes))
    for a in classes:
        print(f"{names[a]:<{w}}" + "".join(f"{m[a][p]:>{w}}" for p in classes))
    print(f"\nOverall accuracy: {oa:.3f}   Kappa: {kappa:.3f}   (n = {n})")
    for c in classes:
        col = sum(m[a][c] for a in classes); row = sum(m[c][p] for p in classes)
        ua = m[c][c] / col if col else float("nan")   # precision / user's accuracy
        pa = m[c][c] / row if row else float("nan")   # recall / producer's accuracy
        print(f"  {names[c]:<12} precision (user's) {ua:.3f}   recall (producer's) {pa:.3f}")

def auc(labels, scores):
    # Probability that a random flooded point scores higher than a random dry point (Mann–Whitney)
    pos = [s for l, s in zip(labels, scores) if l == 1]; neg = [s for l, s in zip(labels, scores) if l == 0]
    if not pos or not neg: return float("nan")
    wins = sum(1.0 if p > q else 0.5 if p == q else 0.0 for p in pos for q in neg)
    return wins / (len(pos) * len(neg))

def flood(path):
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    y = [int(float(r["flood"])) for r in rows]; s = [float(r["prob"]) for r in rows]
    pred = [1 if v >= 0.5 else 0 for v in s]
    print(f"Flood model — {len(rows)} test points")
    print(f"AUC: {auc(y, s):.3f}   (0.7–0.8 good, 0.8–0.9 very good, >0.9 excellent)")
    report_matrix(confusion(y, pred, [0, 1]), [0, 1], {0: "not flooded", 1: "flooded"})

def landcover(path):
    names = {0: "water", 1: "vegetation", 2: "bare", 3: "built"}
    rows = [r for r in csv.DictReader(open(path, encoding="utf-8")) if r.get("reference", "").strip() != ""]
    if not rows:
        sys.exit("No labelled rows: fill in the 'reference' column (0-3) first.")
    ref = [int(float(r["reference"])) for r in rows]; mp = [int(float(r["map_class"])) for r in rows]
    print(f"Land-cover map {rows[0].get('year', '')} — {len(rows)} labelled reference points")
    report_matrix(confusion(ref, mp, [0, 1, 2, 3]), [0, 1, 2, 3], names)

if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("flood", "landcover"):
        sys.exit(__doc__)
    {"flood": flood, "landcover": landcover}[sys.argv[1]](sys.argv[2])
