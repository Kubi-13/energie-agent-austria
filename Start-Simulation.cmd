@echo off
setlocal
title Energie Agent Austria - Keller und Wohnung ausprobieren
where py.exe >nul 2>nul
if errorlevel 1 goto python
py -3 "%~dp0start.py" --simulate-bridge --open --port 8844
goto check

:python
where python.exe >nul 2>nul
if errorlevel 1 goto missing
python "%~dp0start.py" --simulate-bridge --open --port 8844
goto check

:missing
echo Zum Starten wird Python 3 benoetigt.
pause
exit /b 1

:check
if not errorlevel 1 exit /b 0
pause
exit /b 1
