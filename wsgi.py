"""Punt d'entrada WSGI per a PythonAnywhere.

PythonAnywhere importa `application` des del seu fitxer WSGI; `app.py` ja
carrega `.env` i crea la base de dades en importar, així que no cal res més.
No cridam `app.run()` perquè el servidor el posa PythonAnywhere.
"""

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from app import app as application  # noqa: E402
