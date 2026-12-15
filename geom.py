"""data.json (SVY21 OSM features) -> geom.json: painted regions, lines, labels and vehicle positions.
Regions are split into 'in' (inside the study rectangle) and 'out' (surrounding context)."""
import json, math
from osgeo import ogr

D = json.load(open("data.json"))
SITE = json.load(open("site.json", encoding="utf-8"))
R = D["rect"]
cx, cy = (R[0] + R[2]) / 2 + 10, (R[1] + R[3]) / 2
FR = [cx - 310, cy - 262, cx + 310, cy + 262]

def box(b):
    return ogr.CreateGeometryFromWkt("POLYGON((%f %f,%f %f,%f %f,%f %f,%f %f))" % (b[0], b[1], b[2], b[1], b[2], b[3], b[0], b[3], b[0], b[1]))
RECT, FRAME = box(R), box(FR)

def ring(pts):
    r = ogr.Geometry(ogr.wkbLinearRing)
    for x, y in pts: r.AddPoint_2D(x, y)
    r.CloseRings(); return r

def area_geom(f):
    parts = []
    for o in f["outer"]:
        if len(o) < 4: continue
        p = ogr.Geometry(ogr.wkbPolygon); p.AddGeometry(ring(o)); p = p.MakeValid()
        for h in f["inner"]:
            if len(h) < 4: continue
            q = ogr.Geometry(ogr.wkbPolygon); q.AddGeometry(ring(h)); q = q.MakeValid()
            if p.Intersects(q): p = p.Difference(q)
        parts.append(p)
    g = None
    for p in parts: g = p if g is None else g.Union(p)
    return g

def line_geom(pts):
    l = ogr.Geometry(ogr.wkbLineString)
    for x, y in pts: l.AddPoint_2D(x, y)
    return l

def union(gs):
    mp = ogr.Geometry(ogr.wkbMultiPolygon)
    for g in gs:
        for p in polys(g): mp.AddGeometry(p)
    return mp.UnionCascaded() if mp.GetGeometryCount() else mp

def polys(g):
    if g is None or g.IsEmpty(): return
    t = ogr.GT_Flatten(g.GetGeometryType())
    if t == ogr.wkbPolygon: yield g.Clone()
    elif t in (ogr.wkbMultiPolygon, ogr.wkbGeometryCollection):
        for i in range(g.GetGeometryCount()): yield from polys(g.GetGeometryRef(i))

def lines(g):
    if g is None or g.IsEmpty(): return
    t = ogr.GT_Flatten(g.GetGeometryType())
    if t == ogr.wkbLineString: yield [[round(v, 3) for v in g.GetPoint_2D(i)] for i in range(g.GetPointCount())]
    elif t in (ogr.wkbMultiLineString, ogr.wkbGeometryCollection):
        for i in range(g.GetGeometryCount()): yield from lines(g.GetGeometryRef(i))

def rings(g, tol=0.12):
    out = []
    for p in polys(g.SimplifyPreserveTopology(tol)):
        if p.GetArea() < 1.0: continue
        rs = []
        for i in range(p.GetGeometryCount()):
            r = p.GetGeometryRef(i)
            pts = [[round(v, 3) for v in r.GetPoint_2D(k)] for k in range(r.GetPointCount())]
            if len(pts) > 1 and pts[0] == pts[-1]: pts.pop()
            if len(pts) > 2: rs.append(pts)
        if rs: out.append(rs)
    return out

def split(g):
    g = g.Intersection(FRAME)
    return {"in": rings(g.Intersection(RECT)), "out": rings(g.Difference(RECT))}

def num(v):
    try: return float(str(v).split()[0].replace("m", ""))
    except Exception: return None

def below(t):
    return t.get("tunnel") not in (None, "no") or (num(t.get("layer")) or 0) < 0 or t.get("location") == "underground"

# ---------------------------------------------------------------- sort features
cats = {k: [] for k in ("water", "green", "pitch", "playground", "pedarea", "road", "cycle", "path", "building", "roof", "fountain")}
WIDTH = {"trunk": 14, "primary": 14, "secondary": 12, "tertiary": 9, "residential": 7, "living_street": 6, "service": 5,
         "unclassified": 7, "trunk_link": 5, "primary_link": 5, "secondary_link": 5, "tertiary_link": 5}
