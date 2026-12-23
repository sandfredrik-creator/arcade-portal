# Zero-dependency local HTTP server for ISO PAC-MAN 3D
# Serves the game on localhost AND your local Wi-Fi IP so iPads and phones can play too!
param(
  [int]$Port = 8080,
  [switch]$OpenBrowser
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Listener = New-Object System.Net.HttpListener

# Try LAN-accessible wildcard first, fall back to localhost if non-elevated
$LanReady = $false
try {
  $Listener.Prefixes.Add("http://+:$Port/")
  $Listener.Start()
  $LanReady = $true
} catch {
  $Listener = New-Object System.Net.HttpListener
  $Listener.Prefixes.Add("http://localhost:$Port/")
  $Listener.Prefixes.Add("http://127.0.0.1:$Port/")
  $Listener.Start()
}

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".mjs"  = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".wav"  = "audio/wav"
  ".png"  = "image/png"
  ".svg"  = "image/svg+xml"
  ".md"   = "text/markdown; charset=utf-8"
}

Write-Host "ISO PAC-MAN 3D server running at: http://localhost:$Port/" -ForegroundColor Cyan
if ($LanReady) {
  $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
    Select-Object -ExpandProperty IPAddress
  foreach ($ip in $ips) {
    Write-Host "  Play on iPad/Phone (same Wi-Fi): http://${ip}:$Port/" -ForegroundColor Green
  }
} else {
  Write-Host "  Tip: Run as Administrator to allow iPad/Phone LAN connections, or deploy to any static host." -ForegroundColor Yellow
}
Write-Host "Press Ctrl+C to stop." -ForegroundColor DarkGray

if ($OpenBrowser) {
  Start-Process "http://localhost:$Port/"
}

try {
  while ($Listener.IsListening) {
    $ctx = $Listener.GetContext()
    $reqPath = [System.Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath.TrimStart('/'))
    if ([string]::IsNullOrWhiteSpace($reqPath)) { $reqPath = "index.html" }

    $safePath = $reqPath -replace '/', [System.IO.Path]::DirectorySeparatorChar
    $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $safePath))
    if (Test-Path $fullPath -PathType Container) {
      $fullPath = Join-Path $fullPath "index.html"
    }

    if (-not $fullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $fullPath -PathType Leaf)) {
      $ctx.Response.StatusCode = 404
      $bytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      $ctx.Response.Close()
      continue
    }

    try {
      $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
      $ctx.Response.ContentType = if ($MimeTypes.ContainsKey($ext)) { $MimeTypes[$ext] } else { "application/octet-stream" }
      $ctx.Response.Headers.Add("Cache-Control", "no-cache")
      $bytes = [System.IO.File]::ReadAllBytes($fullPath)
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } catch {
      # Client aborted/disconnected mid-transfer (e.g. rapid iframe navigation)
    } finally {
      try { $ctx.Response.Close() } catch {}
    }
  }
} finally {
  $Listener.Stop()
  $Listener.Close()
}
