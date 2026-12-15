# Map to site plan

Turns an OpenStreetMap download into a site plan: one A1 sheet at 1:1000 as SVG, DXF, DWG, PDF and PNG.

You give it two files, and the first is the source:

- `-Osm` – your OpenStreetMap download (`.osm`). It is read, never changed, and is not kept in this repository.
- `-Site` – a small `site.json` that says which rectangle to draw and what to call it.

```powershell
powershell -ExecutionPolicy Bypass -File run.ps1 -Osm area.osm -Site site.json
```

The sheet is written to `out\` (or the folder given by `-Out`) as `<id>_SitePlan.svg`, `.dxf`, `.dwg`, `.pdf` and `.png`.

## Hypothetical example

`example/` holds an invented place, EXAMPLE-01, "Hypothetical Square, Sample Town". It is not a real site and not OpenStreetMap data.

![Hypothetical example sheet](example/EXAMPLE-01_SitePlan.png)

| File | Is |
|---|---|
| `example/example.osm` | The source: a small invented OpenStreetMap-style file (a park, two streets, a one-way lane, a river, five buildings, trees). `example/make_example_osm.py` writes it. |
| `example/site.json` | The site settings, shown below. |
| `example/EXAMPLE-01_SitePlan.png` | The sheet the tool draws from those two files. |

```powershell
powershell -ExecutionPolicy Bypass -File run.ps1 -Osm example\example.osm -Site example\site.json
```

```json
{
  "id": "EXAMPLE-01",
  "title": "SITE PLAN - EXAMPLE-01 HYPOTHETICAL SQUARE, SAMPLE TOWN",
  "rect": [30000.0, 30000.0, 30400.0, 30400.0],
  "area_name": "Central Green",
  "area_label": "CENTRAL GREEN",
  "area_label_at": [30230, 30345],
  "credit": "Invented example data, not a real place. Drawn with map-to-site-plan.",
  "labels": [
    { "text": "SAMPLE RIVER", "at": [30200, 29955], "water": true, "height": 3.4 }
  ],
  "osm_date": "invented example data",
  "defined_by": "rectangle chosen by the author"
}
```

| Field | Meaning |
|---|---|
| `id` | Site code, used in the file names. |
| `title` | Title line on the sheet. |
| `rect` | Study rectangle `[west, south, east, north]` in metres, SVY21 (EPSG:3414). |
| `area_name`, `area_label` | Optional. The OpenStreetMap `name` of one open area, and the caption drawn on it. |
| `area_label_at` | Optional. Where the caption goes `[x, y]`; the area's centre if left out. |
| `labels` | Optional extra names: `text`, `at` (x, y in metres), `bold`, `water`, `height`. |
| `credit` | Optional credit line at the foot of the sheet. Default: OpenStreetMap contributors (ODbL). |
| `osm_date`, `defined_by` | Wording for the notes and the study-area box. |

## Needs

- Windows, QGIS 3.34 (Python with GDAL), Node.js, Microsoft Edge.
- AutoCAD 2026 for the DWG and the audit. Without it the other four formats are still written.

## Files

| File | Does |
|---|---|
| `run.ps1` | Runs the steps below, makes the PNG, PDF and DWG, audits the CAD files. |
| `extract.py` | Reads the OpenStreetMap download into SVY21. |
| `geom.py` | Clips, buffers roads, places labels and vehicles, builds the location plan data. |
| `render.js` | Draws the sheet (SVG and DXF). Text, colours and notes are here. |
| `dxf.js`, `plansymbols.js`, `LICENSE` | Copied from the Street Atlas Sections repository (commit e7f6c83, MIT). |

## Accuracy

Not a measured survey. Map content is an estimate; road, path and crossing widths are assumed. Only features that OpenStreetMap maps are drawn, so a sparsely mapped area gives a sparse sheet. Mapped detail drawn: buildings with heights, storeys and build years, roofs and roof colours, courts, woodland, trees, paving and cobble textures, steps, one-way arrows, bus lanes, bridges, entrances, signals, crossings, lane markings (from the mapped lane count), fences, bollards, gates, indicative planting on mapped park ground (assumed, labelled C), and monuments.

## Data and licence

Map data (c) OpenStreetMap contributors, available under the Open Database Licence (ODbL); no map data is stored in this repository. The code is under the MIT licence in `LICENSE`.

## Limits

The coordinate system is SVY21 and the frame is 620 x 524 m at 1:1000 on A1. Another coordinate system or a larger site needs `extract.py` (the transform), `geom.py` (the frame) and `render.js` (the scale and sheet corner values) changed.
