@echo off
setlocal
rem XNK local menu. Chay: double-click hoac go xnk-menu.bat trong thu muc goc repo.
rem Chi dung ky tu ASCII de tranh loi ma hoa trong cmd.
rem Nhap nhieu so cach nhau dau cach (vi du: 10 11 20 21). Muc mo cua so rieng chay dong thoi; muc khac chay lan luot.
set "ROOT=%~dp0"
cd /d "%ROOT%"
set "VALID= 0 1 2 3 4 5 10 11 12 13 14 15 20 21 30 31 32 33 40 "

rem Cac nhan goi tu cua so moi (start ... cmd /k).
if "%~1"==":svc" goto svc
if "%~1"==":fe" goto fe

:menu
cls
echo ==========================================================
echo   XNK - menu chay local
echo ==========================================================
echo  HA TANG
echo    1  Kiem tra cong cu (check-prereqs)
echo    2  Docker: khoi dong ha tang (up -d)
echo    3  Docker: trang thai (ps)
echo    4  Docker: dung ha tang, giu du lieu (down)
echo    5  Nap deploy\.env va bootstrap Keycloak (sau khi Keycloak healthy)
echo.
echo  BACKEND (moi lenh mo mot cua so cmd rieng, master chay truoc)
echo   10  master-service      (8081)
echo   11  trade-service       (8082)
echo   12  logistics-service   (8083)
echo   13  finance-service     (8084)
echo   14  platform-service    (8085)
echo   15  master-service voi du lieu mau (profile seed)
echo.
echo  GIAO DIEN
echo   20  fe-noibo  (http://localhost:4200)
echo   21  fe-doitac (http://localhost:4201)
echo.
echo  BUILD VA TEST
echo   30  Build backend (tat ca module, package -DskipTests)
echo   31  Build fe-noibo
echo   32  Build fe-doitac
echo   33  Test frontend (vitest)
echo.
echo  CHAY TAT CA
echo   40  Chay tat ca: 5 service backend (doi master san sang) + fe-noibo + fe-doitac
echo.
echo    0  Thoat
echo ==========================================================
echo  Nhap nhieu so cung luc, cach nhau dau cach, vi du: 10 11 12 13 14 20 21
echo ==========================================================
set "CH="
set /p "CH=Chon so: "

if "%CH%"=="" goto menu
if "%CH%"=="0" goto end
rem Bo cac ky tu cmd dac biet de khong lam hong cu phap for; so khong hop le se duoc bao.
set "CLEAN=%CH%"
set "CLEAN=%CLEAN:&=%"
set "CLEAN=%CLEAN:)=%"
set "CLEAN=%CLEAN:(=%"
set "CLEAN=%CLEAN:|=%"
set "CLEAN=%CLEAN:<=%"
set "CLEAN=%CLEAN:>=%"
set "CLEAN=%CLEAN:^=%"
set "CLEAN=%CLEAN:"=%"
for %%i in (%CLEAN%) do call :run1 %%i
goto pausemenu

rem Kiem tra so co trong danh sach, roi chay muc do.
:run1
set "FOUND="
for %%v in (%VALID%) do if "%%v"=="%~1" set "FOUND=1"
if not defined FOUND (
echo Muc khong hop le: %~1
exit /b
)
call :item %~1
exit /b

rem Moi muc chay trong ngu canh call: ket thuc bang exit /b, khong goto.
:item
if "%~1"=="1" call :check
if "%~1"=="2" call :dockerup
if "%~1"=="3" call :dockerps
if "%~1"=="4" call :dockerdown
if "%~1"=="5" call :bootstrap
if "%~1"=="10" start "XNK master-service" cmd /k ""%~f0" :svc master-service XNK_DB_PASSWORD_MASTER"
if "%~1"=="11" start "XNK trade-service" cmd /k ""%~f0" :svc trade-service XNK_DB_PASSWORD_TRADE"
if "%~1"=="12" start "XNK logistics-service" cmd /k ""%~f0" :svc logistics-service XNK_DB_PASSWORD_LOGISTICS"
if "%~1"=="13" start "XNK finance-service" cmd /k ""%~f0" :svc finance-service XNK_DB_PASSWORD_FINANCE"
if "%~1"=="14" start "XNK platform-service" cmd /k ""%~f0" :svc platform-service XNK_DB_PASSWORD_PLATFORM"
if "%~1"=="15" start "XNK master-seed" cmd /k ""%~f0" :svc master-service XNK_DB_PASSWORD_MASTER seed"
if "%~1"=="20" start "XNK fe-noibo" cmd /k ""%~f0" :fe fe-noibo 4200"
if "%~1"=="21" start "XNK fe-doitac" cmd /k ""%~f0" :fe fe-doitac 4201"
if "%~1"=="30" call :buildbackend
if "%~1"=="31" call :buildnoibo
if "%~1"=="32" call :builddoitac
if "%~1"=="33" call :testfe
if "%~1"=="40" call :runall
exit /b

rem Mo tat ca: master truoc, doi health UP (toi da ~6 phut), roi cac service con lai va hai frontend.
:runall
start "XNK master-service" cmd /k ""%~f0" :svc master-service XNK_DB_PASSWORD_MASTER"
echo Dang doi master-service len (cong 8081) ...
set /a TRIES=0
:waitmaster
set /a TRIES+=1
curl -s http://localhost:8081/actuator/health | findstr /c:"UP" >nul 2>&1
if not errorlevel 1 goto masterup
if %TRIES% GEQ 180 goto masterslow
timeout /t 2 /nobreak >nul
goto waitmaster
:masterslow
echo Master chua UP sau ~6 phut. Van mo cac service con lai; kiem tra cua so master-service.
goto startrest
:masterup
echo Master da UP.
:startrest
start "XNK trade-service" cmd /k ""%~f0" :svc trade-service XNK_DB_PASSWORD_TRADE"
start "XNK logistics-service" cmd /k ""%~f0" :svc logistics-service XNK_DB_PASSWORD_LOGISTICS"
start "XNK finance-service" cmd /k ""%~f0" :svc finance-service XNK_DB_PASSWORD_FINANCE"
start "XNK platform-service" cmd /k ""%~f0" :svc platform-service XNK_DB_PASSWORD_PLATFORM"
start "XNK fe-noibo" cmd /k ""%~f0" :fe fe-noibo 4200"
start "XNK fe-doitac" cmd /k ""%~f0" :fe fe-doitac 4201"
exit /b

:check
powershell -ExecutionPolicy Bypass -File "%ROOT%scripts\check-prereqs.ps1"
exit /b

:dockerup
docker compose -f "%ROOT%deploy\docker-compose.yml" up -d
exit /b

:dockerps
docker compose -f "%ROOT%deploy\docker-compose.yml" ps
exit /b

:dockerdown
docker compose -f "%ROOT%deploy\docker-compose.yml" down
exit /b

:bootstrap
if not exist "%ROOT%deploy\.env" (
echo Chua co deploy\.env. Copy deploy\.env.example thanh deploy\.env va dat mat khau that.
exit /b
)
for /f "usebackq eol=# tokens=1,* delims==" %%a in ("%ROOT%deploy\.env") do set "%%a=%%b"
node "%ROOT%deploy\keycloak\bootstrap-service-clients.mjs"
exit /b

:buildbackend
cd /d "%ROOT%backend"
call mvnw.cmd -DskipTests package
cd /d "%ROOT%"
exit /b

:buildnoibo
cd /d "%ROOT%frontend"
call npx ng build fe-noibo
cd /d "%ROOT%"
exit /b

:builddoitac
cd /d "%ROOT%frontend"
call npx ng build fe-doitac
cd /d "%ROOT%"
exit /b

:testfe
cd /d "%ROOT%frontend"
call npx vitest run
cd /d "%ROOT%"
exit /b

:pausemenu
echo.
pause
goto menu

rem ---------------------------------------------------------------
rem Chay mot service backend. Tham so: %2 = ten module, %3 = bien mat khau DB, %4 = seed (tuy chon)
rem ---------------------------------------------------------------
:svc
set "SVC=%~2"
set "DBVAR=%~3"
set "EXTRA=%~4"
cd /d "%ROOT%backend"
if not exist "%ROOT%deploy\.env" (
echo Chua co deploy\.env. Copy deploy\.env.example thanh deploy\.env va dat mat khau that.
pause
exit /b
)
for /f "usebackq eol=# tokens=1,* delims==" %%a in ("%ROOT%deploy\.env") do set "%%a=%%b"
call set "DB_PASSWORD=%%%DBVAR%%%"
set "KAFKA_BOOTSTRAP_SERVERS=localhost:29092"
if "%SVC%"=="logistics-service" call :minio
if "%SVC%"=="platform-service" call :minio
echo Dang dong goi %SVC% ...
call mvnw.cmd -pl %SVC% -am package -DskipTests
if errorlevel 1 goto svcfail
if "%EXTRA%"=="seed" goto svcseed
java -jar "%SVC%\target\%SVC%-0.1.0-SNAPSHOT.jar"
pause
exit /b
:svcseed
java -jar "%SVC%\target\%SVC%-0.1.0-SNAPSHOT.jar" --spring.profiles.active=seed
pause
exit /b
:svcfail
echo Dong goi that bai. Xem loi o tren.
pause
exit /b
:minio
set "MINIO_ACCESS_KEY=%MINIO_ROOT_USER%"
set "MINIO_SECRET_KEY=%MINIO_ROOT_PASSWORD%"
goto :eof

rem ---------------------------------------------------------------
rem Chay frontend. Tham so: %2 = ten ung dung, %3 = cong
rem ---------------------------------------------------------------
:fe
cd /d "%ROOT%frontend"
if not exist node_modules call npm ci
call npx ng serve %~2 --port %~3
pause
exit /b

:end
endlocal
exit /b
