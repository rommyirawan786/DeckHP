@echo off
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py) || (set PY=python)
%PY% --version >nul 2>nul || (echo Python belum terpasang. Unduh di python.org, centang "Add to PATH". & pause & exit /b)
%PY% deck.py
pause
