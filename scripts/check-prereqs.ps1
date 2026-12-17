# Kiểm tra điều kiện tiên quyết để phát triển XNK (research.md R1, R2; plan.md Technical Context).
# Cách dùng:  powershell -ExecutionPolicy Bypass -File scripts\check-prereqs.ps1
# Thoát với mã 0 nếu mọi kiểm tra bắt buộc đạt, mã 1 nếu có lỗi.

$ErrorActionPreference = 'Stop'

# Yêu cầu tối thiểu. Các giá trị lấy từ hướng dẫn nâng cấp ng-zorro-antd 22 và plan.md.
$JavaMinMajor = 21
$DockerMinMemGb = 8

$results = New-Object System.Collections.Generic.List[object]

function Add-Result {
    param([string]$Name, [string]$Status, [string]$Detail)
    $results.Add([pscustomobject]@{ Kiểm = $Name; 'Trạng thái' = $Status; 'Chi tiết' = $Detail })
}

# Chuyển "22.24.0" thành object so sánh được. Trả về $null nếu không đọc được.
function Parse-Version([string]$text) {
    if ($text -match '(\d+)\.(\d+)\.(\d+)') {
        return [pscustomobject]@{ Major = [int]$Matches[1]; Minor = [int]$Matches[2]; Patch = [int]$Matches[3]; Text = $Matches[0] }
    }
    return $null
}

# --- Node.js: ng-zorro-antd 22 yêu cầu >= 22.22.3, hoặc >= 24.15.0, hoặc >= 26.0.0.
function Test-NodeVersion([pscustomobject]$v) {
    if ($v.Major -eq 22) { return ($v.Minor -gt 22) -or ($v.Minor -eq 22 -and $v.Patch -ge 3) }
    if ($v.Major -eq 24) { return ($v.Minor -gt 15) -or ($v.Minor -eq 15 -and $v.Patch -ge 0) }
    return $v.Major -ge 26
}

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Add-Result 'Node.js' 'LỖI' 'Không tìm thấy lệnh node. Cài Node theo docs/dev-setup.md.'
} else {
    $nodeRaw = (& node -v) 2>$null
    $nodeV = Parse-Version $nodeRaw
    if (-not $nodeV) {
        Add-Result 'Node.js' 'LỖI' "Không đọc được phiên bản: $nodeRaw"
    } elseif (Test-NodeVersion $nodeV) {
        Add-Result 'Node.js' 'OK' "$($nodeV.Text) (>= 22.22.3 hoặc 24.15.0 hoặc 26.0.0)"
    } else {
        Add-Result 'Node.js' 'LỖI' "$($nodeV.Text) thấp hơn yêu cầu. Cần >= 22.22.3 (ng-zorro-antd 22). Xem docs/dev-setup.md, mục Node.js."
    }
}

# --- Java: plan.md đặt JDK 21 LTS làm mục tiêu.
$javaCmd = Get-Command java -ErrorAction SilentlyContinue
if (-not $javaCmd) {
    Add-Result 'Java (JDK)' 'LỖI' 'Không tìm thấy lệnh java. Cài JDK 21 theo docs/dev-setup.md.'
} else {
    $javaLine = (cmd /c "java -version 2>&1" | Select-Object -First 1) -as [string]
    if ($javaLine -match '"(\d+)(\.\d+)*') {
        $javaMajor = [int]$Matches[1]
        if ($javaMajor -ge $JavaMinMajor) {
            Add-Result 'Java (JDK)' 'OK' $javaLine
        } else {
            Add-Result 'Java (JDK)' 'LỖI' "Java $javaMajor thấp hơn $JavaMinMajor. Cài JDK 21 và đặt JAVA_HOME."
        }
    } else {
        Add-Result 'Java (JDK)' 'LỖI' "Không đọc được phiên bản: $javaLine"
    }
}

$javaHome = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'User')
if (-not $javaHome) { $javaHome = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'Machine') }
if ($javaHome -and (Test-Path (Join-Path $javaHome 'bin\javac.exe'))) {
    Add-Result 'JAVA_HOME' 'OK' $javaHome
} else {
    Add-Result 'JAVA_HOME' 'CẢNH BÁO' 'Chưa trỏ tới một JDK có javac. Maven cần JDK, không chỉ JRE.'
}

# --- Maven wrapper trong repo (T001).
$repoRoot = Split-Path -Parent $PSScriptRoot
$mvnw = Join-Path $repoRoot 'backend\mvnw.cmd'
if (Test-Path $mvnw) {
    Add-Result 'Maven wrapper' 'OK' 'backend\mvnw.cmd có sẵn, không cần cài Maven.'
} else {
    Add-Result 'Maven wrapper' 'CẢNH BÁO' 'Chưa có backend\mvnw.cmd (T001).'
}

# --- Docker: cần CLI, daemon chạy, và cấp đủ bộ nhớ cho các container.
$dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
if (-not $dockerCmd) {
    Add-Result 'Docker CLI' 'LỖI' 'Không tìm thấy lệnh docker. Cài Docker Desktop.'
} else {
    $dockerVersion = (& docker version --format '{{.Server.Version}}' 2>$null)
    if ($LASTEXITCODE -ne 0 -or -not $dockerVersion) {
        Add-Result 'Docker daemon' 'LỖI' 'Không kết nối được daemon. Mở Docker Desktop và đợi trạng thái Running.'
    } else {
        Add-Result 'Docker daemon' 'OK' "Server $dockerVersion"
        $memBytes = [int64](& docker info --format '{{.MemTotal}}' 2>$null)
        $memGb = [math]::Round($memBytes / 1GB, 1)
        if ($memGb -ge $DockerMinMemGb) {
            Add-Result 'Bộ nhớ cho Docker' 'OK' "$memGb GB (>= $DockerMinMemGb GB)"
        } else {
            Add-Result 'Bộ nhớ cho Docker' 'CẢNH BÁO' "$memGb GB, nên có >= $DockerMinMemGb GB cho Kafka, OpenSearch, Keycloak và PostgreSQL. Tăng trong Docker Desktop, Settings, Resources."
        }
    }
}

$results | Format-Table -AutoSize -Wrap | Out-String | Write-Host

$failed = @($results | Where-Object { $_.'Trạng thái' -eq 'LỖI' })
if ($failed.Count -gt 0) {
    Write-Host "Có $($failed.Count) lỗi cần sửa trước khi chạy backend hoặc frontend." -ForegroundColor Red
    exit 1
}
Write-Host 'Mọi kiểm tra bắt buộc đã đạt (cảnh báo nếu có không chặn việc phát triển).' -ForegroundColor Green
exit 0
