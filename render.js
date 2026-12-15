// geom.json + site.json -> site plan sheet (A1, 1:1000) as DXF and SVG, in the Street Atlas Sections style.
// Model space is SVY21 metres, so 1 unit = 1 m on the ground = 1 mm on the printed sheet.
const fs = require("fs");
const APP = process.argv[2] || __dirname;           // dxf.js and plansymbols.js sit beside this script
const DXF = require(APP + "/dxf.js");
const PLAN = require(APP + "/plansymbols.js");
const G = JSON.parse(fs.readFileSync("geom.json", "utf8"));
const SITE = JSON.parse(fs.readFileSync("site.json", "utf8"));
const ID = SITE.id;
const R = G.rect, FR = G.frame;

const C = {                                   // house palette, from app/streetsection.js
  ink: [66, 71, 77], grey: [108, 113, 119], light: [205, 207, 210], white: [255, 255, 255],
  ped: [69, 97, 166], pedPlan: [242, 228, 204], green: [143, 208, 188], greenPlan: [218, 237, 213],
  roadPlan: [211, 214, 216], cyclePlan: [238, 208, 190], waterPlan: [196, 222, 238], water: [120, 170, 205],
  massPlan: [202, 204, 206], mass: [226, 227, 224], red: [200, 40, 30], site: [185, 70, 30], ground: [247, 246, 243],
  pitch: [203, 230, 196], play: [238, 208, 190], rail: [125, 112, 150], tree: [65, 110, 50],
};
const fade = (c) => c.map((v) => Math.round(v + (255 - v) * 0.55));

const layers = [
  ["A-BUILDING", [35, 35, 35], 25], ["A-HATCH", [190, 190, 190], 5], ["A-DIM", [45, 45, 45], 13],
  ["A-TEXT", [20, 20, 20], 18], ["A-TEXT-G", [108, 113, 119], 13], ["A-TITLE", [66, 71, 77], 25],
  ["A-BOUNDARY", [185, 70, 30], 90], ["R-MARK", [120, 124, 132], 22], ["A-ROOF", [105, 100, 95], 9], ["L-SPORT", [85, 130, 95], 18], ["P-PAVE", [170, 150, 120], 9], ["A-STRUCT", [80, 82, 88], 13], ["R-ROAD", [110, 112, 118], 13],
  ["R-RAIL", [125, 112, 150], 25], ["P-SIDEWALK", [180, 162, 130], 9], ["P-CYCLE", [150, 80, 60], 13],
  ["L-GREEN", [85, 125, 60], 13], ["L-TREE", [65, 110, 50], 13], ["L-WATER", [70, 120, 160], 18],
  ["U-FURNITURE", [80, 70, 55], 18], ["A-KEYPLAN", [108, 113, 119], 9], ["A-BOUNDARY-KEY", [185, 70, 30], 60], ["V-VEHICLE", [75, 75, 80], 13], ["V-HUMAN", [105, 100, 95], 9],
];
["A-BUILDING", "R-ROAD", "P-SIDEWALK", "P-CYCLE", "L-GREEN", "L-WATER", "R-MARK", "A-ROOF", "L-SPORT", "P-PAVE", "A-STRUCT", "L-TREE", "U-FURNITURE"].forEach((n) => {
  const l = layers.find((x) => x[0] === n);
  layers.push([n + "-CTX", fade(l[1]), Math.min(l[2], 13)]);
});

const dr = { layers: layers.map(([name, rgb, lw]) => ({ name, rgb, lw })), blocks: {}, entities: [],
  dimStyle: { txt: 2.4, asz: 2.2, exo: 1, exe: 1.2, gap: 1 } };
const E = dr.entities;

// sheet: A1 841 x 594 mm
const X0 = FR[0] - 14, Y1 = FR[3] + 56;
const sx = (mm) => X0 + mm, sy = (mm) => Y1 - mm;
dr.extents = [X0, Y1 - 594, X0 + 841, Y1];

const fill = (layer, rings, color) => E.push({ t: "fill", layer, rings, color });
const poly = (layer, pts, closed, color, extra) => E.push(Object.assign({ t: "poly", layer, pts, closed: !!closed }, color ? { color } : {}, extra));
const text = (layer, p, h, s, align, rot, bold, color) => E.push({ t: "text", layer, p, h, s: String(s), align: align || "c", rot: rot || 0, bold: !!bold, ...(color ? { color } : {}) });
const rect = (layer, x0, y0, x1, y1, color, line) => {
  const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  if (color) fill(layer || "A-HATCH", [pts], color);
  if (layer) poly(layer, pts, true, line);
};

// ------------------------------------------------------------------ map
rect(null, FR[0], FR[1], FR[2], FR[3], fade(C.ground));
fill("A-HATCH", [[[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]]], C.ground);

