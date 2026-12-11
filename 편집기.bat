@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo PMO 편집기를 켭니다. 이 창을 닫으면 편집기도 꺼집니다.
start "" http://localhost:4400
node scripts\admin.mjs --lan
pause
