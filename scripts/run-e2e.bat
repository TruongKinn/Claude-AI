@echo off
rem Chay bo Playwright noi bo (US1, US7) tren may phat trien.
rem Cach dung:  scripts\run-e2e.bat [tham so them cho playwright, vi du --headed]
rem Yeu cau: Docker Desktop dang chay, co deploy\.env, da "npm ci" trong frontend.
rem Mat khau lay tu deploy\.env.local, khong co thi hoi khi chay; khong luu trong file nay.
setlocal
cd /d "%~dp0.."

echo [1/4] Ha tang Docker...
docker compose -f deploy\docker-compose.yml up -d
if errorlevel 1 goto :fail

echo [2/4] Backend (service da chay thi bo qua)...
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev-backend.ps1
if errorlevel 1 goto :fail

echo [3/4] Giao dien noi bo, cong 4200...
curl -s -o nul http://localhost:4200/
if not errorlevel 1 goto :ready
start "xnk-fe-noibo" /d "%CD%\frontend" cmd /k npx ng serve fe-noibo --port 4200
set /a tries=0
:wait
set /a tries+=1
if %tries% gtr 60 goto :fail
timeout /t 3 /nobreak >nul
curl -s -o nul http://localhost:4200/
if errorlevel 1 goto :wait
:ready

echo [4/4] Playwright...
set "E2E_BASE_URL=http://localhost:4200"
rem Nap tai khoan tu file env (khong in mat khau). Bien da co san trong phien duoc giu nguyen.
rem Ten bien: E2E_USERNAME (mac dinh kd.hn), E2E_PASSWORD hoac SEED_USER_PASSWORD.
if not defined E2E_ENV_FILE set "E2E_ENV_FILE=%CD%\deploy\.env.local"
if not exist "%E2E_ENV_FILE%" goto :loaded
for /f "usebackq eol=# tokens=1,* delims==" %%A in ("%E2E_ENV_FILE%") do (
  if /i "%%A"=="E2E_USERNAME" if not defined E2E_USERNAME set "E2E_USERNAME=%%~B"
  if /i "%%A"=="E2E_PASSWORD" if not defined E2E_PASSWORD set "E2E_PASSWORD=%%~B"
  if /i "%%A"=="SEED_USER_PASSWORD" set "SEED_PW=%%~B"
)
if not defined E2E_PASSWORD if defined SEED_PW set "E2E_PASSWORD=%SEED_PW%"
set "SEED_PW="
:loaded

cd frontend
if not defined E2E_PASSWORD goto :ask
if not defined E2E_USERNAME set "E2E_USERNAME=kd.hn"
echo Dang nhap bang tai khoan %E2E_USERNAME%.
goto :run

:ask
echo Khong tim thay mat khau trong file env. Nhap tai khoan kiem thu trong hop thoai.
powershell -NoProfile -Command "$c = Get-Credential -UserName 'kd.hn' -Message 'Tai khoan kiem thu E2E'; if (-not $c) { exit 1 }; $env:E2E_USERNAME = $c.UserName; $env:E2E_PASSWORD = $c.GetNetworkCredential().Password; npx playwright test us1-access us7-import-search-notify %*; exit $LASTEXITCODE"
goto :done

:run
call npx playwright test us1-access us7-import-search-notify %*

:done
set "rc=%errorlevel%"
echo.
if "%rc%"=="0" (echo KET QUA: DAT) else (echo KET QUA: CO LOI. Xem bao cao: cd frontend ^&^& npx playwright show-report)
pause
exit /b %rc%

:fail
echo.
echo Khong khoi dong duoc moi truong. Xem thong bao phia tren.
pause
exit /b 1
