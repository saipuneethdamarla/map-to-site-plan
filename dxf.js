/* Minimal AutoCAD 2004 (AC1018) ASCII DXF writer: layers, polylines, solid hatches, circles, text,
 * blocks and real (associative-style) linear DIMENSION entities. No dependencies. MIT licence. */
(function (root) {
  "use strict";

  const f = (v) => {
    const r = Math.round(v * 1e6) / 1e6;
    return Number.isInteger(r) ? r + ".0" : String(r);
  };
  const rgbInt = (c) => (c[0] << 16) | (c[1] << 8) | c[2];
  const esc = (s) => String(s).replace(/[\r\n]+/g, " ").replace(/[^\x20-\x7e]/g,
    (ch) => "\\U+" + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"));
  // nearest of a few safe AutoCAD colour indices, for programs that ignore true colour
  const ACI = [[255, 0, 0, 1], [255, 255, 0, 2], [0, 255, 0, 3], [0, 255, 255, 4], [0, 0, 255, 5],
    [255, 0, 255, 6], [0, 0, 0, 7], [128, 128, 128, 8], [192, 192, 192, 9]];
  const aci = (c) => ACI.reduce((b, a) => {
    const d = (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2 + (a[2] - c[2]) ** 2;
    return d < b[0] ? [d, a[3]] : b;
  }, [1e9, 7])[1];

  /* geometry of one linear dimension; also used by the SVG writer so both outputs match */
  function dimEntities(d, style) {
    const v = d.vertical;
    const a = v ? [d.at, d.p1[1]] : [d.p1[0], d.at];
    const b = v ? [d.at, d.p2[1]] : [d.p2[0], d.at];
    const length = v ? Math.abs(d.p2[1] - d.p1[1]) : Math.abs(d.p2[0] - d.p1[0]);
    d.measure = length;
    d.a = a; d.b = b;
    d.text = (length * d.factor).toFixed(d.decimals) + d.post;
    d.mid = v ? [d.at - style.gap - style.txt / 2, (a[1] + b[1]) / 2]
      : [(a[0] + b[0]) / 2, d.at + style.gap + style.txt / 2];
    const es = [];
    const line = (p, q) => es.push({ t: "poly", layer: d.layer, pts: [p, q], closed: false });
    [[d.p1, a], [d.p2, b]].forEach(([p, q]) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy);
      if (n > style.exo) {
        const ux = dx / n, uy = dy / n;
        line([p[0] + ux * style.exo, p[1] + uy * style.exo], [q[0] + ux * style.exe, q[1] + uy * style.exe]);
      }
    });
    line(a, b);
    const dir = v ? [0, Math.sign(b[1] - a[1]) || 1] : [Math.sign(b[0] - a[0]) || 1, 0];
    [[a, 1], [b, -1]].forEach(([p, s]) => {
      const tip = p, bx = p[0] + dir[0] * s * style.asz, by = p[1] + dir[1] * s * style.asz;
      const nx = -dir[1] * style.asz * 0.17, ny = dir[0] * style.asz * 0.17;
      es.push({ t: "fill", layer: d.layer, rings: [[tip, [bx + nx, by + ny], [bx - nx, by - ny]]], color: null });
    });
    es.push({ t: "text", layer: d.layer, p: d.mid, h: style.txt, s: d.text, align: "c", rot: v ? 90 : 0 });
    return es;
  }

  /* drawing = {layers:[{name,rgb,lw}], blocks:{name:[entity]}, entities:[entity],
   *            dimStyle:{txt,asz,exo,exe,gap}}
   * entity: {t:"poly",layer,pts,closed,color?,dashed?} {t:"fill",layer,rings,color}
   *         {t:"circle",layer,c,r,color?} {t:"text",layer,p,h,s,align,rot,color?,bold?}
   *         {t:"insert",layer,name,p,sx,sy,rot}
   *         {t:"dim",layer,p1,p2,at,vertical,post,factor,decimals}                               */
  function write(drawing) {
    let next = 0x100;
    const handle = () => (next++).toString(16).toUpperCase();
    const out = [];
    const g = (code, value) => out.push(String(code), String(value));
    const style = Object.assign({ txt: 0.25, asz: 0.18, exo: 0.1, exe: 0.12, gap: 0.08 }, drawing.dimStyle);

    const layers = [{ name: "0", rgb: [0, 0, 0], lw: 25 }, { name: "Defpoints", rgb: [128, 128, 128], lw: 0 }]
      .concat(drawing.layers);

    // anonymous blocks for the dimensions
    const dims = drawing.entities.filter((e) => e.t === "dim");
    const dimBlocks = {};
    dims.forEach((d, i) => { d.block = "*D" + (i + 1); dimBlocks[d.block] = dimEntities(d, style); });
    const blocks = Object.assign({}, drawing.blocks, dimBlocks);
    const blockNames = ["*Model_Space", "*Paper_Space"].concat(Object.keys(blocks));
    const record = {};
    const tableHandle = {};
    ["VPORT", "LTYPE", "LAYER", "STYLE", "VIEW", "UCS", "APPID", "DIMSTYLE", "BLOCK_RECORD"]
      .forEach((n) => { tableHandle[n] = handle(); });
    blockNames.forEach((n) => { record[n] = handle(); });
    const styleHandle = { STANDARD: handle(), SSBOLD: handle() };
    const rootDict = handle(), groupDict = handle(), plotDict = handle(), placeholder = handle();

    function table(name, count, body) {
      g(0, "TABLE"); g(2, name); g(5, tableHandle[name]); g(330, 0); g(100, "AcDbSymbolTable"); g(70, count);
      if (name === "DIMSTYLE") { g(100, "AcDbDimStyleTable"); g(71, 0); }
      body();
      g(0, "ENDTAB");
    }
    function entry(type, tableName, sub, h) {
      g(0, type); g(type === "DIMSTYLE" ? 105 : 5, h || handle()); g(330, tableHandle[tableName]);
      g(100, "AcDbSymbolTableRecord"); g(100, sub);
    }

    function head(type, e, owner, space) {
      g(0, type); g(5, handle()); g(330, owner); g(100, "AcDbEntity");
      if (space) g(67, 1);
      g(8, e.layer);
      if (e.dashed) g(6, "DASHED");
      if (e.color) { g(62, aci(e.color)); g(420, rgbInt(e.color)); }
    }

    function entity(e, owner) {
      if (e.t === "poly") {
        head("LWPOLYLINE", e, owner);
        g(100, "AcDbPolyline"); g(90, e.pts.length); g(70, e.closed ? 1 : 0);
        e.pts.forEach((p) => { g(10, f(p[0])); g(20, f(p[1])); });
      } else if (e.t === "fill") {
        const rings = e.rings.filter((r) => r.length > 2);
        if (!rings.length) return;
        head("HATCH", e, owner);
        g(100, "AcDbHatch"); g(10, "0.0"); g(20, "0.0"); g(30, "0.0"); g(210, "0.0"); g(220, "0.0"); g(230, "1.0");
        g(2, "SOLID"); g(70, 1); g(71, 0); g(91, rings.length);
        rings.forEach((r, i) => {
          g(92, i === 0 ? 3 : 2); g(72, 0); g(73, 1); g(93, r.length);
          r.forEach((p) => { g(10, f(p[0])); g(20, f(p[1])); });
          g(97, 0);
        });
        g(75, 0); g(76, 1); g(98, 0);
      } else if (e.t === "circle") {
        head("CIRCLE", e, owner);
        g(100, "AcDbCircle"); g(10, f(e.c[0])); g(20, f(e.c[1])); g(30, "0.0"); g(40, f(e.r));
      } else if (e.t === "text") {
        head("TEXT", e, owner);
        const h = { l: 0, c: 1, r: 2 }[e.align || "c"];
        g(100, "AcDbText"); g(10, f(e.p[0])); g(20, f(e.p[1])); g(30, "0.0"); g(40, f(e.h)); g(1, esc(e.s));
        g(50, f(e.rot || 0)); g(7, e.bold ? "SSBOLD" : "STANDARD"); g(72, h);
        g(11, f(e.p[0])); g(21, f(e.p[1])); g(31, "0.0"); g(100, "AcDbText"); g(73, 2);
      } else if (e.t === "insert") {
        head("INSERT", e, owner);
        g(100, "AcDbBlockReference"); g(2, e.name); g(10, f(e.p[0])); g(20, f(e.p[1])); g(30, "0.0");
        g(41, f(e.sx || 1)); g(42, f(e.sy || 1)); g(43, "1.0"); g(50, f(e.rot || 0));
      } else if (e.t === "dim") {
        head("DIMENSION", e, owner);
        g(100, "AcDbDimension"); g(2, e.block);
        g(10, f(e.b[0])); g(20, f(e.b[1])); g(30, "0.0");
        g(11, f(e.mid[0])); g(21, f(e.mid[1])); g(31, "0.0");
        g(70, 32); g(1, esc("<>" + e.post)); g(71, 5); g(42, f(e.measure)); g(3, "SS");
        g(100, "AcDbAlignedDimension");
        g(13, f(e.p1[0])); g(23, f(e.p1[1])); g(33, "0.0");
        g(14, f(e.p2[0])); g(24, f(e.p2[1])); g(34, "0.0");
        g(50, e.vertical ? "90.0" : "0.0");
        g(100, "AcDbRotatedDimension");
      }
    }

    // ---- tables
    g(0, "SECTION"); g(2, "TABLES");
    table("VPORT", 0, () => {});
    table("LTYPE", 4, () => {
      ["ByBlock", "ByLayer", "Continuous"].forEach((n) => {
        entry("LTYPE", "LTYPE", "AcDbLinetypeTableRecord");
        g(2, n); g(70, 0); g(3, ""); g(72, 65); g(73, 0); g(40, "0.0");
      });
      entry("LTYPE", "LTYPE", "AcDbLinetypeTableRecord");
      g(2, "DASHED"); g(70, 0); g(3, "Dashed _ _ _"); g(72, 65); g(73, 2); g(40, "0.6");
      g(49, "0.4"); g(74, 0); g(49, "-0.2"); g(74, 0);
    });
    table("LAYER", layers.length, () => layers.forEach((l) => {
      entry("LAYER", "LAYER", "AcDbLayerTableRecord");
      g(2, l.name); g(70, 0); g(62, aci(l.rgb)); g(420, rgbInt(l.rgb)); g(6, "Continuous");
      if (l.name === "Defpoints") g(290, 0);
      g(370, l.lw); g(390, placeholder);
    }));
    table("STYLE", 2, () => [["STANDARD", "arial.ttf"], ["SSBOLD", "arialbd.ttf"]].forEach(([n, font]) => {
      entry("STYLE", "STYLE", "AcDbTextStyleTableRecord", styleHandle[n]);
      g(2, n); g(70, 0); g(40, "0.0"); g(41, "1.0"); g(50, "0.0"); g(71, 0); g(42, "0.25"); g(3, font); g(4, "");
    }));
    table("VIEW", 0, () => {});
    table("UCS", 0, () => {});
    table("APPID", 1, () => { entry("APPID", "APPID", "AcDbRegAppTableRecord"); g(2, "ACAD"); g(70, 0); });
    table("DIMSTYLE", 1, () => {
      const d = dims[0] || { factor: 1, decimals: 2 };
      entry("DIMSTYLE", "DIMSTYLE", "AcDbDimStyleTableRecord");
      g(2, "SS"); g(70, 0); g(40, "1.0"); g(41, f(style.asz)); g(42, f(style.exo)); g(44, f(style.exe));
      g(73, 0); g(74, 0); g(77, 1); g(78, 0); g(140, f(style.txt)); g(144, f(d.factor)); g(147, f(style.gap));
      g(271, d.decimals); g(340, styleHandle.STANDARD);
    });
    table("BLOCK_RECORD", blockNames.length, () => blockNames.forEach((n) => {
      entry("BLOCK_RECORD", "BLOCK_RECORD", "AcDbBlockTableRecord", record[n]);
      g(2, n);
    }));
    g(0, "ENDSEC");

    // ---- blocks
    g(0, "SECTION"); g(2, "BLOCKS");
    blockNames.forEach((n) => {
      const paper = n === "*Paper_Space";
      g(0, "BLOCK"); g(5, handle()); g(330, record[n]); g(100, "AcDbEntity"); if (paper) g(67, 1); g(8, "0");
      g(100, "AcDbBlockBegin"); g(2, n); g(70, n.startsWith("*D") ? 1 : 0);
      g(10, "0.0"); g(20, "0.0"); g(30, "0.0"); g(3, n); g(1, "");
      (blocks[n] || []).forEach((e) => entity(e, record[n]));
      g(0, "ENDBLK"); g(5, handle()); g(330, record[n]); g(100, "AcDbEntity"); if (paper) g(67, 1); g(8, "0");
      g(100, "AcDbBlockEnd");
    });
    g(0, "ENDSEC");

    // ---- model space
    g(0, "SECTION"); g(2, "ENTITIES");
    drawing.entities.forEach((e) => entity(e, record["*Model_Space"]));
    g(0, "ENDSEC");

    // ---- objects
    g(0, "SECTION"); g(2, "OBJECTS");
    g(0, "DICTIONARY"); g(5, rootDict); g(330, 0); g(100, "AcDbDictionary"); g(281, 1); g(3, "ACAD_GROUP"); g(350, groupDict); g(3, "ACAD_PLOTSTYLENAME"); g(350, plotDict);
    g(0, "DICTIONARY"); g(5, groupDict); g(330, rootDict); g(100, "AcDbDictionary"); g(281, 1);
    g(0, "ACDBDICTIONARYWDFLT"); g(5, plotDict); g(330, rootDict); g(100, "AcDbDictionary"); g(281, 1); g(3, "Normal"); g(350, placeholder); g(100, "AcDbDictionaryWithDefault"); g(340, placeholder);
    g(0, "ACDBPLACEHOLDER"); g(5, placeholder); g(330, plotDict);
    g(0, "ENDSEC"); g(0, "EOF");

    const header = [];
    const h = (code, value) => header.push(String(code), String(value));
    const ext = drawing.extents || [0, 0, 100, 100];
    h(0, "SECTION"); h(2, "HEADER");
    h(9, "$ACADVER"); h(1, "AC1018");
    h(9, "$DWGCODEPAGE"); h(3, "ANSI_1252");
    h(9, "$INSBASE"); h(10, "0.0"); h(20, "0.0"); h(30, "0.0");
    h(9, "$EXTMIN"); h(10, f(ext[0])); h(20, f(ext[1])); h(30, "0.0");
    h(9, "$EXTMAX"); h(10, f(ext[2])); h(20, f(ext[3])); h(30, "0.0");
    h(9, "$LTSCALE"); h(40, "1.0");
    h(9, "$LUNITS"); h(70, 2);
    h(9, "$INSUNITS"); h(70, 6);
    h(9, "$MEASUREMENT"); h(70, 1);
    h(9, "$HANDSEED"); h(5, handle());
    h(0, "ENDSEC");
    return header.concat(out).join("\r\n") + "\r\n";
  }

  const api = { write, dimEntities };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SSDXF = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
