@echo off
setlocal
cd /d "%~dp0"
set CROWN_TALK=1
set CROWN_LIVE=0
set CROWN_NETWORK=0
where py >nul 2>nul
if errorlevel 1 (python painel.py) else (py -3 painel.py)
pause
