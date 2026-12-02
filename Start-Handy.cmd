@echo off
setlocal
title Energie Agent Austria - Handytest im WLAN
where py.exe >nul 2>nul
if errorlevel 1 goto python
py -3 "%~dp0start.py" --preview --lan --port 8841
goto check

:python
where python.exe >nul 2>nul
if errorlevel 1 goto missing
python "%~dp0start.py" --preview --lan --port 8841
goto check

:missing
echo Zum Starten wird Python 3 benoetigt.
pause
exit /b 1

:check
if not errorlevel 1 exit /b 0
pause
exit /b 1
