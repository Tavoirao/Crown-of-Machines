@echo off
cd /d "%~dp0"
set CROWN_LIVE=1
where py >nul 2>nul && (py -3 painel.py) || (python painel.py)
pause
