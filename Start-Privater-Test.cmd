@echo off
setlocal
title Energie Agent Austria - Privater Windows-Test
cd /d "%~dp0"
node portal_test\main.cjs
if errorlevel 1 pause