function dots(layer, rings, step, color) {   // house planting hatch: a dot grid inside the region
  const all = rings.flat(), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const inside = (x, y) => {
    let n = false;
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) n = !n;
    }
    return n;
  };
  for (let y = Math.ceil(Math.min(...ys) / step) * step; y < Math.max(...ys); y += step)
    for (let x = Math.ceil(Math.min(...xs) / step) * step; x < Math.max(...xs); x += step)
      if (inside(x, y) && inside(x + 0.6, y) && inside(x - 0.6, y)) E.push({ t: "circle", layer, c: [x, y], r: 0.28, color });
}
const STYLE = [   // region, layer, fill, outline, painted in this order
  ["water", "L-WATER", C.waterPlan, [150, 188, 214]], ["green", "L-GREEN", C.greenPlan, [170, 200, 165]],
  ["pitch", "L-GREEN", C.pitch, [130, 172, 122]], ["playground", "P-CYCLE", C.play, [190, 140, 115]],
  ["pedarea", "P-SIDEWALK", C.pedPlan, [205, 188, 156]], ["road", "R-ROAD", [199, 202, 205], [140, 144, 150]],
  ["cycle", "P-CYCLE", C.cyclePlan, [205, 150, 125]], ["path", "P-SIDEWALK", C.pedPlan, [215, 198, 168]],
  ["fountain", "L-WATER", C.water, [90, 140, 180]],
];
for (const [key, layer, color, line] of STYLE) {
  for (const s of ["out", "in"]) {
    const L = s === "out" ? layer.replace(/$/, "-CTX") : layer, k = s === "out" ? fade : (c) => c;
    for (const rings of G.regions[key][s]) {
      fill(L, rings, k(color));
      rings.forEach((r) => poly(L, r, true, k(line), { hair: true }));
      if (key === "green" && s === "in") dots("L-GREEN", rings, 4, [160, 196, 150]);
    }
  }
}
// ------------------------------------------------------------------ mapped courts and woodland
const COURT = { cricket: [[234, 222, 196], [196, 178, 140]], tennis: [[170, 208, 182], [80, 126, 96]], multi: [[206, 210, 214], [110, 118, 128]] };
function mapped(list, layer, color, line) {
  for (const f of list) for (const side of ["out", "in"]) {
    const L = side === "out" ? layer + "-CTX" : layer, k = side === "out" ? fade : (c) => c;
    for (const rings of f[side]) { fill(L, rings, k(color)); rings.forEach((r) => poly(L, r, true, k(line), { hair: true })); }
  }
}
mapped(G.woods, "L-GREEN", [186, 214, 178], [120, 160, 110]);
for (const f of G.courts) if (COURT[f.sport]) mapped([f], "L-SPORT", ...COURT[f.sport]);
const inside = (p) => p[0] > R[0] && p[0] < R[2] && p[1] > R[1] && p[1] < R[3];
// buildings
for (const b of G.buildings) for (const s of ["out", "in"]) {
  const L = s === "out" ? "A-BUILDING-CTX" : "A-BUILDING", k = s === "out" ? fade : (c) => c;
  for (const rings of b[s]) {
    fill(L, rings, k(b.roof ? [222, 223, 224] : C.massPlan));
    rings.forEach((r) => poly(L, r, true, k(b.roof ? [130, 130, 134] : [70, 72, 76]), b.roof ? { dashed: true } : {}));
  }
}