PATH = {"footway": 2.0, "path": 2.0, "steps": 2.0, "pedestrian": 4.0}
roads, buildings, rail, width_from = [], [], [], {"lanes": 0, "class": 0}
for f in D["features"]:
    t = f["tags"]
    if f["k"] == "area":
        g = area_geom(f)
        if g is None or g.IsEmpty() or not g.Intersects(FRAME): continue
        if t.get("building") and t.get("building") != "no":
            if below(t): continue
            cats["roof" if t["building"] == "roof" else "building"].append(g)
            buildings.append((t, g))
        elif below(t): continue
        elif t.get("amenity") == "fountain": cats["fountain"].append(g)
        elif t.get("natural") == "water": cats["water"].append(g)
        elif t.get("leisure") == "pitch": cats["pitch"].append(g)
        elif t.get("leisure") == "playground": cats["playground"].append(g)
        elif t.get("highway") in ("pedestrian", "footway"): cats["pedarea"].append(g)
        elif t.get("leisure") in ("park", "garden") or t.get("landuse") in ("grass", "meadow", "forest", "recreation_ground", "village_green"):
            cats["green"].append(g)
    elif f["k"] == "line":
        h = t.get("highway")
        g = line_geom(f["pts"])
        if not g.Intersects(FRAME): continue
        if t.get("railway") == "subway": rail.append((t, g)); continue
        if not h or below(t) or t.get("indoor") == "yes" or h in ("corridor", "raceway", "proposed", "construction"): continue
        if h in WIDTH:
            lanes = num(t.get("lanes"))
            w = lanes * 3.25 if lanes else WIDTH[h]
            width_from["lanes" if lanes else "class"] += 1
            cats["road"].append(g.Buffer(w / 2, 6))
            roads.append((t, g, w))
        elif h == "cycleway": cats["cycle"].append(g.Buffer(1.25, 6))
        elif h in PATH:
            cats["path"].append(g.Buffer(PATH[h] / 2, 6))
            if t.get("name"): roads.append((t, g, PATH[h]))

U = {k: union(v) for k, v in cats.items()}
for k in ("cycle", "path", "pedarea"): U[k] = U[k].Difference(U["road"])
U["path"] = U["path"].Difference(U["pedarea"])
regions = {k: split(v) for k, v in U.items()}

# separate outlines per building so party walls stay visible
bld = []
for t, g in buildings:
    s = split(g)
    bld.append({"roof": t.get("building") == "roof", "in": s["in"], "out": s["out"]})

# ---------------------------------------------------------------- labels
def mid_angle(pts):
    seg = [math.dist(a, b) for a, b in zip(pts, pts[1:])]
    total, half, run = sum(seg), sum(seg) / 2, 0
    for (a, b), l in zip(zip(pts, pts[1:]), seg):
        if run + l >= half and l > 0:
            k = (half - run) / l
            p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
            # direction over a 60 m window, so the text follows the street rather than one short segment
            def at(s):
                s, run2 = max(0, min(total, s)), 0
                for (c, d), m in zip(zip(pts, pts[1:]), seg):
                    if run2 + m >= s and m > 0:
                        q = (s - run2) / m
                        return [c[0] + (d[0] - c[0]) * q, c[1] + (d[1] - c[1]) * q]
                    run2 += m
                return pts[-1]
            u, v = at(half - 30), at(half + 30)
            ang = math.degrees(math.atan2(v[1] - u[1], v[0] - u[0]))
            if ang > 90: ang -= 180
            if ang < -90: ang += 180
            return p, ang, total
        run += l
    return None

inner_frame = box([FR[0] + 14, FR[1] + 8, FR[2] - 14, FR[3] - 8])
byname = {}
for t, g, w in roads:
    if t.get("name"):
        for l in lines(g.Intersection(inner_frame)):
            byname.setdefault(t["name"], []).append(l)
street_labels = []
for name, ls in byname.items():
    # join touching pieces end to end, then label the longest run
    ls = [list(l) for l in ls]
    joined = True
    while joined:
        joined = False
        for i in range(len(ls)):
            for j in range(len(ls)):
                if i != j and ls[i] and ls[j] and math.dist(ls[i][-1], ls[j][0]) < 0.5:
                    ls[i] += ls[j][1:]; ls[j] = []; joined = True
        ls = [l for l in ls if l]
    best = max(ls, key=lambda l: line_geom(l).Length())
    m = mid_angle(best)
    if m and m[2] > 45: street_labels.append({"s": name, "p": m[0], "rot": m[1], "len": m[2]})

