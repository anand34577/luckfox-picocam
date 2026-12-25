<#
Starts the video relay (MediaMTX) and edgeai-server (API + dashboard) as detached processes: they keep running after this
window closes. Stop them with .\stop.ps1.   Dashboard: http://<this-pc-ip>:8090

  .\start.ps1              start with the settings in edgeai.env
  .\start.ps1 -NewKey      first create a random dashboard key and store it in edgeai.env

edgeai.env (next to this file, ignored by git) holds one NAME=value per line:
  EDGEAI_API_KEY=...                                   the dashboard and the API ask for this key
  EDGEAI_CAMERA_KEYS=1                                 accept events only from cameras with a camera key (Settings > Keys)
  EDGEAI_CAMERAS=192.168.1.64=viewer:password          camera logins for live video, comma separated

Windows may ask to allow both programs through the firewall: allow on Private networks
(cameras post to :8090; browsers use :8889 TCP and :8189 UDP for WebRTC, :8892 TCP and UDP for QUIC).
#>
param([switch]$NewKey, [switch]$Serve)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$envFile = Join-Path $here 'edgeai.env'

if ($Serve) {   # the detached half: secrets travel in the environment, not on a command line everybody can read
    if (Test-Path $envFile) {
        foreach ($l in Get-Content $envFile) {
            if ($l -match '^\s*(EDGEAI_[A-Z_]+)\s*=\s*(.*?)\s*$') { [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2]) }
        }
    }
    Set-Location $here
    cmd /c "`"$here\edgeai-server.exe`" -addr :8090 -data `"$here\data`" -web `"$here\..\web\dist`" > `"$here\server.log`" 2> `"$here\server.err.log`""
    exit $LASTEXITCODE
}

if (-not (Test-Path "$here\edgeai-server.exe")) { throw 'edgeai-server.exe is missing. Build it once: cd server; go build -o edgeai-server.exe .' }
if (-not (Test-Path "$here\..\web\dist\index.html")) { throw 'The dashboard is not built yet. Once: cd web; npm ci; npm run build' }

$old = if (Test-Path $envFile) { @(Get-Content $envFile) } else { @() }
if ($NewKey) {
    $b = New-Object byte[] 18
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    $key = [Convert]::ToBase64String($b).Replace('+', 'A').Replace('/', 'B')
    $lines = @($old | Where-Object { $_ -notmatch '^\s*EDGEAI_API_KEY\s*=' }) + "EDGEAI_API_KEY=$key"
    [IO.File]::WriteAllLines($envFile, [string[]]$lines)
    $old = $lines
    Write-Host "Dashboard key (also in edgeai.env): $key"
}

& "$here\stop.ps1" | Out-Null
Start-Sleep -Milliseconds 500

function Start-Detached($cmd, $dir) {
    # WMI-created processes are not tied to this console/session
    $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; CurrentDirectory = $dir }
    if ($r.ReturnValue -ne 0) { throw "failed to start: $cmd" }
}

$relay = "$here\..\relay\bin", "$here\mediamtx" | Where-Object { Test-Path "$_\mediamtx.exe" } | Select-Object -First 1
if ($relay) {
    $relay = (Resolve-Path $relay).Path
    Start-Detached "cmd /c `"`"$relay\mediamtx.exe`" `"$relay\mediamtx.yml`" > `"$here\mediamtx.log`" 2>&1`"" $relay
    Start-Sleep -Seconds 1
} else {
    Write-Host 'No video relay yet: events work, live video does not. Get it with ..\relay\get-mediamtx.ps1'
}
Start-Detached "powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$here\start.ps1`" -Serve" $here
Start-Sleep -Seconds 3
if (-not (Get-Process edgeai-server -ErrorAction SilentlyContinue)) { throw "The server did not start. See $here\server.err.log" }
Write-Host 'EdgeAI started. Dashboard: http://localhost:8090  (logs: server.err.log, mediamtx.log)'
if (-not ($old | Where-Object { $_ -match '^\s*EDGEAI_API_KEY\s*=\s*\S' })) {
    Write-Host 'Note: no dashboard key is set, so everybody in this network can open the dashboard and its pictures. Set one: .\start.ps1 -NewKey' -ForegroundColor Yellow
}
