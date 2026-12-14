# Build from a workspace-local setup/tools.lock cache. Run in a fresh PowerShell process.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $root
. .\setup\tree_hash.ps1
. .\port\tools\pipeline.ps1
$tc = "$root\toolchain"
$pins = (Get-Content setup/tools.lock -Raw | ConvertFrom-Json).tools
foreach ($item in $pins) {
    $dir = Join-Path $tc $item.dir
    $expected = if ($item.verify -eq 'tree') { $item.tree_sha256 } else { $item.sha256 }
    if (!(Test-Path (Join-Path $dir $item.check)) -or (Get-Content "$dir\.gb_tool" -Raw).Trim() -ne $expected) {
        throw "Missing or stale local tool: $($item.name)"
    }
}
$pin = $pins | Where-Object name -eq xboxrecomp
$src = (Resolve-Path "$tc\xboxrecomp\$($pin.tree_root)").Path
$tree = Get-GbTreeHash $src
if ($tree.Hash -ne $pin.tree_sha256 -or $tree.Files -ne $pin.tree_files) { throw 'Toolkit tree mismatch' }
$xbe = "$root\game_files\default.xbe"
$null = Assert-GbXbe $xbe
if (Test-Path xboxrecomp\.git) { throw 'Use port\regen.ps1 with a Git toolkit checkout.' }
if (!(Test-Path xboxrecomp)) { Copy-Item -LiteralPath $src -Destination xboxrecomp -Recurse }
$env:LOCALAPPDATA = "$root\private\build-local"
New-Item -ItemType Directory -Force $env:LOCALAPPDATA | Out-Null
$env:Path = "$PSHOME;$env:SystemRoot\system32;$env:SystemRoot"
$python = "$tc\python\python.exe"
$pth = Get-Content "$tc\python\python*._pth"
if (($pth -join '|') -ne 'python314.zip|.|..\capstone|..\..\xboxrecomp') {
    throw 'Configure the workspace copy of python314._pth as described in PROJECT_HANDOFF.md.'
}
& $python -B setup\apply_patch.py xboxrecomp port\patches\0001-backend-batch-ext.patch
if ($LASTEXITCODE) { throw 'Toolkit patch failed' }
Invoke-GbLift -Python @($python,'-B') -Toolkit "$root\xboxrecomp" -Xbe $xbe -PortDir "$root\port" -GenDir "$root\port\src\recomp\gen" -StepCache
$build = "$root\port\build-check"
New-Item -ItemType Directory -Force $build | Out-Null
$llvm = $pins | Where-Object name -eq llvm-mingw
$cfg = @{
    Cmake = Find-GbCmake $tc -FetchedOnly
    LlvmBin = "$tc\llvm-mingw\$($llvm.bin)"
    Ninja = "$tc\ninja\ninja.exe"
    PortDir = "$root\port"
    BuildDir = $build
    Log = "$build\build_log.txt"
    Defines = @{GB_VERSION='0.2.0-dev'}
}
Invoke-GbClangBuild @cfg
