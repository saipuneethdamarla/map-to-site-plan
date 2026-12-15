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

`example\site.json` describes an invented place, EXAMPLE-01, "Hypothetical Square, Sample Town". It is not a real site.

```json
{
  "id": "EXAMPLE-01",
  "title": "SITE PLAN - EXAMPLE-01 HYPOTHETICAL SQUARE, SAMPLE TOWN",
  "rect": [30000.0, 30000.0, 30400.0, 30400.0],
  "area_name": "Central Green",
  "area_label": "CENTRAL GREEN",
  "labels": [
    { "text": "SAMPLE PARK", "at": [30300, 30250], "bold": true, "height": 3.6 },
    { "text": "SAMPLE RIVER", "at": [29900, 30100], "water": true, "height": 3.0 }
  ],
  "osm_date": "the date you downloaded it",
  "defined_by": "rectangle chosen by the author"
}
```

| Field | Meaning |
|---|---|
| `id` | Site code, used in the file names. |
| `title` | Title line on the sheet. |
| `rect` | Study rectangle `[west, south, east, north]` in metres, SVY21 (EPSG:3414). |
| `area_name`, `area_label` | Optional. The OpenStreetMap `name` of one open area, and the caption drawn on it. |
| `labels` | Optional extra names: `text`, `at` (x, y in metres), `bold`, `water`, `height`. |
| `osm_date`, `defined_by` | Wording for the notes and the study-area box. |

To run the example, put your own download of that area in `area.osm` and use `-Site example\site.json`.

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
