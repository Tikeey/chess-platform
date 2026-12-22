# Windows PowerShell 5.1 or PowerShell 7. Run only on your own trusted hotspot.
[CmdletBinding()]
param(
    [switch]$LocalOnly,
    [string]$Address,
    [string]$Network
)

$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
$previous = $env:LAN_IP
try {
    $files = @('-f', 'docker-compose.yml')
    if (!$LocalOnly) {
        $wifi = @(Get-NetAdapter -Physical | Where-Object {
            $_.Status -eq 'Up' -and $_.PhysicalMediaType -match '802\.11'
        })
        $addresses = @(Get-NetIPAddress -AddressFamily IPv4 | Where-Object {
            $_.InterfaceIndex -in $wifi.ifIndex -and $_.AddressState -eq 'Preferred' -and
            $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)' -and
            (!$Address -or $_.IPAddress -eq $Address)
        })
        if ($addresses.Count -ne 1) {
            throw 'Connect to your phone Wi-Fi hotspot. For multiple addresses pass -Address followed by the PC Wi-Fi IPv4 address.'
        }
        $env:LAN_IP = $addresses[0].IPAddress
        $profile = Get-NetConnectionProfile -InterfaceIndex $addresses[0].InterfaceIndex
        Write-Host "Wi-Fi: $($profile.Name)  Host: $env:LAN_IP"
        if (!$Network) {
            if ((Read-Host 'Is this your private phone hotspot? Type YES to share the demo over HTTP') -ne 'YES') {
                throw 'Cancelled without changes.'
            }
        } elseif ($Network -ne $profile.Name) {
            throw 'Wi-Fi network changed. Reconnect to the intended hotspot.'
        }
        $files += @('-f', 'compose.lan.yml')
    }
    docker compose @files up -d --no-build --pull never --wait
    if ($LASTEXITCODE) { throw 'Compose startup failed. Check Docker Desktop and the cached images.' }
    $urls = @('http://127.0.0.1:5173')
    if (!$LocalOnly) { $urls += "http://$($env:LAN_IP):5173" }
    $client = New-Object System.Net.WebClient
    $client.Proxy = $null
    try {
        foreach ($url in $urls) {
            $ready = $false
            for ($i=0; $i -lt 15; $i++) {
                try {
                    $ready = ($client.DownloadString("$url/api/health/") | ConvertFrom-Json).status -eq 'ok' -and
                        $client.DownloadString("$url/").Contains('id="root"')
                } catch { $ready = $false }
                if ($ready) { break }
                Start-Sleep -Seconds 1
            }
            if (!$ready) { throw "Check failed at $url. Check docker compose logs frontend backend." }
            Write-Host "Ready: $url" -ForegroundColor Green
        }
    } finally { $client.Dispose() }
    if (!$LocalOnly) {
        Write-Host 'Use the second address on the phone and the other PC. Use demo accounts only.'
        Write-Host 'End sharing: powershell.exe -ExecutionPolicy Bypass -File .\scripts\hotspot.ps1 -LocalOnly'
    }
} finally {
    $env:LAN_IP = $previous
    Pop-Location
}
