<#
Downloads the video relay (MediaMTX, https://mediamtx.org, MIT licence) into relay\bin and checks it against the published checksum.

  powershell -ExecutionPolicy Bypass -File .\relay\get-mediamtx.ps1
  ... -Version v1.23.0      another version

An existing relay\bin\mediamtx.yml (your cameras) is never overwritten.
#>
param([string]$Version = 'v1.23.0')
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Windows PowerShell downloads many times faster without the progress bar
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
if ($Version -notmatch '^v\d+\.\d+\.\d+$') { throw 'The version looks like v1.23.0' }
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$bin = Join-Path $here 'bin'
$file = "mediamtx_${Version}_windows_amd64.zip"
$base = "https://github.com/bluenviron/mediamtx/releases/download/$Version"
New-Item -ItemType Directory -Force $bin | Out-Null
$zip = Join-Path $bin $file

Write-Host "== downloading $file"
Invoke-WebRequest "$base/$file" -OutFile $zip -UseBasicParsing
$sums = (Invoke-WebRequest "$base/checksums.sha256" -UseBasicParsing).Content
if ($sums -is [byte[]]) { $sums = [Text.Encoding]::ASCII.GetString($sums) }
$line = $sums -split "`n" | Where-Object { $_ -match [regex]::Escape($file) } | Select-Object -First 1
if (-not $line -or ($line.Trim() -split '\s+')[0].ToLower() -ne (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()) {
    Remove-Item $zip
    throw 'The download does not match the published checksum. Run again.'
}
Write-Host '   checksum ok'

Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    foreach ($name in 'mediamtx.exe', 'LICENSE') {
        $entry = $archive.GetEntry($name)
        if ($entry) { [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $bin $name), $true) }
    }
} finally { $archive.Dispose() }
Remove-Item $zip

$cfg = Join-Path $bin 'mediamtx.yml'
if (Test-Path $cfg) { Write-Host "   kept your settings: $cfg" } else { Copy-Item (Join-Path $here 'mediamtx.yml') $cfg }
Write-Host ''
Write-Host "Ready. 1. Add your cameras at the end of $cfg"
Write-Host "       2. Start it:  cd `"$bin`"; .\mediamtx.exe"
Write-Host '       3. Watch:     http://localhost:8889/<name>   (WebRTC)   https://localhost:8892/<name>   (QUIC)'
Write-Host '       Using the EdgeAI server? Skip these and run server\start.ps1: it starts the relay and adds the cameras.'
