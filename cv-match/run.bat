@echo off
setlocal
rem Chay cv-match tren Windows: double-click file nay. Chi dung ky tu ASCII.
if "%~1"==":be" goto be
if "%~1"==":fe" goto fe
cd /d "%~dp0"

where java >nul 2>&1
if errorlevel 1 (
echo Chua co Java 21. Cai JDK 21 roi chay lai.
goto fail
)
where npm >nul 2>&1
if errorlevel 1 (
echo Chua co Node.js. Cai Node 24 LTS roi chay lai.
goto fail
)
docker info >nul 2>&1
if errorlevel 1 (
echo Docker Desktop chua bat hoac chua cai. Bat Docker Desktop roi chay lai.
goto fail
)

if not exist .env echo CVMATCH_DB_PASSWORD=cvmatch123> .env
for /f "usebackq eol=# tokens=1,* delims==" %%a in (".env") do set "%%a=%%b"
if not defined ANTHROPIC_API_KEY set /p "ANTHROPIC_API_KEY=Nhap ANTHROPIC_API_KEY (Enter de bo qua, se khong co phan AI): "

docker compose up -d
if errorlevel 1 goto fail

start "cv-match backend" cmd /k ""%~f0" :be"
start "cv-match frontend" cmd /k ""%~f0" :fe"
echo.
echo Doi cua so backend hien "Started CvMatchApplication", roi mo http://localhost:4202
pause
exit /b 0

:be
cd /d "%~dp0backend"
call mvnw.cmd spring-boot:run
exit /b

:fe
cd /d "%~dp0frontend"
if not exist node_modules call npm ci
call npm start
exit /b

:fail
pause
exit /b 1