named = {}
for t, g in buildings:
    n = t.get("name:en") or t.get("name")
    if not n: continue
    part = g.Intersection(FRAME)
    if part.IsEmpty() or part.GetArea() < 40: continue
    e = named.get(n)
    if not e or part.GetArea() > e["area"]:
        p = max(polys(part), key=lambda q: q.GetArea())
        env = p.GetEnvelope()
        h, lv = num(t.get("height")), num(t.get("building:levels"))
        edge = p.GetBoundary()
        c, inr = p.PointOnSurface(), 0.0
        for gx in range(int(env[0]), int(env[1]) + 1, 3):
            for gy in range(int(env[2]), int(env[3]) + 1, 3):
                q = ogr.Geometry(ogr.wkbPoint); q.AddPoint_2D(gx, gy)
                if p.Contains(q):
                    dist = q.Distance(edge)
                    if dist > inr: c, inr = q, dist
        named[n] = {"name": n, "p": [c.GetX(), c.GetY()], "area": part.GetArea(), "w": env[1] - env[0], "r": inr,
                    "height": h if h and h > 0 else None, "levels": int(lv) if lv and lv > 0 else None,
                    "inside": RECT.Intersects(c), "start": t.get("start_date")}

# ---------------------------------------------------------------- MRT lines, trees, points
mrt = []
for t, g in rail: mrt += list(lines(g.Intersection(FRAME)))
inpt = lambda p: FR[0] < p[0] < FR[2] and FR[1] < p[1] < FR[3]
trees = [f["p"] for f in D["features"] if f["k"] == "pt" and f["tags"].get("natural") == "tree" and inpt(f["p"])]
memorials = [{"p": f["p"], "s": f["tags"].get("name:en") or f["tags"].get("name")} for f in D["features"]
             if f["k"] == "pt" and f["tags"].get("historic") in ("memorial", "monument", "cannon") and inpt(f["p"])]
buses = [{"p": f["p"], "s": f["tags"].get("name")} for f in D["features"]
         if f["k"] == "pt" and f["tags"].get("highway") == "bus_stop" and inpt(f["p"])]

# ---------------------------------------------------------------- vehicles (scale figures, not observed)
def along(pts, s):
    for a, b in zip(pts, pts[1:]):
        m = math.dist(a, b)
        if s <= m and m > 0:
            u = ((b[0] - a[0]) / m, (b[1] - a[1]) / m)
            return [a[0] + u[0] * s, a[1] + u[1] * s], u
        s -= m
    return None

cars, taken, run = [], [], 25.0
allb = union([g for _, g in buildings])
for t, g, w in roads:
    if t.get("highway") not in ("primary", "secondary", "tertiary", "trunk"): continue
    for l in lines(g.Intersection(inner_frame)):
        if t.get("oneway") == "-1": l = l[::-1]
        L = line_geom(l).Length()
        while run < L:
            hit = along(l, run)
            if hit:
                p, u = hit
                if t.get("oneway") not in ("yes", "-1"):          # two-way: keep left
                    p = [p[0] - u[1] * w / 4, p[1] + u[0] * w / 4]
                elif (num(t.get("lanes")) or 1) > 1:              # first lane from the left kerb
                    off = w / 2 - 1.625
                    p = [p[0] - u[1] * off, p[1] + u[0] * off]
                pt = ogr.Geometry(ogr.wkbPoint); pt.AddPoint_2D(*p)
                if not allb.Intersects(pt.Buffer(3)) and all(math.dist(p, q) > 22 for q in taken):
                    taken.append(p)
                    cars.append({"p": [round(p[0], 3), round(p[1], 3)], "rot": round(math.degrees(math.atan2(u[1], u[0])) - 90, 2)})
            run += 85.0
        run -= L

mx, my = (R[0] + R[2]) / 2, (R[1] + R[3]) / 2
KB = [mx - 445, my - 420, mx + 445, my + 420]
KEY = box(KB)
kb, kw, kr = [], [], []
for f in D["features"]:
    pass
def keyplan():
    import xml.etree.ElementTree as ET
    out = {"box": KB, "buildings": [], "water": [], "roads": [], "green": []}
    bs, ws, gs = [], [], []
    for f in ALL["features"]:
        t = f["tags"]
        if f["k"] == "area":
            g = area_geom(f)
            if g is None or g.IsEmpty() or not g.Intersects(KEY) or below(t): continue
            if t.get("building") and t["building"] != "no": bs.append(g)
            elif t.get("natural") == "water": ws.append(g)
            elif t.get("leisure") in ("park", "garden", "pitch") or t.get("landuse") in ("grass", "meadow", "forest"): gs.append(g)
        elif f["k"] == "line" and t.get("highway") in WIDTH and t.get("highway") != "service" and not below(t):
            g = line_geom(f["pts"]).Intersection(KEY)
            out["roads"] += list(lines(g))
    for k, v in (("buildings", bs), ("water", ws), ("green", gs)):
        out[k] = rings(union(v).Intersection(KEY), 1.0)
    return out
