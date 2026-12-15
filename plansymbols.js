/* Plan (top view) symbols for Street Atlas Sections, coloured to match the section entourage.
 * They are drawn by this code, not traced from images. MIT licence.
 * Each symbol is a list of flat regions in metres, centred on its position, with its front towards +y.
 * Trees and planting are drawn at unit radius. */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;
  const EDGE = [120, 125, 130];

  function random(seed) {                 // repeatable, so the same site file always gives the same drawing
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------------ shapes
  const ellipse = (cx, cy, rx, ry, n = 16, turn = 0) => Array.from({ length: n }, (_, i) => {
    const a = i / n * TAU, x = rx * Math.cos(a), y = ry * Math.sin(a);
    return [cx + x * Math.cos(turn) - y * Math.sin(turn), cy + x * Math.sin(turn) + y * Math.cos(turn)];
  });
  const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  function round(x0, y0, x1, y1, r) {
    const out = [];
    [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 1], [x0 + r, y0 + r, 2], [x1 - r, y0 + r, 3]].forEach(([cx, cy, q]) => {
      for (let i = 0; i <= 3; i++) { const a = (q + i / 3) * Math.PI / 2; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    });
    return out;
  }
  const mirror = (right) => right.concat(right.slice().reverse().filter((p) => p[0] !== 0).map(([x, y]) => [-x, y]));
  function limb(a, b, wa, wb) {           // tapered stroke with rounded ends
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]), out = [];
    for (let i = 0; i <= 4; i++) { const u = t - Math.PI / 2 + i / 4 * Math.PI; out.push([b[0] + wb / 2 * Math.cos(u), b[1] + wb / 2 * Math.sin(u)]); }
    for (let i = 0; i <= 4; i++) { const u = t + Math.PI / 2 + i / 4 * Math.PI; out.push([a[0] + wa / 2 * Math.cos(u), a[1] + wa / 2 * Math.sin(u)]); }
    return out;
  }
  function tuft(cx, cy, r, points, rnd, deep = 0.55) {     // jagged cluster of leaves
    const turn = rnd() * TAU;
    return Array.from({ length: points * 2 }, (_, i) => {
      const a = turn + i / (points * 2) * TAU, k = r * (i % 2 ? deep : 1) * (0.82 + rnd() * 0.3);
      return [cx + k * Math.cos(a), cy + k * Math.sin(a)];
    });
  }
  const leaf = (cx, cy, len, wid, a) => {
    const c = Math.cos(a), s = Math.sin(a), p = (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
    return [p(-len / 2, 0), p(0, wid / 2), p(len / 2, 0), p(0, -wid / 2)];
  };

  function Sheet() {
    const s = { polys: [], edges: [] };
    s.add = (c, ring, outline) => { s.polys.push({ c, rings: [ring] }); if (outline) s.edges.push(ring); };
    return s;
  }

  // ------------------------------------------------------------------ planting
  const MINT = [[192, 231, 217], [153, 213, 191], [128, 198, 174]], TAN = [[218, 197, 152], [196, 170, 124]];

  function branches(s, rnd, count, reach, width) {
    for (let i = 0; i < count; i++) {
      const a = (i + rnd() * 0.6) / count * TAU, r = reach * (0.75 + rnd() * 0.3);
      const bend = a + (rnd() - 0.5) * 0.6, mid = [Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5];
      const tip = [mid[0] + Math.cos(bend) * r * 0.5, mid[1] + Math.sin(bend) * r * 0.5];
      s.add(TAN[i % 2], limb([0, 0], mid, width, width * 0.6));
      s.add(TAN[i % 2], limb(mid, tip, width * 0.6, width * 0.2));
      const side = bend + (i % 2 ? 0.9 : -0.9);
      s.add(TAN[0], limb(mid, [mid[0] + Math.cos(side) * r * 0.32, mid[1] + Math.sin(side) * r * 0.32], width * 0.4, width * 0.12));
    }
  }
  // light from the upper left, as on a conventional plan
  const shade = (x, y, rnd) => { const k = (x - y) * 0.55 + (rnd() - 0.5) * 1.1; return k > 0.35 ? MINT[2] : k > -0.3 ? MINT[1] : MINT[0]; };
  function scatter(rnd, n, from, to) {
    return Array.from({ length: n }, (_, i) => {
      const a = i * 2.39996 + rnd() * 0.5, r = Math.sqrt(from * from + (to * to - from * from) * (i + 0.5) / n);
      return [r * Math.cos(a), r * Math.sin(a), a];
    });
  }
  function canopy(kind) {
    const s = Sheet(), rnd = random(kind.seed);
    s.add(MINT[0], tuft(0, 0, kind.base, 17, rnd, 0.86));
    scatter(rnd, kind.clumps, 0.25, 0.72).forEach(([x, y]) => s.add(shade(x, y, rnd), tuft(x, y, kind.clump, 9, rnd, 0.68)));
    branches(s, rnd, kind.arms, kind.reach, kind.width);
    scatter(rnd, kind.tufts, 0.18, 0.84).forEach(([x, y]) => s.add(shade(x, y, rnd), tuft(x, y, kind.size * (0.75 + rnd() * 0.5), kind.points, rnd, kind.deep)));
    scatter(rnd, kind.fringe, 0.8, 0.96).forEach(([x, y, a]) => s.add(shade(x, y, rnd), leaf(x, y, 0.13, 0.06, a + (rnd() - 0.5))));
    scatter(rnd, kind.grain, 0.1, 0.9).forEach(([x, y]) => s.add(shade(-y, -x + (rnd() - 0.5), rnd), leaf(x + (rnd() - 0.5) * 0.08, y + (rnd() - 0.5) * 0.08, 0.075, 0.038, rnd() * TAU)));
    s.add(TAN[1], ellipse(0, 0, 0.05, 0.05, 10));
    return s;
  }
  function shrub() {
    const s = Sheet(), rnd = random(41);
    s.add([90, 122, 57], tuft(0, 0, 0.9, 13, rnd, 0.8));
    scatter(rnd, 46, 0, 0.88).forEach(([x, y, a], i) => s.add([[57, 90, 25], [90, 122, 57], [145, 155, 95]][i % 3], leaf(x, y, 0.34, 0.18, a + rnd())));
    scatter(rnd, 11, 0.05, 0.75).forEach(([x, y]) => { s.add([200, 90, 64], tuft(x, y, 0.19, 6, rnd, 0.62)); s.add([164, 66, 46], ellipse(x, y, 0.045, 0.045, 6)); });
    return s;
  }
  function grass() {
    const s = Sheet(), rnd = random(77), tones = [[70, 80, 48], [105, 122, 69], [122, 155, 89], [155, 187, 126], [187, 187, 158]];
    s.add(tones[1], tuft(0, 0, 0.5, 15, rnd, 0.6));
    for (let i = 0; i < 90; i++) {
      const a = i * 2.39996, r = 0.5 + rnd() * 0.5, from = [Math.cos(a) * 0.08, Math.sin(a) * 0.08], bend = a + (rnd() - 0.5) * 0.7;
      s.add(tones[(i * 3) % 5], limb(from, [Math.cos(bend) * r, Math.sin(bend) * r], 0.085, 0.01));
    }
    return s;
  }

  // ------------------------------------------------------------------ people
  const SKIN = [185, 165, 154], HAIR = [105, 104, 103];
  function walker(s, o) {                  // x offset, scale k, clothing
    const k = o.k || 1, at = (x, y) => [(o.x || 0) + x * k, (o.y || 0) + y * k];
    const el = (x, y, rx, ry, c, line) => s.add(c, ellipse(...at(x, y), rx * k, ry * k, 16), line);
    const arm = (a, b, c) => { s.add(c, limb(at(...a), at(...b), 0.1 * k, 0.075 * k), true); };
    el(0.09, 0.25 * o.step, 0.055, 0.095, [140, 128, 122], true);
    el(-0.09, -0.22 * o.step, 0.055, 0.095, [140, 128, 122], true);
    s.add(o.legs, limb(at(0.09, 0), at(0.09, 0.2 * o.step), 0.13 * k, 0.09 * k));
    s.add(o.legs, limb(at(-0.09, 0), at(-0.09, -0.17 * o.step), 0.13 * k, 0.09 * k));
    arm([0.23, 0], [0.28, -0.17 * o.step], o.sleeve); arm([-0.23, 0], [-0.28, 0.17 * o.step], o.sleeve);
    el(0.28, -0.19 * o.step, 0.036, 0.036, SKIN); el(-0.28, 0.19 * o.step, 0.036, 0.036, SKIN);
    el(0, 0, 0.25, o.dress ? 0.18 : 0.145, o.top, true);
    el(-0.1, -0.015, 0.09, 0.09, o.light);
    if (o.pack) { el(0, -0.15, 0.125, 0.095, [112, 109, 110], true); el(-0.035, -0.165, 0.05, 0.035, [138, 134, 134]); }
    if (o.bag) el(0.3, 0.02, 0.07, 0.11, o.bag, true);
    if (o.long) s.add(o.hair, limb(at(0, 0.01), at(0, -0.23), 0.19 * k, 0.1 * k), true);
    el(0, 0.045, 0.108, 0.118, SKIN, true);
    el(0, 0.012, 0.106, 0.103, o.hair);
    el(-0.03, 0.035, 0.038, 0.035, [138, 130, 125]);
  }
  const PEOPLE = {
    ped_side_man: { step: 1, top: [199, 195, 192], light: [222, 220, 216], sleeve: [196, 196, 196], legs: [177, 160, 146], pack: true, hair: HAIR },
    ped_side_woman: { step: 0.9, top: [222, 222, 221], light: [236, 236, 234], sleeve: SKIN, legs: [195, 196, 199], dress: true, long: true, bag: [214, 208, 198], hair: [120, 108, 100] },
    ped_front_3: { step: 0.8, top: [191, 197, 207], light: [210, 215, 223], sleeve: [191, 196, 205], legs: [215, 214, 212], pack: true, hair: [128, 116, 108] },
    ped_front_1: { step: 0.7, top: [197, 195, 191], light: [218, 216, 212], sleeve: SKIN, legs: [134, 130, 128], hair: HAIR },
    ped_back_2: { step: 0.8, top: [196, 196, 196], light: [214, 213, 212], sleeve: SKIN, legs: [177, 168, 163], dress: true, long: true, hair: [112, 109, 110] },
  };
  function person(name) {
    const s = Sheet();
    if (name === "ped_mother_child") {
      s.add(SKIN, limb([0.04, -0.01], [0.2, 0.01], 0.06, 0.05), true);
      walker(s, { x: -0.22, step: 0.8, top: [222, 218, 212], light: [236, 233, 228], sleeve: [201, 195, 188], legs: [198, 185, 166], long: false, bag: [183, 160, 138], hair: [118, 106, 100] });
      walker(s, { x: 0.34, k: 0.66, step: 0.8, top: [222, 222, 221], light: [236, 236, 234], sleeve: SKIN, legs: SKIN, dress: true, long: true, hair: HAIR });
    } else walker(s, PEOPLE[name] || PEOPLE.ped_front_3);
    return s;
  }
  function seated() {
    const s = Sheet();
    s.add([118, 118, 120], round(-0.25, -0.34, 0.25, 0.14, 0.05), true);
    s.add([152, 141, 137], round(-0.21, -0.28, 0.21, 0.1, 0.04));
    s.add([118, 118, 120], box(-0.25, -0.36, 0.25, -0.28), true);
    [-0.09, 0.09].forEach((x) => {
      s.add([140, 128, 122], ellipse(x, 0.52, 0.055, 0.085), true);
      s.add([199, 195, 192], limb([x, -0.1], [x, 0.34], 0.15, 0.12), true);
      s.add(SKIN, limb([x, 0.34], [x, 0.46], 0.08, 0.07));
    });
    s.add([185, 169, 165], ellipse(0, -0.13, 0.23, 0.13), true);
    s.add(SKIN, limb([-0.2, -0.1], [-0.05, 0.17], 0.08, 0.06), true); s.add(SKIN, limb([0.2, -0.1], [0.05, 0.17], 0.08, 0.06), true);
    s.add([112, 105, 102], limb([0, -0.1], [0, -0.3], 0.18, 0.09), true);
    s.add(SKIN, ellipse(0, -0.07, 0.105, 0.115), true);
    s.add([112, 105, 102], ellipse(0, -0.1, 0.103, 0.1));
    return s;
  }
  function cyclist(name) {
    const s = Sheet(), top = name === "cyclist_front" ? [172, 167, 162] : [196, 196, 196];
    [-0.62, 0.62].forEach((y) => { s.add([112, 113, 115], round(-0.035, y - 0.29, 0.035, y + 0.29, 0.033), true); s.add([169, 170, 164], box(-0.008, y - 0.25, 0.008, y + 0.25)); });
    s.add([119, 119, 119], limb([0, -0.55], [0, 0.55], 0.045, 0.045));
    s.add([119, 119, 119], limb([-0.28, 0.42], [0.28, 0.42], 0.045, 0.045), true);
    s.add([119, 119, 119], ellipse(0, -0.27, 0.07, 0.13), true);
    [-1, 1].forEach((k) => {
      s.add([146, 143, 142], limb([0.09 * k, -0.2], [0.15 * k, k > 0 ? 0.14 : -0.02], 0.12, 0.09), true);
      s.add([140, 128, 122], ellipse(0.15 * k, k > 0 ? 0.18 : -0.06, 0.05, 0.08), true);
      s.add(SKIN, limb([0.2 * k, 0.06], [0.24 * k, 0.4], 0.085, 0.06), true);
    });
    s.add(top, ellipse(0, 0.02, 0.24, 0.17), true);
    s.add([222, 220, 216], ellipse(-0.09, 0.03, 0.08, 0.09));
    s.add(HAIR, ellipse(0, 0.17, 0.11, 0.135), true);
    s.add([143, 144, 145], ellipse(-0.028, 0.2, 0.035, 0.07));
    return s;
  }
  function motorbike() {
    const s = Sheet();
    [-0.74, 0.78].forEach((y) => s.add([100, 102, 106], round(-0.085, y - 0.3, 0.085, y + 0.3, 0.08), true));
    s.add([144, 147, 150], mirror([[0, -0.95], [0.14, -0.86], [0.19, -0.45], [0.15, 0], [0.23, 0.3], [0.19, 0.62], [0.07, 0.9], [0, 0.92]]), true);
    s.add([183, 186, 189], ellipse(0, 0.31, 0.13, 0.2), true);
    s.add([110, 112, 116], round(-0.1, -0.62, 0.1, -0.08, 0.08));
    s.add([112, 113, 117], limb([-0.37, 0.52], [0.37, 0.52], 0.06, 0.06), true);
    [-1, 1].forEach((k) => {
      s.add([163, 167, 170], ellipse(0.41 * k, 0.62, 0.055, 0.04), true);
      s.add([125, 128, 131], limb([0.13 * k, -0.28], [0.25 * k, 0.12], 0.14, 0.11), true);
      s.add([144, 147, 151], limb([0.2 * k, -0.08], [0.33 * k, 0.49], 0.11, 0.075), true);
    });
    s.add([131, 134, 138], ellipse(0, -0.15, 0.27, 0.18), true);
    s.add([163, 167, 170], ellipse(-0.09, -0.13, 0.09, 0.09));
    s.add([163, 167, 170], ellipse(0, 0.07, 0.15, 0.165), true);
    s.add([112, 115, 119], mirror([[0, 0.2], [0.1, 0.16], [0.12, 0.11], [0, 0.14]]));
    s.add([204, 207, 210], ellipse(-0.05, 0.04, 0.045, 0.06));
    return s;
  }

  // ------------------------------------------------------------------ vehicles
  const V = { body: [182, 186, 189], light: [202, 205, 208], mid: [163, 167, 170], shade: [144, 147, 150], dark: [125, 128, 131], tyre: [100, 102, 106], lamp: [228, 230, 232], tail: [168, 130, 126] };
  const wheels = (s, x, ys) => ys.forEach((y) => [-1, 1].forEach((k) => s.add(V.tyre, round(k * x - 0.11, y - 0.34, k * x + 0.11, y + 0.34, 0.08))));
  function car(name) {
    const s = Sheet(), suv = name.includes("suv"), van = name.includes("van");
    const L = van ? 2.6 : 2.25, W = van ? 0.98 : suv ? 0.95 : 0.9;
    wheels(s, W - 0.07, [-L + 0.8, L - 0.85]);
    const hull = (w, front, back) => mirror([[0, -back], [w * 0.64, -back + 0.02], [w * 0.89, -back + 0.13], [w * 0.98, -back + 0.42], [w, -back * 0.45], [w * 0.985, 0.2], [w, front * 0.6], [w * 0.95, front - 0.42], [w * 0.8, front - 0.14], [w * 0.5, front - 0.02], [0, front]]);
    s.add(V.mid, hull(W, L, L), true);
    s.add(V.body, hull(W * 0.9, L - 0.08, L - 0.08));
    const f = van ? { screen: [1.45, 2.02], roof: [-L + 0.22, 1.45], rear: null }
      : suv ? { screen: [0.42, 1.12], roof: [-1.6, 0.42], rear: [-2.02, -1.6] }
        : { screen: [0.45, 1.15], roof: [-0.78, 0.45], rear: [-1.38, -0.78] };
    const w = W - 0.16;
    // glasshouse: side glass, windscreen, roof and rear window
    const low = f.rear ? f.rear[0] : f.roof[0];
    s.add(V.dark, mirror([[0, low], [w * 0.94, low], [w * 1.02, low + 0.3], [w * 1.02, f.screen[1] - 0.3], [w * 0.97, f.screen[1]], [0, f.screen[1] + 0.09]]), true);
    s.add(V.shade, mirror([[0, f.screen[0]], [w * 0.8, f.screen[0]], [w * 0.92, f.screen[1] - 0.03], [0, f.screen[1] + 0.04]]));
    s.add(V.mid, [[-w * 0.66, f.screen[0] + 0.05], [-w * 0.36, f.screen[0] + 0.05], [-w * 0.62, f.screen[1] - 0.06], [-w * 0.84, f.screen[1] - 0.09]]);
    if (f.rear) {
      s.add(V.shade, mirror([[0, f.rear[0] + 0.03], [w * 0.86, f.rear[0] + 0.05], [w * 0.8, f.rear[1]], [0, f.rear[1]]]));
      s.add(V.mid, [[w * 0.2, f.rear[0] + 0.09], [w * 0.42, f.rear[0] + 0.09], [w * 0.6, f.rear[1] - 0.04], [w * 0.4, f.rear[1] - 0.04]]);
    }
    s.add(V.light, round(-w * 0.84, f.roof[0], w * 0.84, f.roof[1], 0.16), true);
    if (suv) [-1, 1].forEach((k) => s.add(V.shade, round(k * w * 0.7 - 0.035, f.roof[0] + 0.12, k * w * 0.7 + 0.035, f.roof[1] - 0.12, 0.03), true));
    if (van) for (let y = f.roof[0] + 0.45; y < f.roof[1] - 0.25; y += 0.55) s.add(V.body, box(-w * 0.68, y, w * 0.68, y + 0.09));
    else s.add(V.dark, limb([0, f.roof[0] + 0.1], [0, f.roof[0] + 0.28], 0.07, 0.02), true);
    s.add([214, 217, 220], [[-w * 0.62, f.roof[0] + 0.12], [-w * 0.4, f.roof[0] + 0.12], [-w * 0.12, f.roof[1] - 0.12], [-w * 0.34, f.roof[1] - 0.12]]);
    // bonnet, boot, lamps and mirrors
    s.add(V.light, mirror([[0, f.screen[1] + 0.14], [w * 0.86, f.screen[1] + 0.07], [w * 0.64, L - 0.17], [0, L - 0.13]]));
    s.add(V.body, mirror([[0, f.screen[1] + 0.2], [w * 0.38, f.screen[1] + 0.18], [w * 0.3, L - 0.24], [0, L - 0.22]]));
    if (f.rear) s.add(V.light, mirror([[0, -L + 0.13], [w * 0.78, -L + 0.18], [w * 0.84, f.rear[0] - 0.07], [0, f.rear[0] - 0.05]]));
    [-1, 1].forEach((k) => {
      s.add(V.lamp, leaf(k * W * 0.64, L - 0.14, 0.38, 0.12, -k * 0.42), true);
      s.add(V.tail, leaf(k * W * 0.66, -L + 0.12, 0.36, 0.1, k * 0.34), true);
      s.add(V.mid, ellipse(k * (W + 0.09), f.screen[1] - 0.12, 0.12, 0.075, 10, k * 0.35), true);
    });
    return s;
  }
  function bus() {
    const s = Sheet();
    wheels(s, 1.2, [-3.6, 3.7]);
    s.add([160, 166, 168], round(-1.28, -6, 1.28, 6, 0.28), true);
    s.add([197, 200, 203], round(-1.15, -5.84, 1.15, 5.38, 0.2), true);
    s.add([144, 147, 150], mirror([[0, 5.45], [1.14, 5.45], [1.08, 5.82], [0.7, 5.93], [0, 5.96]]), true);
    s.add([163, 167, 170], [[-0.86, 5.5], [-0.4, 5.5], [-0.66, 5.86], [-0.96, 5.8]]);
    const unit = (y0, y1) => { s.add([160, 166, 168], round(-0.86, y0, 0.86, y1, 0.18), true); s.add([183, 186, 189], round(-0.7, y0 + 0.14, 0.7, y1 - 0.14, 0.12)); };
    s.add([208, 211, 213], [[-0.95, -3.2], [-0.62, -3.2], [-0.18, 0.4], [-0.51, 0.4]]);
    unit(0.7, 3.7);
    [1.45, 2.95].forEach((y) => { s.add([144, 147, 151], ellipse(0, y, 0.52, 0.52, 20), true); s.add([160, 168, 169], ellipse(0, y, 0.37, 0.37, 16)); for (let i = 0; i < 3; i++) s.add([144, 147, 150], leaf(0, y, 0.68, 0.13, i * TAU / 6)); });
    unit(-5.5, -3.5);
    for (let y = -5.25; y < -3.8; y += 0.26) s.add([144, 147, 150], box(-0.56, y, 0.56, y + 0.1));
    [-2.4, 4.35].forEach((y) => { s.add([163, 167, 170], round(-0.45, y, 0.45, y + 0.75, 0.1), true); s.add([197, 200, 203], round(-0.34, y + 0.11, 0.34, y + 0.64, 0.08)); });
    [-1.2, -0.5].forEach((y) => s.add([183, 186, 189], box(-0.95, y, 0.95, y + 0.1)));
    [-1, 1].forEach((k) => {
      s.add([163, 167, 170], box(k * 1.02 - 0.035, -5.55, k * 1.02 + 0.035, 5.15));
      s.add([125, 128, 131], limb([k * 1.15, 5.55], [k * 1.52, 5.92], 0.08, 0.08));
      s.add([144, 147, 151], round(k * 1.52 - 0.11, 5.66, k * 1.52 + 0.11, 6.04, 0.08), true);
      s.add(V.tail, box(k * 0.82 - 0.2, -5.98, k * 0.82 + 0.2, -5.89));
    });
    return s;
  }

  // ------------------------------------------------------------------ furniture
  const FURNITURE = {
    bollard() { const s = Sheet(); s.add([150, 153, 156], ellipse(0, 0, 0.14, 0.14), true); s.add([255, 255, 255], ellipse(0, 0, 0.105, 0.105)); s.add([60, 62, 66], ellipse(0, 0, 0.05, 0.05, 10)); return s; },
    bench() {
      const s = Sheet();
      [-0.78, 0.74].forEach((y) => s.add([60, 62, 66], box(-0.3, y, 0.36, y + 0.07)));
      [-0.27, -0.11, 0.05].forEach((x) => s.add([214, 150, 96], round(x, -0.9, x + 0.13, 0.9, 0.03), true));
      s.add([176, 118, 72], round(0.24, -0.9, 0.34, 0.9, 0.03), true);
      return s;
    },
    signal() { const s = Sheet(); s.add([172, 177, 181], ellipse(0, 0, 0.1, 0.1), true); s.add([60, 62, 66], round(-0.19, -0.34, 0.19, -0.06, 0.06), true); [[-0.11, [200, 40, 30]], [0, [230, 180, 40]], [0.11, [70, 150, 90]]].forEach(([x, c]) => s.add(c, ellipse(x, -0.2, 0.048, 0.048, 10))); return s; },
    hydrant() { const s = Sheet(); [[-0.2, 0], [0.2, 0], [0, -0.19]].forEach(([x, y]) => s.add([170, 34, 26], ellipse(x, y, 0.07, 0.07, 10), true)); s.add([200, 40, 30], ellipse(0, 0, 0.16, 0.16), true); s.add([226, 92, 76], ellipse(-0.035, 0.035, 0.06, 0.06, 10)); return s; },
  };

  const TREES = {
    veg_tembusu: { seed: 11, base: 0.86, clumps: 11, clump: 0.31, arms: 6, reach: 0.64, width: 0.065, tufts: 56, size: 0.135, points: 7, deep: 0.56, fringe: 44, grain: 120 },
    veg_raintree: { seed: 23, base: 0.8, clumps: 14, clump: 0.27, arms: 9, reach: 0.8, width: 0.085, tufts: 80, size: 0.11, points: 6, deep: 0.5, fringe: 66, grain: 150 },
    veg_frangipani: { seed: 37, base: 0.7, clumps: 9, clump: 0.3, arms: 5, reach: 0.7, width: 0.075, tufts: 44, size: 0.18, points: 8, deep: 0.36, fringe: 28, grain: 60 },
  };
  // direction each section cut-out faces: the angle that turns the symbol's front to match
  const HEADING = { ped_side_man: 90, ped_side_woman: 90, seated_side: -90, ped_front_1: 180, ped_front_3: 180, ped_mother_child: 180, ped_back_2: 0,
    cyclist_back: 0, cyclist_front: 180, vehfront_sedan: 180, vehback_sedan: 0, vehback_suv: 0, vehfront_van: 180, vehfront_bus: 180, vehfront_motorbike: 180 };

  const made = {};
  function symbol(name) {
    if (made[name]) return made[name];
    let s = null;
    if (TREES[name]) s = canopy(TREES[name]);
    else if (name === "veg_ixora") s = shrub();
    else if (name === "veg_grassclump") s = grass();
    else if (name === "seated_side") s = seated();
    else if (/^ped_/.test(name)) s = person(name);
    else if (/^cyclist/.test(name)) s = cyclist(name);
    else if (name === "vehfront_motorbike") s = motorbike();
    else if (name === "vehfront_bus") s = bus();
    else if (/^veh/.test(name)) s = car(name);
    else if (Object.prototype.hasOwnProperty.call(FURNITURE, name)) s = FURNITURE[name]();
    if (!s) return null;
    const xs = [], ys = [];
    s.polys.forEach((p) => p.rings[0].forEach(([x, y]) => { xs.push(x); ys.push(y); }));
    const k = TREES[name] || name === "veg_ixora" || name === "veg_grassclump" ? 1 / Math.max(...s.polys.map((p) => Math.max(...p.rings[0].map(([x, y]) => Math.hypot(x, y))))) : 1;
    if (k !== 1) s.polys.forEach((p) => { p.rings = p.rings.map((r) => r.map(([x, y]) => [x * k, y * k])); });
    s.bounds = [Math.min(...xs) * k, Math.min(...ys) * k, Math.max(...xs) * k, Math.max(...ys) * k];
    s.edge = EDGE;
    s.under = /^(ped_|seated|cyclist)/.test(name) || name === "vehfront_motorbike";
    return (made[name] = s);
  }

  const api = { symbol, HEADING };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SSPLAN = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
