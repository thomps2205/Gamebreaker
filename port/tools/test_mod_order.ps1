# Synthetic folders only. Exercises launcher load order without a disc.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\..\..\setup\mods_lib.ps1"
$dir = Join-Path ([IO.Path]::GetTempPath()) ("gb-order-" + [guid]::NewGuid().ToString('N'))
$names = 'Alpha','Bravo','Charlie','.installing-test'
try {
    foreach ($name in $names) { New-Item -ItemType Directory -Path "$dir\$name" | Out-Null }
    $order = Get-GbModOrder $dir
    if (($order.folder -join ',') -ne 'Alpha,Bravo,Charlie' -or $order.on -contains $false) { throw 'Default order' }
    Set-Content "$dir\load_order.txt" -Encoding ASCII -Value @('Bravo','#Alpha','Bravo','Missing')
    $order = Get-GbModOrder $dir
    if ($order.Count -ne 3 -or ($order.folder -join ',') -ne 'Bravo,Alpha,Charlie' -or ($order.on -join ',') -ne 'True,False,False') { throw 'Explicit order' }
    if (Test-GbModPath 'textures/example.png') { throw 'Valid path rejected' }
    foreach ($path in '../file','C:/file','/file','aux.txt','folder./file') {
        if (!(Test-GbModPath $path)) { throw "Invalid path accepted $path" }
    }
    Write-Host 'PASS: default and explicit mod order, six path checks'
} finally {
    Remove-Item -LiteralPath "$dir\load_order.txt" -ErrorAction SilentlyContinue
    foreach ($name in $names) { [IO.Directory]::Delete("$dir\$name") }
    [IO.Directory]::Delete($dir)
}
