param(
    [ValidateSet('LocalhostRun', 'Cloudflare')]
    [string]$Provider = 'LocalhostRun',
    [string]$CloudflaredPath = '',
    [int]$Port = 5001
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$runtimeDir = Join-Path $projectRoot '.local'
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
if (-not $CloudflaredPath) { $CloudflaredPath = Join-Path $runtimeDir 'cloudflared.exe' }
if ($Provider -eq 'Cloudflare' -and -not (Test-Path -LiteralPath $CloudflaredPath)) {
    throw 'Install cloudflared from https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/ and pass -CloudflaredPath, or put cloudflared.exe in .local.'
}
if ($Provider -eq 'Cloudflare') { $CloudflaredPath = (Resolve-Path -LiteralPath $CloudflaredPath).Path }
$serverEnv = Join-Path $projectRoot 'server/.env'
if (-not (Test-Path -LiteralPath $serverEnv)) { throw 'Configure server/.env first; see server/.env.example.' }

function Test-CameraApi([string]$Origin) {
    try {
        $health = Invoke-RestMethod -Uri "$Origin/health" -TimeoutSec 15
        return $health.status -eq 'ok' -and $health.service -eq 'fallguard-livekit'
    } catch { return $false }
}

function Set-AppOrigin([string]$Origin) {
    $envPath = Join-Path $projectRoot '.env.local'
    $existing = if (Test-Path -LiteralPath $envPath) { [IO.File]::ReadAllText($envPath) } else { '' }
    $line = "EXPO_PUBLIC_LIVEKIT_API_URL=$Origin"
    if ($existing -match '(?m)^EXPO_PUBLIC_LIVEKIT_API_URL=') {
        $updated = [regex]::Replace($existing, '(?m)^EXPO_PUBLIC_LIVEKIT_API_URL=[^\r\n]*', $line)
    } else { $updated = $existing.TrimEnd() + "`n$line`n" }
    if ($updated -ne $existing) {
        if (Test-Path -LiteralPath $envPath) { Copy-Item -LiteralPath $envPath -Destination (Join-Path $runtimeDir 'app-env.previous') -Force }
        [IO.File]::WriteAllText($envPath, $updated, [Text.UTF8Encoding]::new($false))
    }
}

$origin = "http://127.0.0.1:$Port"
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
$startedApi = $null
$startedTunnel = $null
try {
    if (-not (Test-CameraApi $origin)) {
        $nodePath = (Get-Command node -ErrorAction Stop).Source
        $startedApi = Start-Process -FilePath $nodePath -ArgumentList @("--env-file=`"$serverEnv`"", 'server/livekit-server.js') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtimeDir "api-$stamp.log") -RedirectStandardError (Join-Path $runtimeDir "api-$stamp.error.log")
        $ready = $false
        for ($attempt = 0; $attempt -lt 20; $attempt++) {
            if ($startedApi.HasExited) { throw 'Backend exited. Check the latest .local/api-*.error.log.' }
            if (Test-CameraApi $origin) { $ready = $true; break }
            Start-Sleep -Milliseconds 500
        }
        if (-not $ready) { throw "Backend did not start on port $Port. Check PORT in server/.env and the latest .local/api-*.error.log." }
    }

    $statePath = Join-Path $runtimeDir 'livekit-demo.json'
    $publicOrigin = $null
    if (Test-Path -LiteralPath $statePath) {
        $previous = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        $tunnelProcess = Get-Process -Id $previous.tunnelPid -ErrorAction SilentlyContinue
        $processName = if ($Provider -eq 'Cloudflare') { 'cloudflared' } else { 'ssh' }
        if ($previous.provider -eq $Provider -and $previous.port -eq $Port -and $tunnelProcess -and $tunnelProcess.ProcessName -eq $processName -and (Test-CameraApi $previous.origin)) {
            $publicOrigin = $previous.origin
        }
    }
    if (-not $publicOrigin) {
        $tunnelLog = Join-Path $runtimeDir "tunnel-$stamp.log"
        $tunnelOutput = Join-Path $runtimeDir "tunnel-$stamp.out.log"
        if ($Provider -eq 'Cloudflare') {
            $tunnelExe = $CloudflaredPath
            $tunnelArgs = @('tunnel', '--url', $origin, '--no-autoupdate', '--protocol', 'http2', '--no-prechecks')
            $urlPattern = 'https://[a-z0-9-]+\.trycloudflare\.com'
        } else {
            $tunnelExe = (Get-Command ssh -ErrorAction Stop).Source
            $tunnelArgs = @('-T', '-o', 'StrictHostKeyChecking=accept-new', '-o', 'BatchMode=yes', '-o', 'ServerAliveInterval=30', '-o', 'ExitOnForwardFailure=yes', '-R', "80:127.0.0.1:$Port", 'nokey@localhost.run', '--', '--output', 'json')
            $urlPattern = 'https://[a-z0-9-]+(?:\.app)?\.lhr\.life'
        }
        $startedTunnel = Start-Process -FilePath $tunnelExe -ArgumentList $tunnelArgs -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $tunnelOutput -RedirectStandardError $tunnelLog
        $deadline = (Get-Date).AddSeconds(90)
        for ($attempt = 0; $attempt -lt 60; $attempt++) {
            if ((Get-Date) -gt $deadline) { break }
            if ($startedTunnel.HasExited) { throw 'Tunnel exited. Check the latest .local/tunnel-*.log.' }
            $log = (Get-Content -LiteralPath $tunnelLog -Raw -ErrorAction SilentlyContinue) + (Get-Content -LiteralPath $tunnelOutput -Raw -ErrorAction SilentlyContinue)
            $urls = [regex]::Matches($log, $urlPattern)
            if ($urls.Count -gt 0) {
                $candidate = $urls[$urls.Count - 1].Value
                if (Test-CameraApi $candidate) { $publicOrigin = $candidate; break }
            }
            Start-Sleep -Seconds 1
        }
        if (-not $publicOrigin) { throw 'Tunnel has not become reachable. App URL was not changed; check .local/tunnel-*.log.' }
        @{ origin = $publicOrigin; provider = $Provider; port = $Port; tunnelPid = $startedTunnel.Id; apiPid = if ($startedApi) { $startedApi.Id } else { $null } } | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding utf8
    }
    Set-AppOrigin $publicOrigin
    Write-Output "LiveKit API ready: $publicOrigin"
    Write-Output 'Updated .env.local. Start/restart Metro: npx expo start --dev-client --clear'
    Write-Output 'An existing standalone APK keeps its old URL and needs a new build.'
    Write-Output 'Keep this computer awake. This temporary tunnel is for development; use a stable HTTPS domain for daily use.'
} catch {
    # Stop only processes created by this invocation, never existing user services.
    if ($startedTunnel -and -not $startedTunnel.HasExited) { $startedTunnel.Kill() }
    if ($startedApi -and -not $startedApi.HasExited) { $startedApi.Kill() }
    throw
}
