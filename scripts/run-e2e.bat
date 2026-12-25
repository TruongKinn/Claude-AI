@echo off
rem Chay bo Playwright noi bo (US1, US7) tren may phat trien.
rem Cach dung:  bam dup vao file, roi chon so trong bang.
rem            Hoac them tham so cho playwright de bo qua bang chon, vi du: scripts\run-e2e.bat --ui
rem Yeu cau: Docker Desktop dang chay, co deploy\.env, da "npm ci" trong frontend.
rem Mat khau lay tu deploy\.env.local, khong co thi hoi khi chay; khong luu trong file nay.
setlocal
rem Hien dung tieng Viet tu cac script va Playwright.
chcp 65001 >nul
cd /d "%~dp0.."

set "MODE=test"
set "TESTS=us1-access us7-import-search-notify"
set "PW_ARGS=%*"
if not "%~1"=="" goto :start

:menu
echo.
echo   ====== PLAYWRIGHT - XNK noi bo ======
echo.
echo   1. Chay tat ca test, chi xem ket qua   (bam Enter cung duoc)
echo   2. Man hinh UI: chon tung test, xem lai tung buoc   - NEN DUNG KHI MOI HOC
echo   3. Chay va hien cua so trinh duyet, chay cham de xem kip
echo   4. Di tung buoc mot, chi nhom test US1
echo   5. Xem bao cao cua lan chay truoc
echo   6. Ghi lai thao tac cua ban (tu luu thanh file)
echo   7. Chay lai nhung thao tac da ghi (hien trinh duyet, chay cham)
echo   8. Chay nhanh, xong tu mo bao cao
echo   9. Test moi man hinh voi moi vai tro (du lieu mau, khong can Docker hay mat khau)
echo   0. Thoat
echo.
set "CHOICE=1"
set /p "CHOICE=Go so roi bam Enter: "
if "%CHOICE%"=="0" exit /b 0
if "%CHOICE%"=="1" goto :start
if "%CHOICE%"=="2" (set "MODE=ui" & set "PW_ARGS=--ui" & goto :start)
if "%CHOICE%"=="3" (set "E2E_SLOWMO=800" & set "E2E_ACTION_TIMEOUT=15000" & set "PW_ARGS=--headed --timeout=120000" & goto :start)
if "%CHOICE%"=="4" (set "PW_ARGS=--debug -g US1" & goto :start)
if "%CHOICE%"=="5" goto :report
if "%CHOICE%"=="6" (set "MODE=codegen" & goto :start)
if "%CHOICE%"=="8" (set "MODE=fast" & goto :start)
if "%CHOICE%"=="9" goto :roles
if not "%CHOICE%"=="7" goto :unknown
if not exist frontend\e2e\ghi-lai\*.spec.ts (echo Chua co ban ghi nao. Chon 6 truoc. & goto :menu)
set "TESTS=ghi-lai"
set "E2E_SLOWMO=800"
set "E2E_ACTION_TIMEOUT=15000"
set "PW_ARGS=--headed --timeout=180000"
goto :start

:unknown
echo Khong co lua chon "%CHOICE%".
goto :menu

:start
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
if "%MODE%"=="codegen" goto :codegen
if "%MODE%"=="ui" echo Cua so Playwright se mo. Bam nut tam giac canh ten test de chay. Dong cua so khi xong.
if not defined E2E_PASSWORD goto :ask
if not defined E2E_USERNAME set "E2E_USERNAME=kd.hn"
echo Dang nhap bang tai khoan %E2E_USERNAME%.
goto :run

:ask
echo Khong tim thay mat khau trong file env. Nhap tai khoan kiem thu trong hop thoai.
powershell -NoProfile -Command "$c = Get-Credential -UserName 'kd.hn' -Message 'Tai khoan kiem thu E2E'; if (-not $c) { exit 1 }; $env:E2E_USERNAME = $c.UserName; $env:E2E_PASSWORD = $c.GetNetworkCredential().Password; npx playwright test %TESTS% %PW_ARGS%; exit $LASTEXITCODE"
goto :done

:run
call npx playwright test %TESTS% %PW_ARGS%

:done
set "rc=%errorlevel%"
echo.
if "%MODE%"=="ui" goto :end
if "%rc%"=="0" (echo KET QUA: DAT) else (echo KET QUA: CO LOI. Chay lai file nay va chon 5 de xem bao cao.)
if "%MODE%"=="fast" goto :openreport
:end
pause
exit /b %rc%

:codegen
rem Luu vao thu muc da duoc .gitignore chan, danh so de khong ghi de ban cu.
if not exist e2e\ghi-lai mkdir e2e\ghi-lai
set /a N=1
:nextname
if exist e2e\ghi-lai\ghi-%N%.spec.ts (set /a N+=1 & goto :nextname)
set "OUT=e2e/ghi-lai/ghi-%N%.spec.ts"
echo Se mo trinh duyet va cua so ghi code. Thao tac tren trinh duyet, code hien ra ben canh.
echo Xong thi DONG CA HAI cua so, file se tu duoc luu.
call npx playwright codegen -o %OUT% http://localhost:4200
node ..\scripts\an-mat-khau-e2e.js %OUT%
echo Muon chay lai: chay file nay va chon 7.
pause
exit /b

:report
cd frontend
:openreport
rem Cong 9323 dang ban nghia la bao cao da mo o cua so khac: chi can mo trinh duyet.
netstat -ano | findstr /c:":9323 " | findstr LISTENING >nul
if errorlevel 1 goto :serve
echo Bao cao dang chay san. Mo http://localhost:9323 tren trinh duyet.
start "" http://localhost:9323
pause
exit /b %rc%
:serve
echo Trinh duyet se mo bao cao. Bam Ctrl+C trong cua so nay khi xem xong.
call npx playwright show-report
pause
exit /b %rc%

:roles
cd frontend
echo Chay tren du lieu mau, trinh duyet an. Lan dau cho khoang 1 phut de bat ung dung.
call npx playwright test -c playwright.vai-tro.config.ts
set "rc=%errorlevel%"
echo.
if "%rc%"=="0" (echo KET QUA: DAT) else (echo KET QUA: CO LOI. Xem bao cao vua mo tren trinh duyet.)
echo Bam Ctrl+C trong cua so nay khi xem bao cao xong.
call npx playwright show-report playwright-report-vai-tro --port 9324
pause
exit /b %rc%

:fail
echo.
echo Khong khoi dong duoc moi truong. Xem thong bao phia tren.
pause
exit /b 1
