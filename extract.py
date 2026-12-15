"""Read a saved OpenStreetMap download into one JSON file in SVY21 (EPSG:3414).
Read-only on every input. usage: python extract.py <osm> <site.json> <out.json> [pad_m]"""
import sys, json, collections, xml.etree.ElementTree as ET
from osgeo import ogr, osr

osm_path, site_path, out_path = sys.argv[1:4]
RECT = json.load(open(site_path, encoding="utf-8"))["rect"]
PAD = float(sys.argv[4]) if len(sys.argv) > 4 else 120.0

s = osr.SpatialReference(); s.ImportFromEPSG(4326); s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
d = osr.SpatialReference(); d.ImportFromEPSG(3414); d.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
tr = osr.CoordinateTransformation(s, d)

nodes, ntags, ways, rels = {}, {}, {}, []
ll = []
for _, el in ET.iterparse(osm_path, events=("end",)):
    if el.tag == "node":
        lon, lat = float(el.get("lon")), float(el.get("lat"))
        nodes[el.get("id")] = (lon, lat)
        t = {c.get("k"): c.get("v") for c in el.findall("tag")}
        if t: ntags[el.get("id")] = t
    elif el.tag == "way":
        ways[el.get("id")] = ([n.get("ref") for n in el.findall("nd")], {c.get("k"): c.get("v") for c in el.findall("tag")})
    elif el.tag == "relation":
        rels.append((el.get("id"), [(m.get("type"), m.get("ref"), m.get("role")) for m in el.findall("member")],
                     {c.get("k"): c.get("v") for c in el.findall("tag")}))
    else:
        continue
    el.clear()

xy = {}
def P(n):
    if n not in xy:
        x, y, _ = tr.TransformPoint(*nodes[n]); xy[n] = (round(x, 3), round(y, 3))
    return xy[n]

def near(pts, pad=PAD):
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    return pts and not (max(xs) < RECT[0]-pad or min(xs) > RECT[2]+pad or max(ys) < RECT[1]-pad or min(ys) > RECT[3]+pad)

def join(ids):
    """join member ways into closed rings"""
    segs = [list(ways[i][0]) for i in ids if i in ways]
    rings, broken = [], 0
    while segs:
        r = segs.pop()
        while r[0] != r[-1]:
            for k, q in enumerate(segs):
                if q[0] == r[-1]: r += q[1:]
                elif q[-1] == r[-1]: r += q[::-1][1:]
                elif q[-1] == r[0]: r = q[:-1] + r
                elif q[0] == r[0]: r = q[::-1][:-1] + r
                else: continue
                segs.pop(k); break
            else:
                broken += 1; break
        if r[0] == r[-1] and len(r) > 3: rings.append(r)
    return rings, broken

feats = []
used_in_area = set()
for rid, mem, t in rels:
    if t.get("type") != "multipolygon": continue
    outer, b1 = join([m for ty, m, ro in mem if ty == "way" and ro != "inner"])
    inner, b2 = join([m for ty, m, ro in mem if ty == "way" and ro == "inner"])
    rings = [[P(n) for n in r if n in nodes] for r in outer]
    holes = [[P(n) for n in r if n in nodes] for r in inner]
    if any(near(r) for r in rings):
        feats.append({"id": "r" + rid, "k": "area", "tags": t, "outer": rings, "inner": holes, "broken": b1 + b2})
for wid, (nd, t) in ways.items():
    if not t: continue
    pts = [P(n) for n in nd if n in nodes]
    if not near(pts): continue
    closed = len(nd) > 3 and nd[0] == nd[-1]
    area = closed and t.get("area") != "no" and not ("highway" in t and t.get("area") != "yes") and "barrier" not in t
    if area: feats.append({"id": "w" + wid, "k": "area", "tags": t, "outer": [pts], "inner": [], "broken": 0})
    else: feats.append({"id": "w" + wid, "k": "line", "tags": t, "pts": pts})
for nid, t in ntags.items():
    if near([P(nid)], 0): feats.append({"id": "n" + nid, "k": "pt", "tags": t, "p": P(nid)})

# data coverage of the download
allx = [tr.TransformPoint(*v)[:2] for v in nodes.values()]
cover = [min(p[0] for p in allx), min(p[1] for p in allx), max(p[0] for p in allx), max(p[1] for p in allx)]

json.dump({"rect": RECT, "features": feats, "cover": cover}, open(out_path, "w"))

# summary
print("data coverage", [round(v) for v in cover], "rect", [round(v) for v in RECT])
print("features", len(feats), "broken relations", sum(f.get("broken", 0) for f in feats))
for key in ("building", "highway", "leisure", "landuse", "natural", "amenity", "railway", "barrier", "man_made", "historic", "tourism", "water", "waterway"):
    c = collections.Counter((f["k"], f["tags"][key]) for f in feats if key in f["tags"])
    if c: print(key, dict(c.most_common(14)))
