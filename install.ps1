<#
PicoCam guided installer for Windows. Nothing to download first; paste this into PowerShell:

  irm https://raw.githubusercontent.com/anand34577/luckfox-picocam/main/install.ps1 | iex

It finds the board (USB cable or network), offers to give your PC the address it needs, downloads the newest release, checks it
and installs it. Set $env:PICOCAM_BOARD = '192.168.1.64' first to skip the search.
#>
function Install-PicoCam {
    $ErrorActionPreference = 'Stop'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $repo = 'anand34577/luckfox-picocam'
    $usb = '172.32.0.93'

    function Test-Port([string]$ip, [int]$port) {
        $c = New-Object Net.Sockets.TcpClient
        try { return $c.ConnectAsync($ip, $port).Wait(2000) -and $c.Connected } catch { return $false } finally { $c.Close() }
    }
    function Get-UsbLink {   # the board shows up as a USB network adapter ("Remote NDIS ...")
        Get-NetAdapter -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -match 'NDIS' } | Select-Object -First 1
    }

    Write-Host ''
    Write-Host 'PicoCam installer' -ForegroundColor Cyan
    Write-Host ''
    if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
        Write-Host 'Windows needs its SSH client for this: Settings > Apps > Optional features > Add a feature > "OpenSSH Client".' -ForegroundColor Yellow
        Write-Host 'Install it, open a new PowerShell window and run this again.'
        return
    }

    # ---- 1. find the board
    $board = $env:PICOCAM_BOARD
    if (-not $board) {
        Write-Host '1/3  Looking for the board on the USB cable...'
        while (-not $board) {
            if (Test-Port $usb 22) { $board = $usb; break }
            $link = Get-UsbLink
            $has = $link -and (Get-NetIPAddress -InterfaceIndex $link.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -like '172.32.0.*' })
            if ($link -and -not $has) {
                Write-Host "     Found it: $($link.InterfaceDescription). Your PC still needs an address on this cable (172.32.0.100)."
                if ((Read-Host '     Set it now? Windows asks for permission [Y/n]') -notmatch '^[nN]') {
                    $i = $link.ifIndex
                    $cmd = "Remove-NetIPAddress -InterfaceIndex $i -AddressFamily IPv4 -Confirm:`$false -ErrorAction SilentlyContinue; New-NetIPAddress -InterfaceIndex $i -IPAddress 172.32.0.100 -PrefixLength 24"
                    try { Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile', '-Command', $cmd } catch { Write-Host '     Permission was not given.' }
                    Start-Sleep -Seconds 4
                    if (Test-Port $usb 22) { $board = $usb; break }
                }
            }
            Write-Host "     The board does not answer at $usb." -ForegroundColor Yellow
            Write-Host '     - USB: use a data cable (many only charge) and wait 30 seconds after plugging in.'
            Write-Host '     - Network cable: look up the address of the board in your router.'
            $a = (Read-Host '     Press Enter to look again, type the address of the board, or q to stop').Trim()
            if ($a -eq 'q') { return }
            if ($a) {
                if (Test-Port $a 22) { $board = $a } else { Write-Host "     Nothing answers at $a (SSH, port 22)." -ForegroundColor Yellow }
            }
        }
    }
    if ($board -notmatch '^[A-Za-z0-9.\-]+$') { throw 'That is not an address.' }
    Write-Host "     Board: $board" -ForegroundColor Green

    # ---- 2. download and install (tools/deploy.ps1 of the project does the work)
    Write-Host ''
    Write-Host '2/3  Installing. When asked for a password, type: luckfox   (nothing appears while you type)'
    Write-Host '     If PicoCam ran on this board before, it is the admin password you chose.'
    $dir = Join-Path $env:LOCALAPPDATA 'PicoCam\picocam'
    New-Item -ItemType Directory -Force "$dir\tools" | Out-Null
    Invoke-WebRequest "https://raw.githubusercontent.com/$repo/main/picocam/tools/deploy.ps1" -OutFile "$dir\tools\deploy.ps1" -UseBasicParsing
    & powershell -NoProfile -ExecutionPolicy Bypass -File "$dir\tools\deploy.ps1" -Board $board
    if ($LASTEXITCODE -eq 3) {
        Write-Host ''
        Write-Host '     This board has little room: installing the small package (no demo AI models). Same password again.'
        & powershell -NoProfile -ExecutionPolicy Bypass -File "$dir\tools\deploy.ps1" -Board $board -Lite
    }
    if ($LASTEXITCODE -ne 0) { Write-Host 'Not installed. The message above says why; run the same line again when it is fixed.' -ForegroundColor Red; return }

    # ---- 3. first start
    Write-Host ''
    Write-Host '3/3  Waiting for the camera to start (up to two minutes)...'
    foreach ($n in 1..40) {
        foreach ($p in 80, 8080) {
            if (Test-Port $board $p) {
                $url = "http://$board" + $(if ($p -ne 80) { ":$p" }) + '/'
                Write-Host "     Ready: $url   Choose your admin password there." -ForegroundColor Green
                Start-Process $url
                return
            }
        }
        Start-Sleep -Seconds 2
    }
    Write-Host "     It is taking longer than usual. Open http://$board/ in a minute." -ForegroundColor Yellow
    Write-Host "     Still nothing? https://github.com/$repo/blob/main/docs/TROUBLESHOOTING.md"
}
Install-PicoCam