// ------------------------------------------------------------------ symbols
function symbol(name, layer, x, y, scale, rot, ctx) {
  const s = PLAN.symbol(name), block = "SS_PLAN_" + name.toUpperCase() + (ctx ? "_CTX" : ""), k = ctx ? fade : (c) => c;
  if (!dr.blocks[block]) {
    const fills = s.polys.map((q) => ({ t: "fill", layer: "0", rings: q.rings, color: k(q.c) }));
    const lines = s.edges.map((e) => ({ t: "poly", layer: "0", pts: e, closed: true, color: k(s.edge), hair: true }));
    dr.blocks[block] = s.under ? lines.concat(fills) : fills.concat(lines);
  }
  E.push({ t: "insert", layer, name: block, p: [x, y], sx: scale, sy: scale, rot });
}
// roof colours and domes as mapped
const soft = (hex) => [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.3 + 255 * 0.7));
for (const f of G.roofs) mapped([f], "A-ROOF", soft(f.colour), [120, 108, 96]);
for (const d of G.domes) {
  const out = !inside(d.p), L = out ? "A-ROOF-CTX" : "A-ROOF", k = out ? fade : (c) => c;
  for (const m of [1, 0.25]) E.push({ t: "circle", layer: L, c: d.p, r: d.r * m, color: k([80, 118, 108]) });
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; poly(L, [0.25, 1].map((m) => [d.p[0] + d.r * m * Math.cos(a), d.p[1] + d.r * m * Math.sin(a)]), false, k([110, 148, 138]), { hair: true }); }
}
// pedestrian crossings on the mapped lines; stripe and width sizes are assumed (C)
for (const x of G.crossings) for (let i = 1; i < x.pts.length; i++) {
  const a = x.pts[i - 1], b = x.pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 0.5) continue;
  const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = [-u[1] * 1.5, u[0] * 1.5], L = inside(a) ? "R-MARK" : "R-MARK-CTX";
  const at = (t, m) => [a[0] + u[0] * t + n[0] * m, a[1] + u[1] * t + n[1] * m], signals = x.kind === "traffic_signals";
  for (let t = 0; t + 0.6 <= len; t += 1.2) {
    if (signals) for (const m of [1, -1]) poly(L, [at(t, m), at(t + 0.6, m)], false, [255, 255, 255], {});
    else { const q = [at(t, 1), at(t + 0.6, 1), at(t + 0.6, -1), at(t, -1)]; fill(L, [q], [255, 255, 255]); poly(L, q, true, [150, 154, 160], { hair: true }); }
  }
}
// more mapped detail: surface texture, steps, one-way arrows, bus lanes, bridges, entrances, signal heads
for (const rings of G.surf.paving.in) dots("P-PAVE", rings, 3, [196, 178, 146]);
for (const rings of G.surf.cobble.in) dots("P-PAVE", rings, 1.6, [180, 160, 128]);
for (const s of G.steps) poly(inside(s[0]) ? "P-PAVE" : "P-PAVE-CTX", s, false, inside(s[0]) ? [140, 125, 100] : fade([140, 125, 100]), { hair: true });
for (const m of G.lanemarks) poly(m.pts.some(inside) ? "R-MARK" : "R-MARK-CTX", m.pts, false, m.pts.some(inside) ? [250, 250, 250] : fade([250, 250, 250]), m.solid ? {} : { dashed: true });
for (const l of G.fences) poly(l.some(inside) ? "A-STRUCT" : "A-STRUCT-CTX", l, false, l.some(inside) ? [90, 90, 96] : fade([90, 90, 96]), { dashed: true });
for (const b of G.barriers) {
  const L = inside(b.p) ? "A-STRUCT" : "A-STRUCT-CTX", k = inside(b.p) ? (c) => c : fade;
  if (b.k === "bollard") E.push({ t: "circle", layer: L, c: b.p, r: 0.5, color: k([60, 60, 64]) });
  else poly(L, [[b.p[0] - 1.2, b.p[1]], [b.p[0] + 1.2, b.p[1]]], false, k(C.red), {});
}
for (const a of G.oneway) {
  const r = (a.rot * Math.PI) / 180, u = [Math.cos(r), Math.sin(r)], n = [-u[1], u[0]], L = inside(a.p) ? "R-MARK" : "R-MARK-CTX", k = inside(a.p) ? (c) => c : fade;
  const at = (t, m) => [a.p[0] + u[0] * t + n[0] * m, a.p[1] + u[1] * t + n[1] * m];
  poly(L, [at(-2.5, 0), at(2.5, 0)], false, k([100, 104, 110]), {});
  poly(L, [at(1.1, 1.1), at(2.5, 0), at(1.1, -1.1)], false, k([100, 104, 110]), {});
}
for (const l of G.buslanes) poly(l.some(inside) ? "R-MARK" : "R-MARK-CTX", l, false, l.some(inside) ? [200, 70, 60] : fade([200, 70, 60]), { dashed: true });
for (const b of G.bridges) for (const r of b.rings) for (const q of r) poly(inside(q[0]) ? "A-STRUCT" : "A-STRUCT-CTX", q, true, inside(q[0]) ? [80, 82, 88] : fade([80, 82, 88]), {});
for (const p of G.entrances) { const L = inside(p) ? "A-STRUCT" : "A-STRUCT-CTX"; fill(L, [[[p[0] - 0.8, p[1] - 0.8], [p[0] + 0.8, p[1] - 0.8], [p[0] + 0.8, p[1] + 0.8], [p[0] - 0.8, p[1] + 0.8]]], C.red); }
for (const p of G.signals) { const L = inside(p) ? "U-FURNITURE" : "U-FURNITURE-CTX"; E.push({ t: "circle", layer: L, c: p, r: 1.1, color: inside(p) ? [60, 60, 64] : fade([60, 60, 64]) }); E.push({ t: "circle", layer: L, c: p, r: 0.4, color: inside(p) ? [60, 60, 64] : fade([60, 60, 64]) }); }
const CARS = ["vehback_sedan", "vehback_sedan", "vehback_suv", "vehback_sedan", "vehfront_van"];
G.cars.forEach((c, i) => {
  const name = i % 11 === 5 ? "vehfront_bus" : CARS[i % CARS.length];
  symbol(name, "V-VEHICLE", c.p[0], c.p[1], 1, (c.rot + (PLAN.HEADING[name] || 0)) % 360);
});
G.trees.forEach((p) => symbol("veg_tembusu", inside(p) ? "L-TREE" : "L-TREE-CTX", p[0], p[1], 3, Math.round(p[0] * 37 + p[1] * 11) % 360, !inside(p)));

