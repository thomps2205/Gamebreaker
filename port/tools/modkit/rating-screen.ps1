# Drive only the development window launched by rating-study.js. Retain captures
# inside its disposable profile. Only measurements leave that directory.
param(
    [Parameter(Mandatory)][int]$GameId,
    [Parameter(Mandatory)][string]$ProfileHome,
    [Parameter(Mandatory)][string]$ReferenceHome,
    [switch]$CloseOnExit
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$privateDir = Join-Path $root 'private'
foreach ($location in $ProfileHome,$ReferenceHome) {
    $homeDir = Get-Item -LiteralPath $location
    if (!$homeDir.PSIsContainer -or $homeDir.Parent.Parent.FullName -ne $privateDir -or
        $homeDir.Parent.Name -notlike 'rating-study-*' -or $homeDir.Name -notin 'original','sandbox' -or
        (($homeDir.Attributes -bor $homeDir.Parent.Attributes -bor $homeDir.Parent.Parent.Attributes) -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Use a disposable rating-study profile in this checkout'
    }
}
$game = Get-Process -Id $GameId
if ($game.Path -ne (Join-Path $root 'port/build-check/gamebreaker.exe')) {
    throw 'Wrong executable'
}
$folder = Join-Path $ProfileHome 'screenshots'
Add-Type -AssemblyName System.Drawing,System.Runtime.WindowsRuntime
Add-Type @'
using System;
using System.Runtime.InteropServices;
public class RatingWindow {
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, int message, IntPtr key, IntPtr flags);
}
'@
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (!$engine) { throw 'Windows OCR unavailable' }
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Length -eq 1 -and
    $_.GetGenericArguments().Length -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation'+[char]96+'1')
} | Select-Object -First 1
function Await($operation, $type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null,@($operation))
    $task.Wait()
    $task.Result
}
function Press([int]$key) {
    $game.Refresh()
    if ($game.HasExited -or !$game.MainWindowHandle) { throw 'Research window unavailable' }
    if (![RatingWindow]::PostMessage($game.MainWindowHandle,256,[IntPtr]$key,[IntPtr]1)) { throw 'Key down failed' }
    Start-Sleep -Milliseconds 125
    if (![RatingWindow]::PostMessage($game.MainWindowHandle,257,[IntPtr]$key,[IntPtr]1)) { throw 'Key up failed' }
}
function Capture {
    $previous = @(Get-ChildItem -LiteralPath $folder -Filter *.png)
    Press 123 # F12 captures the game render target
    $until = [datetime]::UtcNow.AddSeconds(4)
    do {
        Start-Sleep -Milliseconds 180
        $file = Get-ChildItem -LiteralPath $folder -Filter *.png | Where-Object {
            $_.FullName -notin $previous.FullName -and $_.Length -gt 0
        } | Select-Object -First 1
    } until ($file -or [datetime]::UtcNow -gt $until)
    if (!$file) { throw 'Game capture timed out' }
    $inputFile = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($file.FullName)) ([Windows.Storage.StorageFile])
    $stream = Await ($inputFile.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime])
    try {
        $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime])
        try {
            $ocr = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult,Windows.Foundation,ContentType=WindowsRuntime])
            return @{file=$file.FullName; ocr=$ocr}
        } finally { $bitmap.Dispose() }
    } finally { $stream.Dispose() }
}
function Wait-Screen([string]$pattern,[int]$seconds) {
    $until = [datetime]::UtcNow.AddSeconds($seconds)
    do {
        try {
            $frame = Capture
            if ($frame.ocr.Text -match $pattern) { return $frame }
        } catch {
            if ($_.Exception.Message -ne 'Game capture timed out' -or $game.HasExited) { throw }
        }
        Start-Sleep -Milliseconds 500
    } until ([datetime]::UtcNow -gt $until)
    throw "Expected screen marker missing ($pattern)"
}
function Measure-Panel($frame) {
    $bitmap = [Drawing.Bitmap]::new($frame.file)
    try {
        if ($bitmap.Width -ne 1280 -or $bitmap.Height -ne 960) { throw 'Uncalibrated capture size' }
        $words = @($frame.ocr.Lines | ForEach-Object {$_.Words})
        $labels = 'Shots','Dunks','Power','Blocks','Steals','Handles','Rebounds'
        # The CPU cycles through its roster during player selection. Read
        # the human-controlled home panel for both the target and teammate.
        $start = 700
        $nameStart = 850
        $player = @($words | Where-Object {
            $_.BoundingRect.X -ge $nameStart -and $_.BoundingRect.X -lt $nameStart+375 -and
            $_.BoundingRect.Y -ge 195 -and $_.BoundingRect.Y -lt 285
        } | ForEach-Object { $_.Text.ToLowerInvariant() -replace '[^a-z]','' }) -join ' '
        if (!$player.Trim()) { throw 'Missing player identity' }
        $bars = [ordered]@{}
        $hashes = @()
        $template = Join-Path $ReferenceHome 'meter-labels.json'
        $calibrating = !(Test-Path -LiteralPath $template)
        if ($calibrating -and $ReferenceHome -ne $ProfileHome) { throw 'Missing stock calibration' }
        for ($i=0; $i -lt $labels.Length; $i++) {
            $y = 245 + 86*$i
            if ($calibrating) {
                $anchor = @($words | Where-Object {
                    $_.Text -eq $labels[$i] -and $_.BoundingRect.X -gt $start-45 -and
                    $_.BoundingRect.X -lt $start+40 -and [Math]::Abs($_.BoundingRect.Y-($y+14)) -lt 10
                })
                if ($anchor.Count -ne 1) { throw "Missing home $($labels[$i]) label" }
            }
            # A hash of the opaque label pixels survives OCR word grouping
            # changes caused by the CPU's animated half of the screen.
            $mask = New-Object 'System.Collections.Generic.List[byte]'
            for ($dy=8; $dy -lt 45; $dy+=2) {
                for ($x=660; $x -lt 831; $x+=2) {
                    $p = $bitmap.GetPixel($x, $y+$dy)
                    $mask.Add([byte]($p.R -eq 131 -and $p.G -eq 148 -and $p.B -eq 223))
                }
            }
            if (!$mask.Contains(1)) { throw 'Missing meter label pixels' }
            $sha = [Security.Cryptography.SHA256]::Create()
            try { $hashes += [Convert]::ToBase64String($sha.ComputeHash($mask.ToArray())) }
            finally { $sha.Dispose() }
            $filled = 0
            for ($j=0; $j -lt 5; $j++) {
                $pixel = $bitmap.GetPixel($start+7+20*$j,$y)
                if ($pixel.R -ge 170 -and $pixel.R -gt 1.4*$pixel.G -and $pixel.G -gt 1.8*$pixel.B) {
                    if ($filled -ne $j) { throw 'Non-contiguous meter' }
                    $filled++
                }
            }
            $bars[$labels[$i]] = $filled
        }
        if ($calibrating) {
            $hashes | ConvertTo-Json | Set-Content -LiteralPath $template
        } else {
            $stockHashes = Get-Content -Raw -LiteralPath $template | ConvertFrom-Json
            if (($stockHashes -join ',') -ne ($hashes -join ',')) { throw 'Label pixels differ from stock' }
        }
        return @{player=$player; bars=$bars}
    } finally { $bitmap.Dispose() }
}
function Read-Panel {
    for ($attempt=0; $attempt -lt 6; $attempt++) {
        try { return Measure-Panel (Capture) }
        catch { if ($attempt -eq 5) { throw }; Start-Sleep -Milliseconds 400 }
    }
}
try {
    $null = New-Item -ItemType Directory -Force -Path $folder
    $deadline = [datetime]::UtcNow.AddSeconds(30)
    do {
        Start-Sleep -Milliseconds 250
        $game.Refresh()
    } until ($game.MainWindowHandle -or $game.HasExited -or [datetime]::UtcNow -gt $deadline)
    Start-Sleep -Seconds 7
    $null = Wait-Screen '\bSTART\b' 45
    Press 13
    $null = Wait-Screen 'Play It' 20
    # Play It, pickup, default difficulty, home, enter name, No, accept.
    # START confirms the setup and advances through the cheat entry screen.
    # The two final A presses accept the displayed teams.
    foreach ($key in 75,75,75,40,75,40,75,13,13,75,75) {
        Press $key
        Start-Sleep -Milliseconds 1700
        if ($key -eq 13) { Start-Sleep -Milliseconds 1700 }
    }
    $first = Read-Panel
    Press 40
    Start-Sleep -Milliseconds 1200
    $teammate = Read-Panel
    if ($teammate.player -eq $first.player) { throw 'Teammate control did not change selection' }
    Press 38
    Start-Sleep -Milliseconds 1200
    $second = Read-Panel
    if ($first.player -ne $second.player -or
        (ConvertTo-Json $first.bars) -ne (ConvertTo-Json $second.bars)) {
        throw 'Unstable player or meter readings'
    }
    @{home=$second; teammate=$teammate} | ConvertTo-Json -Depth 4 -Compress | Set-Content -LiteralPath (Join-Path $ProfileHome 'selection.json') -Encoding UTF8
} finally {
    if ($CloseOnExit -and !$game.HasExited) { $null = $game.CloseMainWindow() }
}
