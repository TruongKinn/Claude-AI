# Chạy platform-service ở local, nạp biến môi trường từ deploy/.env.
# Biến đã có sẵn trong phiên thì giữ nguyên (không ghi đè).
# Script không in giá trị bí mật ra màn hình.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$envFile = Join-Path $root "deploy\.env"

if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        $line = $_.Trim()
        if ($line -eq "" -or $line.StartsWith("#")) { return }
        $idx = $line.IndexOf("=")
        if ($idx -lt 1) { return }
        $name = $line.Substring(0, $idx).Trim()
        $value = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
        if (-not [Environment]::GetEnvironmentVariable($name, "Process")) {
            [Environment]::SetEnvironmentVariable($name, $value, "Process")
        }
    }
    Write-Host "Đã nạp biến từ deploy\.env (giá trị không hiển thị)."
} else {
    Write-Host "Không tìm thấy deploy\.env, dùng biến môi trường sẵn có."
}

Set-Location (Join-Path $root "backend")
.\mvnw.cmd -pl platform-service spring-boot:run "-Dspring-boot.repackage.skip=true"
