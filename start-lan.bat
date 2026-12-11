@echo off
chcp 65001 >nul
cd /d "%~dp0"
set /p BY_PIN=رمز ورود (حداقل ۶ نویسه): 
set BY_HOST=0.0.0.0
echo روی Wi-Fi با http://IP-این-رایانه:8765 باز کنید
node\node.exe server.js 2>nul || node server.js
