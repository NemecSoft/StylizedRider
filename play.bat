@echo off
rem 一键启动器：起 Colyseus 服务器，等它 ready 后浏览器打开首页（--open 会等服务起来）。
rem 关掉这个黑窗口 = 停止服务。
chcp 65001
cd /d "%~dp0"

netstat -ano | findstr "127.0.0.1:8070" | findstr "LISTENING" >nul
if %errorlevel%==0 goto open

echo.
echo   Starry Nightrider  http://127.0.0.1:8070/
echo   玩的时候别关这个窗口，关掉就停了。
echo.

node serve.mjs 8070 --open
if %errorlevel%==0 goto :eof

echo.
echo   启动失败。需要 Node.js 22 或更高版本；第一次运行还要先执行 npm install。
pause
goto :eof

:open
echo.
echo   服务器已经在跑了，直接开浏览器。
start "" "http://127.0.0.1:8070/"
timeout /t 2 /nobreak >nul