ALL = json.load(open("data_wide.json"))
pad = next((area_geom(f) for f in D["features"] if f["k"] == "area" and f["tags"].get("name") == SITE.get("area_name")), None)
# ---------------------------------------------------------------- mapped detail: roof colours, domes, courts, woodland, crossings
roofs, domes, courts, woods, crossings, places = [], [], [], [], [], []
for f in D["features"]:
    t = f["tags"]
    if below(t): continue
    if f["k"] == "line":
        if t.get("footway") == "crossing":
            for l in lines(line_geom(f["pts"]).Intersection(FRAME)):
                crossings.append({"pts": l, "kind": t.get("crossing", "")})
        continue
    if f["k"] != "area": continue
    g = area_geom(f)
    if g is None or g.IsEmpty() or not g.Intersects(FRAME): continue
    if t.get("building") and t.get("building") != "no" and t.get("roof:colour", "").startswith("#"):
        roofs.append(dict(split(g), colour=t["roof:colour"]))
    if t.get("roof:shape") == "dome":
        p, e = g.Centroid(), g.GetEnvelope()
        domes.append({"p": [p.GetX(), p.GetY()], "r": min(e[1] - e[0], e[3] - e[2]) / 2})
    if t.get("landuse") == "forest": woods.append(split(g))
    if t.get("leisure") == "pitch":
        courts.append(dict(split(g), sport=t.get("sport", "")))
    name = {"cricket": "CRICKET", "tennis": "TENNIS COURTS", "multi": "SPORTS COURTS"}.get(t.get("sport")) if t.get("leisure") == "pitch" else None
    if t.get("amenity") == "fountain" and t.get("name"): name = t["name"].upper()
    if name:
        p = g.Centroid(); places.append({"s": name, "p": [p.GetX(), p.GetY()]})


# ---------------------------------------------------------------- more mapped detail: surfaces, steps, one-way arrows, bus lanes, bridges, entrances, signals
def offset(pts, d):
    out = []
    for i, p in enumerate(pts):
        a, b = pts[max(i - 1, 0)], pts[min(i + 1, len(pts) - 1)]
        m = math.dist(a, b) or 1.0
        out.append([p[0] - (b[1] - a[1]) / m * d, p[1] + (b[0] - a[0]) / m * d])
    return out
