@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist node\node.exe (set N=node\node.exe) else (where node >nul 2>nul && set N=node || (echo Node.js not found. See README.txt & pause & exit /b 1))
start "" /b cmd /c "timeout /t 2 >nul & start http://127.0.0.1:8765"
%N% server.js
pause
