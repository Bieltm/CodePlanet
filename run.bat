@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
    echo Creant l'entorn virtual .venv...
    python -m venv .venv
    if errorlevel 1 goto :error
)

".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto :error

echo.
echo CodePlanet a http://127.0.0.1:5000
echo Prem Ctrl+C per aturar el servidor.
echo.
".venv\Scripts\python.exe" app.py
if errorlevel 1 goto :error
exit /b 0

:error
echo.
echo S'ha produit un error. Comprova que Python 3.10 o superior estigui
echo instal-lat i accesible desde aquesta terminal, i torna-ho a provar.
pause
exit /b 1
