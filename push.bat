@echo off
rem 一键提交 + 推送：双击运行，或在命令行里 push.bat "这次改了什么"
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where git >nul 2>nul
if errorlevel 1 (
  echo.
  echo   没找到 git。请先安装 Git for Windows：https://git-scm.com/download/win
  echo.
  pause
  exit /b 1
)

git rev-parse --git-dir >nul 2>nul
if errorlevel 1 (
  echo.
  echo   这个目录不是 git 仓库。
  echo.
  pause
  exit /b 1
)

set "MSG=%~1"
if "%MSG%"=="" (
  for /f "delims=" %%i in ('powershell -NoProfile -Command "Get-Date -Format 'yyyy-MM-dd HH:mm'"') do set "MSG=更新 %%i"
)

echo.
echo   [1/3] 收集改动
git add -A
git diff --cached --quiet
if not errorlevel 1 goto push_only

echo   [2/3] 提交：%MSG%
git commit -q -m "%MSG%"
if errorlevel 1 (
  echo.
  echo   提交失败，先看看上面的报错（常见：用户名邮箱没配好）。
  echo.
  pause
  exit /b 1
)

:push_only
echo   [3/3] 推送到 origin
git push 2>nul
if not errorlevel 1 goto done
git push -u origin HEAD
if errorlevel 1 (
  echo.
  echo   推送失败。常见原因：
  echo     1) 没联网，或者 GitHub 登录过期（会弹窗让你登录）
  echo     2) 远端有新提交 —— 先跑： git pull --rebase
  echo.
  pause
  exit /b 1
)

:done
echo.
git --no-pager log --oneline -1
echo   已推送：https://github.com/NemecSoft/StylizedRider
echo.
pause
