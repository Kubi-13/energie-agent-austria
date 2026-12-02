@echo off
setlocal
title Energie Agent Austria - Freigegebener API-Zugang
echo Nur fuer einen bereits genehmigten Wiener-Netze-API-Zugang.
echo Ein noch laufendes lokales App-Startfenster zuerst mit Strg+C beenden.
where py.exe >nul 2>nul
if errorlevel 1 goto python
py -3 "%~dp0start.py" --wienernetze --open --port 8846
goto check

:python
where python.exe >nul 2>nul
if errorlevel 1 goto missing
python "%~dp0start.py" --wienernetze --open --port 8846
goto check

:missing
echo Zum Starten wird Python 3 benoetigt.
pause
exit /b 1

:check
if not errorlevel 1 exit /b 0
pause
exit /b 1
