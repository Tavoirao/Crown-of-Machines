@echo off
cd /d "%~dp0"
set CROWN_NETWORK=1
where py >nul 2>nul
if errorlevel 1 (python participante.py) else (py -3 participante.py)
pause
