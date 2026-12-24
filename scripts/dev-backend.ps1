# Khởi động các service backend cho môi trường phát triển (theo README, bước 4).
# Chỉ chạy service nào chưa lắng nghe cổng; chờ /actuator/health = UP.
# Cách dùng:
#   powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1            # cả năm service
#   powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1 platform   # chỉ platform
#   powershell -ExecutionPolicy Bypass -File scripts\dev-backend.ps1 -Rebuild   # build lại jar
# Yêu cầu: hạ tầng docker đã lên (docker compose -f deploy\docker-compose.yml up -d) và có deploy\.env.
# Secret chỉ đọc từ deploy\.env lúc chạy, không ghi vào script.

param(
    [ValidateSet('master', 'trade', 'logistics', 'finance', 'platform')]
    [string[]]$Services = @('master', 'trade', 'logistics', 'finance', 'platform'),
    [switch]$Rebuild,
    [int]$TimeoutSec = 240
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$envFile = Join-Path $root 'deploy\.env'

if (-not (Test-Path $envFile)) { throw "Thiếu $envFile. Tạo từ deploy\.env.example (xem README, bước 2)." }

# Nạp biến từ deploy\.env vào tiến trình hiện tại (con kế thừa).
Get-Content $envFile | Where-Object { $_ -match '^\s*[A-Z][A-Z0-9_]*=' } | ForEach-Object {
    $k, $v = $_ -split '=', 2
    [Environment]::SetEnvironmentVariable($k.Trim(), $v.Trim(), 'Process')
}

function Get-Required([string]$name) {
    $val = [Environment]::GetEnvironmentVariable($name, 'Process')
    if ([string]::IsNullOrEmpty($val)) { throw "Thiếu biến $name trong deploy\.env" }
    return $val
}

# Cổng và biến riêng của từng service (README, bảng bước 4).
$defs = [ordered]@{
    master    = @{ Port = 8081; Db = 'XNK_DB_PASSWORD_MASTER'; Extra = @('PARTNER_ENCRYPTION_KEY', 'KEYCLOAK_ADMIN_CLIENT_SECRET') }
    trade     = @{ Port = 8082; Db = 'XNK_DB_PASSWORD_TRADE'; Extra = @() }
    logistics = @{ Port = 8083; Db = 'XNK_DB_PASSWORD_LOGISTICS'; Extra = @(); Minio = $true }
    finance   = @{ Port = 8084; Db = 'XNK_DB_PASSWORD_FINANCE'; Extra = @() }
    platform  = @{ Port = 8085; Db = 'XNK_DB_PASSWORD_PLATFORM'; Extra = @(); Minio = $true }
}

function Test-Port([int]$port) {
    return [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
}

function Wait-Healthy([string]$name, [int]$port) {
    $deadline = (Get-Date).AddSeconds($TimeoutSec)
    while ((Get-Date) -lt $deadline) {
        try {
            $h = Invoke-RestMethod "http://localhost:$port/actuator/health" -TimeoutSec 3
            if ($h.status -eq 'UP') { Write-Host "[OK]   $name :$port UP"; return $true }
        } catch { }
        Start-Sleep -Seconds 3
    }
    Write-Warning "$name :$port chưa UP sau $TimeoutSec giây. Xem cửa sổ log của service."
    return $false
}

$env:REDIS_PASSWORD = Get-Required 'REDIS_PASSWORD'
$env:KAFKA_BOOTSTRAP_SERVERS = 'localhost:29092'

$failed = @()
foreach ($name in $Services) {
    $d = $defs[$name]
    if (Test-Port $d.Port) { Write-Host "[SKIP] $name :$($d.Port) đã chạy"; continue }

    $jar = Join-Path $backend "$name-service\target\$name-service-0.1.0-SNAPSHOT.jar"
    if ($Rebuild -or -not (Test-Path $jar)) {
        Write-Host "[BUILD] $name-service ..."
        Push-Location $backend
        try {
            & .\mvnw.cmd -pl "$name-service" -am package -DskipTests -q
            if ($LASTEXITCODE -ne 0) { throw "Build $name-service thất bại" }
        } finally { Pop-Location }
    }

    $env:DB_PASSWORD = Get-Required $d.Db
    foreach ($x in $d.Extra) { [void](Get-Required $x) }
    if ($d.Minio) {
        $env:MINIO_ACCESS_KEY = Get-Required 'MINIO_ROOT_USER'
        $env:MINIO_SECRET_KEY = Get-Required 'MINIO_ROOT_PASSWORD'
    }

    Write-Host "[START] $name :$($d.Port)"
    Start-Process powershell -WorkingDirectory $backend -ArgumentList '-NoExit', '-Command', "`$host.UI.RawUI.WindowTitle='xnk-$name'; java -jar '$jar'"

    # master phải lên trước vì các service khác lấy quyền từ master.
    if ($name -eq 'master' -or $Services.Count -eq 1) {
        if (-not (Wait-Healthy $name $d.Port)) { $failed += $name }
    }
}

foreach ($name in $Services) {
    if ($name -eq 'master' -and $Services.Count -gt 1) { continue }
    if (-not (Wait-Healthy $name $defs[$name].Port)) { if ($failed -notcontains $name) { $failed += $name } }
}

if ($failed.Count -gt 0) { Write-Error "Service lỗi: $($failed -join ', ')"; exit 1 }
Write-Host 'Backend sẵn sàng. Chạy giao diện: cd frontend; npm start'
