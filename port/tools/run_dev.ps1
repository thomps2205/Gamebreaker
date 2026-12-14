# Run the local build with a separate profile. No launcher, setup or updates.
param([switch]$Mods, [ValidateRange(0,600)][int]$SmokeSeconds = 0, [string]$ProbeIndex,
      [switch]$DumpTextures, [ValidateSet('build-mingw','build-check')][string]$Build = 'build-mingw')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$exe = Join-Path $root "port\$Build\gamebreaker.exe"
if (!(Test-Path $exe -PathType Leaf)) { throw "Build missing at $exe" }
. "$root\port\tools\pipeline.ps1"
$null = Assert-GbXbe "$root\game_files\default.xbe"
$profileDir = Join-Path $root 'private\dev'
if ($SmokeSeconds) { $profileDir = Join-Path $root ("private\smoke-" + [guid]::NewGuid().ToString('N')) }
foreach ($dir in @("$root\private", $profileDir, "$profileDir\logs", "$profileDir\saves", "$profileDir\mods", "$profileDir\screenshots")) {
    if (!(Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
    if ((Get-Item -LiteralPath $dir).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked profile directory: $dir" }
}
$start = New-Object Diagnostics.ProcessStartInfo
if ($ProbeIndex) {
    if (!$SmokeSeconds) { throw 'Texture probe requires a disposable smoke run' }
    $fp = (Import-Csv -LiteralPath $ProbeIndex -Delimiter "`t" | Select-Object -First 1).fingerprint
    if ($fp -notmatch '^[0-9a-f]{16}$') { throw 'Invalid texture index' }
    Add-Type -AssemblyName System.Drawing
    foreach ($name in 'Alpha','Bravo') {
        $dir = New-Item -ItemType Directory -Path "$profileDir\mods\$name\textures"
        $pixel = New-Object Drawing.Bitmap 4,4
        try { $pixel.Save("$dir\$fp.png", [Drawing.Imaging.ImageFormat]::Png) }
        finally { $pixel.Dispose() }
    }
    Set-Content "$profileDir\mods\load_order.txt" -Encoding ASCII -Value @('Bravo','Alpha')
    $Mods = [switch]$true
}
$start.FileName = $exe
$start.WorkingDirectory = $root
$start.UseShellExecute = $false
foreach ($key in @($start.EnvironmentVariables.Keys)) {
    if ($key -match '^(GB_|RECOMP_)') { $start.EnvironmentVariables.Remove($key) }
}
$vars = @{ GB_SAVE_DIR="$profileDir\saves"; GB_LOG_DIR="$profileDir\logs"
    GB_MODS_DIR="$profileDir\mods"; GB_SCREENSHOT_DIR="$profileDir\screenshots"
    GB_MODS=[string][int]$Mods.IsPresent; GB_GAME_HZ='60'
    GB_AUDIO_TICK='1'; GB_AUDIO_LEAD_MS='40'; GB_AUDIO_WAIT='1'; GB_AUDIO_GUARD='1' }
if ($DumpTextures) { $vars.GB_TEXTURE_DUMP='1' }
if ($Build -eq 'build-check') {
    $vars.LOCALAPPDATA = $profileDir
    $vars.PATH = "$env:SystemRoot\System32;$env:SystemRoot"
}
if ($SmokeSeconds) {
    $start.RedirectStandardError = $true
    $start.RedirectStandardOutput = $true
    $vars.GB_SKIP_INTRO='1'
    $vars.GB_AUDIO_VOLUME='0'
    $vars.GB_DEMO_DELAY='5'
    $vars.GB_PAUSE_BACKGROUND='0'
}
foreach ($key in $vars.Keys) { $start.EnvironmentVariables[$key]=$vars[$key] }
Write-Host "Profile $profileDir"
$p = [Diagnostics.Process]::Start($start)
if (!$SmokeSeconds) { Write-Host "Started game PID $($p.Id)"; return }
$logPath = "$profileDir\logs\game.log"
$stream = [IO.File]::Create($logPath)
try {
    $capture = $p.StandardError.BaseStream.CopyToAsync($stream)
    $discard = $p.StandardOutput.BaseStream.CopyToAsync([IO.Stream]::Null)
    if ($p.WaitForExit($SmokeSeconds * 1000)) { throw "Early exit $($p.ExitCode)" }
    $p.Refresh()
    $responding = $p.Responding -and ($p.MainWindowHandle -ne 0)
    if (!$p.CloseMainWindow() -or !$p.WaitForExit(15000)) { throw "Close pending for PID $($p.Id)" }
    $capture.Wait()
    $discard.Wait()
} finally { $stream.Dispose() }
$log = Get-Content $logPath -Raw
if (!$responding -or $p.ExitCode -ne 0 -or $log -notmatch 'D3D11\] back end up' -or $log -match 'Failed to resolve|start-up failed|APU FAILED') {
    throw "Check game.log. Responding=$responding exit=$($p.ExitCode)"
}
if ($ProbeIndex) {
    if ($log -notmatch "texture $fp from Bravo " -or $log -notmatch "Bravo\\textures\\$fp\.png used, Alpha\\textures\\$fp\.png passed over") {
        throw 'Texture replacement or conflict resolution failed'
    }
    Write-Host 'PASS: synthetic texture loaded from the higher priority mod'
}
Write-Host "PASS: D3D11 startup, responsive window after $SmokeSeconds seconds, exit 0"
