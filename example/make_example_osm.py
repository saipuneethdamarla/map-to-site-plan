"""Writes example.osm: an invented place (Hypothetical Square), not real map data.
usage: python make_example_osm.py example.osm"""
import sys
from osgeo import osr

X0, Y0 = 30000.0, 30000.0               # south-west corner of the study rectangle, SVY21
s = osr.SpatialReference(); s.ImportFromEPSG(3414); s.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
d = osr.SpatialReference(); d.ImportFromEPSG(4326); d.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
tr = osr.CoordinateTransformation(s, d)
nodes, ways, nid, wid = [], [], [1000], [5000]

def node(x, y, tags=None):
    nid[0] += 1
    lon, lat, _ = tr.TransformPoint(X0 + x, Y0 + y)
    nodes.append((nid[0], lat, lon, tags or {}))
    return nid[0]

def way(pts, tags, closed=False):
    ids = [node(x, y) for x, y in pts]
    if closed: ids.append(ids[0])
    wid[0] += 1
    ways.append((wid[0], ids, tags))

def box(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]

way([(-200, 100), (600, 100)], {"highway": "secondary", "name": "Sample Avenue", "lanes": "4"})
way([(60, -200), (60, 600)], {"highway": "tertiary", "name": "Garden Street", "lanes": "2"})
way([(360, -200), (360, 600)], {"highway": "residential", "name": "Green Lane", "oneway": "yes", "lanes": "1"})
way(box(-200, -150, 600, -40), {"natural": "water", "name": "Sample River"}, True)
way(box(100, 180, 320, 380), {"leisure": "park", "name": "Central Green"}, True)
way(box(120, 330, 160, 365), {"leisure": "pitch", "sport": "tennis"}, True)
way([(100, 180), (210, 280), (320, 380)], {"highway": "footway", "surface": "paving_stones"})
way([(100, 380), (210, 280), (320, 180)], {"highway": "footway", "surface": "paving_stones"})
way(box(70, 110, 350, 170), {"highway": "pedestrian", "area": "yes", "surface": "paving_stones"}, True)
way([(-40, 145), (-40, 152)], {"highway": "steps"})
way([(50, 140), (70, 140)], {"highway": "footway", "footway": "crossing", "crossing": "traffic_signals"})
way(box(-90, 150, 40, 300), {"building": "public", "name": "Town Library", "height": "18", "start_date": "1998"}, True)
way(box(370, 150, 470, 330), {"building": "civic", "name": "Sample Hall", "building:levels": "4"}, True)
way(box(100, 0, 300, 85), {"building": "yes", "name": "Museum of Samples", "height": "12", "start_date": "2005"}, True)
way(box(-90, 0, 40, 80), {"building": "retail", "name": "Market Court", "building:levels": "3"}, True)
way(box(110, 395, 300, 470), {"building": "office", "name": "Civic Centre", "height": "25"}, True)
for p in [(130, 200), (180, 215), (240, 330), (290, 250), (150, 300), (275, 365)]: node(*p, {"natural": "tree"})
node(210, 280, {"historic": "memorial", "name": "Sample Monument"})
node(60, 140, {"highway": "traffic_signals"})
node(80, 90, {"highway": "bus_stop", "name": "Sample Stop"})

out = ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6" generator="make_example_osm.py">',
       '<note>Invented example data for illustration. Not from OpenStreetMap and not a real place.</note>']
esc = lambda v: v.replace("&", "&amp;").replace('"', "&quot;")
for i, lat, lon, t in nodes:
    out.append(f'<node id="{i}" lat="{lat:.7f}" lon="{lon:.7f}">' + "".join(f'<tag k="{k}" v="{esc(v)}"/>' for k, v in t.items()) + "</node>")
for i, ids, t in ways:
    out.append(f'<way id="{i}">' + "".join(f'<nd ref="{n}"/>' for n in ids) + "".join(f'<tag k="{k}" v="{esc(v)}"/>' for k, v in t.items()) + "</way>")
out.append("</osm>")
open(sys.argv[1], "w", encoding="utf-8").write("\n".join(out))
