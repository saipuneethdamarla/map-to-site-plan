# Draws a site plan from an OpenStreetMap file: SVG, DXF, DWG, PDF and PNG.
#   powershell -ExecutionPolicy Bypass -File run.ps1 -Osm area.osm -Site site.json [-Out folder]
#   Try it with the hypothetical example: -Site example\site.json  (the .osm file is your own download)
# Needs: QGIS 3.34 (Python with GDAL), Node.js, Microsoft Edge, and AutoCAD 2026 for the DWG and the audit.
# Inputs are only read. Working files go to a temporary folder.
param(
  [Parameter(Mandatory)][string]$Osm,
  [Parameter(Mandatory)][string]$Site,
  [string]$Out = (Join-Path (Get-Location) 'out'),
  [string]$Qgis = 'C:\Program Files\QGIS 3.34.12',
  [string]$Acad = 'C:\Program Files\Autodesk\AutoCAD 2026\accoreconsole.exe'
)
$osm = (Resolve-Path $Osm).Path; $siteFile = (Resolve-Path $Site).Path
$id = (Get-Content -Raw -Encoding UTF8 $siteFile | ConvertFrom-Json).id
$base = "${id}_SitePlan"
$s = $PSScriptRoot
$d = Join-Path $env:TEMP ('siteplan_' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $d, $Out | Out-Null
$Out = (Resolve-Path $Out).Path

$env:PYTHONHOME = "$Qgis\apps\Python312"; $env:PYTHONDONTWRITEBYTECODE = '1'
$env:PATH = "$Qgis\bin;$env:PATH"; $env:PROJ_LIB = "$Qgis\share\proj"; $env:GDAL_DATA = "$Qgis\apps\gdal\share\gdal"
$py = "$Qgis\apps\Python312\python.exe"

function Stop-OnFail([string]$Step) { if ($LASTEXITCODE -ne 0) { throw "$Step failed; working files are in $d" } }

Copy-Item -LiteralPath $siteFile -Destination "$d\site.json"
Push-Location $d
try {
  '1/4 reading OpenStreetMap'
  & $py "$s\extract.py" $osm "$d\site.json" data.json | Out-Null; Stop-OnFail 'extract.py'
  & $py "$s\extract.py" $osm "$d\site.json" data_wide.json 450 | Out-Null; Stop-OnFail 'extract.py (location plan)'
  '2/4 preparing geometry'
  & $py "$s\geom.py" | Out-Null; Stop-OnFail 'geom.py'
  '3/4 drawing the sheet'
  & node "$s\render.js" | Out-Null; Stop-OnFail 'render.js'

  '4/4 PNG, PDF and DWG'
  $edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  function Invoke-Edge([string[]]$More, [string]$Page, [string]$File) {
    $prof = Join-Path $d ('edge_' + [guid]::NewGuid().ToString('N').Substring(0, 8))
    $a = @('--headless', '--disable-gpu', '--no-first-run', "--user-data-dir=`"$prof`"") + $More + @("`"$(([Uri]$Page).AbsoluteUri)`"")
    $p = Start-Process $edge -PassThru -ArgumentList $a
    if (-not $p.WaitForExit(120000)) { $p.Kill(); "Edge timed out on $File" }
    for ($i = 0; $i -lt 90 -and -not (Test-Path $File); $i++) { Start-Sleep -Milliseconds 500 }
    Start-Sleep -Seconds 1
  }
  [IO.File]::WriteAllText("$d\view.html", "<!doctype html><body style='margin:0'><img src='$base.svg' style='width:3364px;height:2376px;display:block'>")
  [IO.File]::WriteAllText("$d\print.html", "<!doctype html><meta charset='utf-8'><style>@page{size:841mm 594mm;margin:0}body{margin:0}img{display:block;width:841mm;height:593.5mm}</style><img src='$base.svg'>")
  Invoke-Edge @('--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=3364,2376', "--screenshot=`"$d\$base.png`"") "$d\view.html" "$d\$base.png"
  Invoke-Edge @('--no-pdf-header-footer', "--print-to-pdf=`"$d\$base.pdf`"") "$d\print.html" "$d\$base.pdf"

  if (Test-Path $Acad) {
    function Invoke-Acad([string]$In, [string]$Script, [string]$Log) {
      [IO.File]::WriteAllText("$d\run.scr", ($Script -replace "`r?`n", "`r`n") + "`r`n")
      $p = Start-Process $Acad -ArgumentList "/i `"$In`" /s `"$d\run.scr`" /l en-US" -PassThru -NoNewWindow -RedirectStandardOutput $Log -WorkingDirectory $d
      if (-not $p.WaitForExit(150000)) { $p.Kill(); "AutoCAD timed out on $In" }
      [Text.Encoding]::UTF8.GetString([IO.File]::ReadAllBytes($Log)) -replace "`0", '' -replace [char]8, '' -split "`r?`n"
    }
    Invoke-Acad "$d\$base.dxf" "_.ZOOM`n_E`n_.SAVEAS`n2018`n`"$d\$base.dwg`"`n_.QUIT`n_Y" "$d\save.log" | Out-Null
    foreach ($f in "$base.dxf", "$base.dwg") {
      if (Test-Path "$d\$f") { "$f audit: " + (Invoke-Acad "$d\$f" "_.AUDIT`n_N`n_.QUIT`n_Y" "$d\audit.log" | Where-Object { $_ -match 'Total errors' } | Select-Object -First 1) }
    }
  } else { 'AutoCAD not found: no DWG written and no audit run. Any DWG already in the output folder is now out of date.' }

  foreach ($e in 'svg', 'dxf', 'dwg', 'pdf', 'png') {
    $f = "$d\$base.$e"
    if (Test-Path $f) { Copy-Item -LiteralPath $f -Destination $Out -Force; "wrote $Out\$base.$e" }
    else { "NOT written: $base.$e" }
  }
} finally { Pop-Location }