// ------------------------------------------------------------------ labels on the map
const inR = (p) => p[0] > R[0] && p[0] < R[2] && p[1] > R[1] && p[1] < R[3];
const width = (s, h) => s.length * h * (s === s.toUpperCase() ? 0.98 : 0.8);
const boxes = [];                                          // placed labels, to keep them from colliding
const boxOf = (p, h, s, rot) => {
  const a = (rot * Math.PI) / 180, w = width(s, h), c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a));
  const bw = w * c + h * 1.6 * n, bh = w * n + h * 1.6 * c;
  return [p[0] - bw / 2, p[1] - bh / 2, p[0] + bw / 2, p[1] + bh / 2];
};
const free = (b) => boxes.every((q) => b[2] < q[0] || b[0] > q[2] || b[3] < q[1] || b[1] > q[3]);
const claim = (p, h, s, rot) => boxes.push(boxOf(p, h, s, rot || 0));
const named = [];                                          // names that tree crowns must not cover
function label(layer, p, h, s, rot, bold, color) { text(layer, p, h, s, "c", rot, bold, color); claim(p, h, s, rot); named.push({ p, h, a: ((rot || 0) * Math.PI) / 180, w: width(s, h) }); }

// study-area boundary and its two dimensions
poly("A-BOUNDARY", [[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]], true);
E.push({ t: "dim", layer: "A-DIM", p1: [R[0], R[3]], p2: [R[2], R[3]], at: R[3] + 12, vertical: false, post: " m (B)", factor: 1, decimals: 2 });
E.push({ t: "dim", layer: "A-DIM", p1: [R[0], R[1]], p2: [R[0], R[3]], at: R[0] - 12, vertical: true, post: " m (B)", factor: 1, decimals: 2 });
claim([(R[0] + R[2]) / 2, R[3] + 15], 2.4, "411.60 m (B)", 0);
claim([R[0] - 15, (R[1] + R[3]) / 2], 2.4, "414.00 m (B)", 90);

[[R[0], R[1], R[2], R[1]], [R[0], R[3], R[2], R[3]], [R[0], R[1], R[0], R[3]], [R[2], R[1], R[2], R[3]]]
  .forEach(([a, b, c, d]) => boxes.push([a - 0.8, b - 0.8, c + 0.8, d + 0.8]));

boxes.push([R[0] - 16, R[1], R[0] - 10, R[3]], [R[0], R[3] + 10, R[2], R[3] + 17]);

// the named open area from site.json
if (G.main_area && SITE.area_label) {
  label("A-TITLE", [FR[0] + 340, FR[1] + 163], 6.5, SITE.area_label, 0, true);
  label("A-TEXT-G", [FR[0] + 340, FR[1] + 154], 2.4, `open field, about ${(G.main_area.area / 10000).toFixed(1)} ha as mapped (B)`, 0);
}
(SITE.labels || []).map((l) => [l.text, l.at, l.bold ? "A-TITLE" : "A-TEXT-G", l.height || 3, l.water ? [70, 120, 160] : (l.bold ? C.ink : C.grey)])
  .forEach(([s, p, l, h, c]) => { if (p[0] > FR[0] && p[0] < FR[2] && p[1] > FR[1] && p[1] < FR[3]) label(l, p, h, s, 0, true, c); });

G.places.filter((q) => q.p[0] > FR[0] + 20 && q.p[0] < FR[2] - 20 && q.p[1] > FR[1] + 8 && q.p[1] < FR[3] - 8)
  .forEach((q) => { if (free(boxOf(q.p, 2.2, q.s, 0))) label("A-TEXT", q.p, 2.2, q.s, 0, true); });
// building names: inside the footprint when they fit, otherwise a number with a key
const key = [];
const split2 = (s) => {
  const w = s.split(" "); if (w.length < 2) return [s];
  let best = [s];
  for (let i = 1; i < w.length; i++) { const t = [w.slice(0, i).join(" "), w.slice(i).join(" ")]; if (Math.max(...t.map((x) => x.length)) < Math.max(...best.map((x) => x.length))) best = t; }
  return best;
};
const heightText = (b) => (b.height > 1 ? `${b.height} m` : b.levels ? `${b.levels} storeys` : "");
const yearOf = (b) => ((b.start || "").match(/\d{4}/) || [""])[0];
G.named.filter((b) => b.p[0] > FR[0] + 6 && b.p[0] < FR[2] - 6 && b.p[1] > FR[1] + 6 && b.p[1] < FR[3] - 6)
  .sort((a, b) => b.area - a.area).forEach((b) => {
    const inside = b.inside, h = 2.2, col = inside ? null : C.grey;
    let done = false;
    for (const lines of [[b.name], split2(b.name)]) {
      const w = Math.max(...lines.map((s) => width(s, h))) * 0.82;   // bold mixed case runs a little narrow of the estimate
      if (w > Math.max(2.1 * b.r, Math.min(b.w * 0.75, b.r * 3.4))) continue;
      const rows = lines.concat(inside && heightText(b) ? [heightText(b) + " (B)"] : []);
      const top = b.p[1] + ((rows.length - 1) * 3.4) / 2;
      const bx = [b.p[0] - w / 2, top - (rows.length - 1) * 3.4 - 1.6, b.p[0] + w / 2, top + 1.6];
      if (!free(bx)) continue;
      rows.forEach((s, i) => text(i < lines.length ? "A-TEXT" : "A-TEXT-G", [b.p[0], top - i * 3.4], i < lines.length ? h : 1.9, s, "c", 0, i < lines.length, col));
      boxes.push(bx); done = true; break;
    }
    if (!done) {
      let p = null;
      for (const [dx, dy] of [[0, 0], [0, 6], [0, -6], [7, 0], [-7, 0], [8, 8], [-8, -8]]) {
        const q = [b.p[0] + dx, b.p[1] + dy];
        if (free([q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3])) { p = q; break; }
      }
      p = p || b.p;
      key.push({ name: b.name, h: heightText(b) + (yearOf(b) ? (heightText(b) ? ", " : "") + "built " + yearOf(b) : ""), p });
      E.push({ t: "fill", layer: "A-TEXT", rings: [circlePts(p, 2.8)], color: C.white });
      E.push({ t: "circle", layer: "A-TEXT", c: p, r: 2.8 });
      text("A-TEXT", p, 2.1, key.length, "c", 0, true);
      boxes.push([p[0] - 3, p[1] - 3, p[0] + 3, p[1] + 3]);
    }
  });