SURF = {"paving_stones": "paving", "paving_stones:30": "paving", "cobblestone": "cobble", "cobblestone:flattened": "cobble", "sett": "cobble"}
surf = {"paving": [], "cobble": []}
steps, oneway, buslanes, bridges, entrances, signals = [], [], [], [], [], []
lanemarks, fences, barriers = [], [], []
for f in D["features"]:
    t = f["tags"]
    if below(t) or t.get("indoor") == "yes": continue
    if f["k"] == "pt":
        if inpt(f["p"]):
            if t.get("entrance"): entrances.append(f["p"])
            if t.get("highway") == "traffic_signals": signals.append(f["p"])
            if t.get("barrier") in ("bollard", "gate", "lift_gate"): barriers.append({"p": f["p"], "k": t["barrier"]})
        continue
    if f["k"] == "area":
        k = SURF.get(t.get("surface"))
        if k and t.get("highway") in ("pedestrian", "footway"):
            g = area_geom(f)
            if g is not None and not g.IsEmpty() and g.Intersects(FRAME): surf[k].append(g)
        continue
    if t.get("barrier") == "fence":
        for l in lines(line_geom(f["pts"]).Intersection(FRAME)): fences.append(l)
        continue
    h = t.get("highway")
    if not h: continue
    g = line_geom(f["pts"])
    if not g.Intersects(FRAME): continue
    if h == "steps":
        for l in lines(g.Intersection(FRAME)):
            if len(l) < 2: continue
            L = line_geom(l).Length()
            s_ = 0.5
            while s_ < L:
                hit = along(l, s_)
                if hit:
                    p, u = hit
                    steps.append([[p[0] - u[1], p[1] + u[0]], [p[0] + u[1], p[1] - u[0]]])
                s_ += 1.0
        continue
    k = SURF.get(t.get("surface"))
    if k and h in PATH: surf[k].append(g.Buffer(PATH[h] / 2, 6))
    if h not in WIDTH: continue
    lanes = num(t.get("lanes"))
    w = lanes * 3.25 if lanes else WIDTH[h]
    pts = list(f["pts"])
    if t.get("oneway") == "-1": pts = pts[::-1]
    nl = int(lanes) if lanes else 0
    if nl >= 2 and h not in ("service", "residential", "living_street") and not t.get("bridge") and t.get("junction") != "roundabout":
        ow = t.get("oneway") in ("yes", "-1")
        offs = [-w / 2 + 3.25 * k for k in range(1, nl)] if ow else [3.25 * k for k in range(-(nl // 2) + 1, nl // 2) if k] + ([0.0] if nl % 2 == 0 else [])
        for off in offs:
            for l in lines(line_geom(pts).Intersection(FRAME)):
                if len(l) > 1:
                    q = line_geom(offset(l, off)).Intersection(inner_frame)
                    for qq in lines(q): lanemarks.append({"pts": qq, "solid": (not ow) and abs(off) < 0.01})
    if t.get("oneway") in ("yes", "-1") and t.get("junction") != "roundabout" and not t.get("bridge"):
        for l in lines(line_geom(pts).Intersection(inner_frame)):
            L = line_geom(l).Length(); s_ = 40.0
            while s_ < L:
                hit = along(l, s_)
                if hit: oneway.append({"p": hit[0], "rot": round(math.degrees(math.atan2(hit[1][1], hit[1][0])), 1)})
                s_ += 70.0
    if t.get("busway:left") == "lane" or str(t.get("lanes:bus", "")) not in ("", "0") and t.get("oneway") in ("yes", "-1"):
        for l in lines(line_geom(pts).Intersection(FRAME)):
            if len(l) > 1: buslanes.append(offset(l, w / 2 - 1.6))
    if t.get("bridge") not in (None, "no") and h in WIDTH:
        gg = g.Buffer(w / 2, 6).Intersection(FRAME)
        bridges.append({"rings": rings(gg, 1.0), "name": t.get("bridge:name") or t.get("name") or ""})
# indicative planting: trees on mapped park, garden and woodland ground only (assumed, not surveyed)
veg = U["green"].Difference(U["road"]).Difference(U["path"]).Difference(U["pedarea"]).Difference(U["pitch"]).Difference(U["water"])
veg = veg.Difference(allb.Buffer(2.5))
if pad: veg = veg.Difference(pad)
veg = veg.Buffer(-2.5).Intersection(box([FR[0] + 14, FR[1] + 8, FR[2] - 14, FR[3] - 8]))
planting = []
SP = 15.0
gx0, gy0 = int(FR[0] // SP) * SP, int(FR[1] // SP) * SP
for ix in range(int((FR[2] - FR[0]) // SP) + 2):
    for iy in range(int((FR[3] - FR[1]) // SP) + 2):
        h = (ix * 73856093 ^ iy * 19349663) & 0xffff
        p = [gx0 + ix * SP + (h % 100) / 100 * 7 - 3.5 + (SP / 2 if iy % 2 else 0), gy0 + iy * SP + ((h // 100) % 100) / 100 * 7 - 3.5]
        pt = ogr.Geometry(ogr.wkbPoint); pt.AddPoint_2D(*p)
        if veg.Contains(pt) and all(math.dist(p, q) > 7 for q in trees): planting.append([round(p[0], 2), round(p[1], 2), h % 3])
print("indicative planting", len(planting))
surf = {k: split(union(v).Intersection(FRAME)) if v else {"in": [], "out": []} for k, v in surf.items()}
print("detail: paving", len(surf["paving"]["in"]), "cobble", len(surf["cobble"]["in"]), "steps", len(steps), "oneway", len(oneway),
      "buslanes", len(buslanes), "lanemarks", len(lanemarks), "fences", len(fences), "barriers", len(barriers), "bridges", len(bridges), "entrances", len(entrances), "signals", len(signals))

json.dump({"rect": R, "frame": FR, "regions": regions, "buildings": bld, "streets": street_labels, "named": list(named.values()),
           "mrt": mrt, "trees": trees, "memorials": memorials, "buses": buses, "cars": cars,
           "roofs": roofs, "domes": domes, "courts": courts, "woods": woods, "crossings": crossings, "places": places,
           "surf": surf, "steps": steps, "oneway": oneway, "buslanes": buslanes, "bridges": bridges, "entrances": entrances, "signals": signals, "planting": planting, "lanemarks": lanemarks, "fences": fences, "barriers": barriers,
           "main_area": {"p": [pad.Centroid().GetX(), pad.Centroid().GetY()], "area": pad.GetArea()} if pad else None,
           "widthFrom": width_from, "keyplan": keyplan()}, open("geom.json", "w"))
print("streets", [s["s"] for s in street_labels])
print("named", [(n["name"], round(n["area"]), n["r"], n["height"], n["levels"]) for n in named.values()])
print("trees", len(trees), "memorials", [m["s"] for m in memorials], "buses", [b["s"] for b in buses], "cars", len(cars), width_from)
print("main area", pad and round(pad.GetArea()))
