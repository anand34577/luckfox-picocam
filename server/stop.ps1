# Stops the relay and the server that start.ps1 started. Copies running from other folders are left alone.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = (Resolve-Path (Join-Path $here '..')).Path.TrimEnd('\') + '\'
Get-Process mediamtx, edgeai-server -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -and $_.Path.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force
Write-Host 'EdgeAI server stopped.'