function circlePts(p, r) { return Array.from({ length: 24 }, (_, i) => [p[0] + r * Math.cos((i * Math.PI) / 12), p[1] + r * Math.sin((i * Math.PI) / 12)]); }

// memorials and bus stops as mapped
G.memorials.forEach((m, i) => {
  const [x, y] = m.p;
  fill("U-FURNITURE", [[[x, y + 2.2], [x + 2.2, y], [x, y - 2.2], [x - 2.2, y]]], [80, 70, 55]);
});
G.buses.forEach((b) => { const [x, y] = b.p; rect("U-FURNITURE", x - 2.4, y - 2.4, x + 2.4, y + 2.4, C.white); text("U-FURNITURE", [x, y], 2.4, "B", "c", 0, true); claim(b.p, 3, "B", 0); });

// shops, cafes and other named points as mapped; small names, placed only where free
G.pois.filter((q) => inR(q.p)).forEach((q) => {
  const h = 1.5, s = q.s.length > 22 ? q.s.slice(0, 21) + "." : q.s;
  const p = [q.p[0] + 1.4 + width(s, h) / 2, q.p[1]], bx = boxOf(p, h, s, 0);
  E.push({ t: "circle", layer: "U-FURNITURE", c: q.p, r: 0.55, color: [150, 70, 50] });
  if (free(bx)) { text("A-TEXT-G", p, h, s, "c", 0, false); boxes.push(bx); }
});

// street names along their centre lines
G.streets.forEach((s) => {
  let p = s.p, ok = false;
  const a = (s.rot * Math.PI) / 180, h = 2.3, name = s.s.toUpperCase();
  for (const off of [0, 40, -40, 75, -75, 110, -110]) {
    if (Math.abs(off) > s.len / 2) continue;
    const q = [s.p[0] + Math.cos(a) * off, s.p[1] + Math.sin(a) * off];
    if (q[0] > FR[0] + 20 && q[0] < FR[2] - 20 && q[1] > FR[1] + 8 && q[1] < FR[3] - 8 && free(boxOf(q, h, name, s.rot))) { p = q; ok = true; break; }
  }
  if (ok) label("A-TEXT", p, h, name, s.rot, false, inR(p) ? C.ink : C.grey);
});

poly("A-TITLE", [[FR[0], FR[1]], [FR[2], FR[1]], [FR[2], FR[3]], [FR[0], FR[3]]], true);

// ------------------------------------------------------------------ title
text("A-TITLE", [sx(14), sy(19)], 9, SITE.title, "l", 0, true);
text("A-TEXT-G", [sx(14), sy(32)], 3.2, "DRAWING 01 - SITE PLAN  ·  ALL DIMENSIONS IN M  ·  1:1000 AT A1 841 x 594 mm  ·  SVY21 (EPSG:3414)", "l");
text("A-TITLE", [sx(14), sy(47)], 4.6, "DRAWING 01 - SITE PLAN", "l", 0, true);

