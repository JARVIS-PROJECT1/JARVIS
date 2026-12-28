@echo off
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 jarvis_desktop.py
) else (
  python jarvis_desktop.py
)
if errorlevel 1 pause
