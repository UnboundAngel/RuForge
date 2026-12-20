<#!
  Draws every MSIX logo and tile, at every scale the Store asks for, from the app icon.
  Called by scripts/build-msix.mjs; run it alone with -Source <png> -OutDir <folder>.
#>
param(
  [Parameter(Mandatory = $true)][string]$Source,
  [Parameter(Mandatory = $true)][string]$OutDir
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$icon = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $Source))
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

function Save-Asset([string]$name, [int]$w, [int]$h, [double]$fill) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)
  $side = [int][Math]::Round([Math]::Min($w, $h) * $fill)
  $x = [int](($w - $side) / 2)
  $y = [int](($h - $side) / 2)
  $g.DrawImage($icon, $x, $y, $side, $side)
  $g.Dispose()
  $bmp.Save((Join-Path $OutDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}

# Base size, icon share of the shorter side. Tiles keep margin so the rounded square never touches the edge.
$scaled = @(
  @{ Name = "Square44x44Logo"; W = 44; H = 44; Fill = 1.0 },
  @{ Name = "Square150x150Logo"; W = 150; H = 150; Fill = 0.6 },
  @{ Name = "Wide310x150Logo"; W = 310; H = 150; Fill = 0.6 },
  @{ Name = "SmallTile"; W = 71; H = 71; Fill = 0.7 },
  @{ Name = "LargeTile"; W = 310; H = 310; Fill = 0.55 },
  @{ Name = "StoreLogo"; W = 50; H = 50; Fill = 1.0 },
  @{ Name = "SplashScreen"; W = 620; H = 300; Fill = 0.5 }
)
$scales = @(100, 125, 150, 200, 400)

foreach ($a in $scaled) {
  foreach ($s in $scales) {
    $w = [int][Math]::Round($a.W * $s / 100)
    $h = [int][Math]::Round($a.H * $s / 100)
    Save-Asset "$($a.Name).scale-$s.png" $w $h $a.Fill
  }
}

# Taskbar, Start list and Explorer pick these by pixel size; unplated ones sit on the taskbar without a backplate.
foreach ($t in @(16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256)) {
  Save-Asset "Square44x44Logo.targetsize-$t.png" $t $t 1.0
  Save-Asset "Square44x44Logo.targetsize-$($t)_altform-unplated.png" $t $t 1.0
  Save-Asset "Square44x44Logo.targetsize-$($t)_altform-lightunplated.png" $t $t 1.0
}

$icon.Dispose()
$count = (Get-ChildItem -LiteralPath $OutDir -Filter *.png).Count
Write-Host "Hint: wrote $count logo and tile images to $OutDir; pack them with node scripts/build-msix.mjs."