// ------------------------------------------------------------------ right column
const cx = 648, cw = 179;
let y = 62;
const head = (s) => { text("A-TITLE", [sx(cx), sy(y)], 4.2, s, "l", 0, true); y += 9.5; };
const line = (s, h, x, layer, bold) => text(layer || "A-TEXT-G", [sx(cx + (x || 0)), sy(y)], h || 2.5, s, "l", 0, bold);
head("LEGEND");
const box = (color, outline, dashed) => { const p = [[sx(cx), sy(y - 2.4)], [sx(cx + 10), sy(y - 2.4)], [sx(cx + 10), sy(y + 2.4)], [sx(cx), sy(y + 2.4)]]; fill("A-HATCH", [p], color); poly("A-HATCH", p, true, outline || [190, 192, 195], dashed ? { dashed: true } : {}); };
const rows = [
  ["Study area boundary", () => poly("A-BOUNDARY-KEY", [[sx(cx), sy(y)], [sx(cx + 10), sy(y)]], false)],
  ["Building", () => box(C.massPlan, [70, 72, 76])], ["Roof / canopy", () => box([222, 223, 224], [130, 130, 134], true)],
  ["Road", () => box([199, 202, 205])], ["Footpath / pedestrian area", () => box(C.pedPlan)], ["Cycle path", () => box(C.cyclePlan)],
  ["Park / planting", () => box(C.greenPlan)], ["Playing field / court", () => box(C.pitch, [130, 172, 122])],
  ["Playground", () => box(C.play)], ["Water", () => box(C.waterPlan)],
  ["Tree, as mapped", () => symbol("veg_tembusu", "L-TREE", sx(cx + 5), sy(y), 2.6, 0)],
  ["Woodland, as mapped", () => box([186, 214, 178], [120, 160, 110])], ["Sports court", () => box([170, 208, 182], [80, 126, 96])],
  ["Pedestrian crossing", () => { box([199, 202, 205]); for (const d of [2, 5, 8]) poly("R-MARK", [[sx(cx + d), sy(y - 1.8)], [sx(cx + d), sy(y + 1.8)]], false, [255, 255, 255]); }],
  ["Roof colour, as mapped", () => box(soft("#ff3333"), [120, 108, 96])],
  ["Vehicle (scale figure only)", () => symbol("vehback_sedan", "V-VEHICLE", sx(cx + 5), sy(y), 1, 90)],
  ["Memorial / monument", () => fill("U-FURNITURE", [[[sx(cx + 5), sy(y - 2)], [sx(cx + 7), sy(y)], [sx(cx + 5), sy(y + 2)], [sx(cx + 3), sy(y)]]], [80, 70, 55])],
  ["Paving stones, as mapped", () => { box(C.pedPlan); for (const [dx, dy] of [[2, -1], [5, 1], [8, -1], [2, 1.6], [8, 1.6]]) E.push({ t: "circle", layer: "P-PAVE", c: [sx(cx + dx), sy(y + dy)], r: 0.28, color: [196, 178, 146] }); }],
  ["Cobblestone, as mapped", () => { box(C.pedPlan); for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) E.push({ t: "circle", layer: "P-PAVE", c: [sx(cx + 1.2 + i * 1.6), sy(y - 1.6 + j * 1.6)], r: 0.28, color: [180, 160, 128] }); }],
  ["Steps, as mapped", () => { for (let i = 0; i < 6; i++) poly("P-PAVE", [[sx(cx + 1 + i * 1.6), sy(y - 2)], [sx(cx + 1 + i * 1.6), sy(y + 2)]], false, [140, 125, 100], { hair: true }); }],
  ["One-way road, as mapped", () => { box([199, 202, 205]); poly("R-MARK", [[sx(cx + 2), sy(y)], [sx(cx + 8), sy(y)]], false, [100, 104, 110]); poly("R-MARK", [[sx(cx + 6.6), sy(y - 1.2)], [sx(cx + 8), sy(y)], [sx(cx + 6.6), sy(y + 1.2)]], false, [100, 104, 110]); }],
  ["Bus lane, as mapped (C)", () => { box([199, 202, 205]); poly("R-MARK", [[sx(cx + 1), sy(y)], [sx(cx + 9), sy(y)]], false, [200, 70, 60], { dashed: true }); }],
  ["Bridge outline", () => { box([199, 202, 205], [80, 82, 88]); }],
  ["Building entrance", () => fill("A-STRUCT", [[[sx(cx + 4.2), sy(y - 0.8)], [sx(cx + 5.8), sy(y - 0.8)], [sx(cx + 5.8), sy(y + 0.8)], [sx(cx + 4.2), sy(y + 0.8)]]], C.red)],
  ["Traffic signal", () => { E.push({ t: "circle", layer: "U-FURNITURE", c: [sx(cx + 5), sy(y)], r: 1.1, color: [60, 60, 64] }); E.push({ t: "circle", layer: "U-FURNITURE", c: [sx(cx + 5), sy(y)], r: 0.4, color: [60, 60, 64] }); }],
  ["Lane marking, assumed (C)", () => { box([199, 202, 205]); poly("R-MARK", [[sx(cx + 1), sy(y)], [sx(cx + 9), sy(y)]], false, [250, 250, 250], { dashed: true }); }],
  ["Fence, as mapped", () => poly("A-STRUCT", [[sx(cx), sy(y)], [sx(cx + 10), sy(y)]], false, [90, 90, 96], { dashed: true })],
  ["Bollard / gate, as mapped", () => { E.push({ t: "circle", layer: "A-STRUCT", c: [sx(cx + 2.5), sy(y)], r: 0.5, color: [60, 60, 64] }); poly("A-STRUCT", [[sx(cx + 5), sy(y)], [sx(cx + 8), sy(y)]], false, C.red, {}); }],
  ["Shop / cafe / restaurant", () => E.push({ t: "circle", layer: "U-FURNITURE", c: [sx(cx + 5), sy(y)], r: 0.55, color: [150, 70, 50] })],
  ["Bus stop", () => { rect("U-FURNITURE", sx(cx + 2.8), sy(y + 2.2), sx(cx + 7.2), sy(y - 2.2), C.white); text("U-FURNITURE", [sx(cx + 5), sy(y)], 2.2, "B", "c", 0, true); }],
];
rows.forEach(([s, draw], i) => {
  const col = i % 2, x = col * 90;
  const keep = y;
  if (col) { const old = draw; const shift = () => { const n = E.length; old(); E.slice(n).forEach((e) => move(e, x)); }; shift(); } else draw();
  text("A-TEXT-G", [sx(cx + x + 14), sy(y)], 2.5, s, "l");
  if (col) y += 7.4; else y = keep;
});
if (rows.length % 2) y += 7.4;
function move(e, dx) {
  const m = (p) => [p[0] + dx, p[1]];
  if (e.pts) e.pts = e.pts.map(m);
  if (e.rings) e.rings = e.rings.map((r) => r.map(m));
  if (e.c) e.c = m(e.c);
  if (e.p) e.p = m(e.p);
}

