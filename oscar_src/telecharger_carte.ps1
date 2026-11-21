param(
    [string]$Destination = (Join-Path $PSScriptRoot "..\OSCAR_v1\carte")
)

$ErrorActionPreference = "Stop"
$minLat = 47.2470; $maxLat = 47.2565
$minLon = -1.6115; $maxLon = -1.5985
$zooms = 15..19

$leafletDir = Join-Path $Destination "leaflet"
$tileDir = Join-Path $Destination "tuiles"
New-Item -ItemType Directory -Force (Join-Path $leafletDir "images"), $tileDir | Out-Null

$base = "https://unpkg.com/leaflet@1.9.4/dist"
foreach ($file in "leaflet.js", "leaflet.css", "images/layers.png", "images/layers-2x.png", "images/marker-icon.png", "images/marker-icon-2x.png", "images/marker-shadow.png") {
    Invoke-WebRequest -UseBasicParsing "$base/$file" -OutFile (Join-Path $leafletDir $file)
}

function Get-TileX([double]$lon, [int]$z) { [int][math]::Floor(($lon + 180) / 360 * [math]::Pow(2, $z)) }
function Get-TileY([double]$lat, [int]$z) {
    $rad = $lat * [math]::PI / 180
    [int][math]::Floor((1 - [math]::Log([math]::Tan($rad) + 1 / [math]::Cos($rad)) / [math]::PI) / 2 * [math]::Pow(2, $z))
}

$count = 0
foreach ($z in $zooms) {
    $x0 = Get-TileX $minLon $z; $x1 = Get-TileX $maxLon $z
    $y0 = Get-TileY $maxLat $z; $y1 = Get-TileY $minLat $z
    foreach ($x in $x0..$x1) {
        $dir = Join-Path $tileDir "$z\$x"
        New-Item -ItemType Directory -Force $dir | Out-Null
        foreach ($y in $y0..$y1) {
            $url = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX=$z&TILEROW=$y&TILECOL=$x"
            Invoke-WebRequest -UseBasicParsing $url -OutFile (Join-Path $dir "$y.jpg")
            $count++
        }
    }
}
Write-Output "$count tuiles telechargees dans $tileDir"
