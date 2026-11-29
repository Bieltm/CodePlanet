#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -x ".venv/bin/python" ]; then
    echo "Creant l'entorn virtual .venv..."
    python3 -m venv .venv
fi

".venv/bin/python" -m pip install -r requirements.txt

echo
echo "CodePlanet a http://127.0.0.1:5000"
echo "Prem Ctrl+C per aturar el servidor."
echo
exec ".venv/bin/python" app.py