if (key.length) {
  y += 6; head("BUILDING KEY  (height or storeys as mapped, B)");
  const half = Math.ceil(key.length / 2), top = y;
  key.forEach((k, i) => {
    y = top + (i % half) * 5.6;
    const x = i < half ? 0 : 90;
    line(`${i + 1}`, 2.2, x, "A-TEXT", true); line(k.name + (k.h ? `, ${k.h}` : ""), 2.1, x + 6);
  });
  y = top + half * 5.6;
}

y += 6; head("STUDY AREA");
[["Size", `${(R[2] - R[0]).toFixed(2)} x ${(R[3] - R[1]).toFixed(2)} m  (${((R[2] - R[0]) * (R[3] - R[1]) / 10000).toFixed(2)} ha)`],
  ["South-west corner", `E ${R[0].toFixed(2)}   N ${R[1].toFixed(2)}`], ["North-east corner", `E ${R[2].toFixed(2)}   N ${R[3].toFixed(2)}`],
  ["Defined by", SITE.defined_by || "study rectangle set by the authors"]].forEach(([a, b]) => { line(a, 2.4, 0, "A-TEXT", true); line(b, 2.4, 42); y += 6; });

y += 6; head("NOTES");
const notes = [
  "A = verified, B = estimated, C = assumed. Nothing on this sheet is A: it is not a measured survey.",
  `Buildings, roads, open spaces, water and names are from OpenStreetMap${SITE.osm_date ? ", " + SITE.osm_date : ""} (B). Check against the site before use.`,
  "Road and path widths are indicative (C): from mapped lane counts (3.25 m a lane) or a value by road class. Do not scale widths from this sheet.",
  "Courts, trees, woodland, roof colours, domes, crossings, fences, shops, paving, steps, one-way arrows, bus lanes, bridges, entrances, signals and monuments are shown only where OpenStreetMap maps them; features that are not mapped are not drawn. Tree and monument symbols are not to size.",
  "Lane markings are drawn from the mapped lane count, at assumed positions (C). Crossing stripes and widths are assumed (C). Vehicles drawn are scale figures (layer V-VEHICLE), not observed traffic.",
  "Surroundings outside the study boundary are shown faded, for context.",
];
const wrap = (s, h, w) => { const out = []; let cur = ""; s.split(" ").forEach((word) => { const n = cur ? cur + " " + word : word; if (cur && n.length * h * 0.74 > w) { out.push(cur); cur = word; } else cur = n; }); if (cur) out.push(cur); return out; };
notes.forEach((n) => { wrap(n, 2.45, cw).forEach((l) => { line(l, 2.45); y += 4.6; }); y += 2.2; });

// location plan, 1:5000, figure and ground
{
  const K = G.keyplan, [a, b, c, d] = K.box, f = 5, w = (c - a) / f, hh = (d - b) / f;
  y += 3; head("LOCATION PLAN 1:5000");
  const x0 = sx(cx), y1 = sy(y - 3), m = (p) => [x0 + (p[0] - a) / f, y1 - (d - p[1]) / f];
  const frame = [[x0, y1 - hh], [x0 + w, y1 - hh], [x0 + w, y1], [x0, y1]];
  fill("A-KEYPLAN", [frame], C.ground);
  [["green", C.greenPlan], ["water", C.waterPlan], ["buildings", [150, 152, 156]]].forEach(([k, col]) => K[k].forEach((r) => fill("A-KEYPLAN", r.map((q) => q.map(m)), col)));
  K.roads.forEach((l) => poly("A-KEYPLAN", l.map(m), false, [176, 178, 182], { hair: true }));
  poly("A-BOUNDARY-KEY", [[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]]].map(m), true);
  poly("A-KEYPLAN", frame, true, C.ink);
  y += hh;
}

