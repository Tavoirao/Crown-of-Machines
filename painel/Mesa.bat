@echo off
cd /d "%~dp0"
set CROWN_NETWORK=1
where py >nul 2>nul
if errorlevel 1 (python painel.py) else (py -3 painel.py)
pause