// foot of the column: scale bar and north arrow (grid north)
const by = 563;
text("A-TEXT-G", [sx(cx), sy(by - 7)], 2.4, "SCALE 1:1000 AT A1", "l");
[0, 25, 50, 75].forEach((v, i) => rect("A-DIM", sx(cx + v), sy(by + 1.6), sx(cx + v + 25), sy(by - 1.6), i % 2 ? C.white : C.ink));
[0, 50, 100].forEach((v) => text("A-TEXT-G", [sx(cx + v), sy(by + 6)], 2.3, v === 100 ? "100 m" : v));
{
  const px = sx(cx + 160), py = sy(by - 2), r = 8;
  poly("A-TITLE", [[px, py + r], [px + r * 0.35, py - r * 0.5], [px, py - r * 0.2], [px - r * 0.35, py - r * 0.5]], true);
  fill("A-TITLE", [[[px, py + r], [px + r * 0.35, py - r * 0.5], [px, py - r * 0.2], [px - r * 0.35, py - r * 0.5]]], C.ink);
  text("A-TITLE", [px, py + r + 4], 3.2, "N", "c", 0, true);
}
text("A-TEXT-G", [sx(14), sy(586)], 2.2, "Map data © OpenStreetMap contributors (ODbL).  Created by Authors: Ar. Sai Puneeth Damarla, Dr. Ravikumar, Ar. Harita Ponnapalli.", "l");

// ------------------------------------------------------------------ output
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function toSVG() {
  const [x0, y0, x1, y1] = dr.extents, S = 1000;
  const L = {}; dr.layers.forEach((l) => { L[l.name] = l; });
  const n = (v) => Math.round(v * 1000) / 1000;
  const pt = (p) => `${n(p[0] - x0)},${n(y1 - p[1])}`;              // local coords: renderers lose precision on SVY21 values
  const bpt = (p) => `${n(p[0])},${n(-p[1])}`;
  const path = (rings, q) => rings.map((r) => "M" + r.map(q).join("L") + "Z").join("");
  const stroke = (e) => {
    const l = L[e.layer] || L["V-HUMAN"];
    const w = ((e.hair ? 0.05 : Math.max(l.lw, 9) / 100) * S) / 1000;
    return `stroke="${rgb(e.color || l.rgb)}" stroke-width="${n(w)}"${e.dashed ? ' stroke-dasharray="3 1.5"' : ""}`;
  };
  function one(e, inBlock) {
    const q = inBlock ? bpt : pt;
    if (e.t === "fill") return `<path d="${path(e.rings, q)}" fill="${rgb(e.color || [45, 45, 45])}" fill-rule="evenodd"/>`;
    if (e.t === "poly") return `<path d="M${e.pts.map(q).join("L")}${e.closed ? "Z" : ""}" fill="none" ${stroke(e)}/>`;
    if (e.t === "circle") { const [a, b] = q(e.c).split(","); return `<circle cx="${a}" cy="${b}" r="${n(e.r)}" fill="none" ${stroke(e)}/>`; }
    if (e.t === "text") {
      const l = L[e.layer], anchor = { l: "start", c: "middle", r: "end" }[e.align];
      return `<text transform="translate(${q(e.p)}) rotate(${n(-(e.rot || 0))})" y="${n(e.h / 2)}" font-size="${n(e.h / 0.716)}" text-anchor="${anchor}" fill="${rgb(e.color || l.rgb)}"${e.bold ? ' font-weight="700"' : ""}>${xml(e.s)}</text>`;
    }
    if (e.t === "insert") return `<use href="#${e.name}" transform="translate(${pt(e.p)}) rotate(${n(-(e.rot || 0))}) scale(${n(e.sx)},${n(e.sy)})"/>`;
    if (e.t === "dim") return DXF.dimEntities(Object.assign({}, e), dr.dimStyle).map((s) => one(s)).join("");
    return "";
  }
  const defs = Object.keys(dr.blocks).map((k) => `<g id="${k}">${dr.blocks[k].map((e) => one(e, 1)).join("")}</g>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="841mm" height="594mm" viewBox="0 0 841 594" font-family="Arial, Helvetica, sans-serif">\n<defs>${defs}</defs>\n<rect width="841" height="594" fill="white"/>\n${E.map((e) => one(e)).join("\n")}\n</svg>\n`;
}
dr.entities = E.filter((e) => !(e.t === "fill" && e.rings.every((r) => r.length < 3)) && !(e.t === "poly" && e.pts.every((p) => p[0] === 0 && p[1] === 0)));
E.length = 0; E.push(...dr.entities);
fs.writeFileSync(ID + "_SitePlan.svg", toSVG());
fs.writeFileSync(ID + "_SitePlan.dxf", DXF.write(dr));
console.log("entities", E.length, "key", key.map((k) => k.name), "column ends at", Math.round(y), "mm");
