# CodePlanet

Joc educatiu de programació on l'alumne escriu codi en un editor, veu una simulació determinista pas a pas i rep pistes d'un tutor IA. El professor consulta el progrés, assigna reforços per nivell i envia missatges a alumnes i classes.

## Estructura

- `app.py`: rutes de pàgina, sessió i API JSON (`/api/*`).
- `database.py`, `schema.sql`: persistència SQLite i migracions.
- `codeplanet.db`: base de dades local.
- `ai.py`: tutor IA amb respostes de reserva.
- `templates/`: pàgines Jinja (accés, colònia, reptes i professor).
- `static/js/`: configuració de missions, simuladors i controladors.
- `static/css/`: estils dels reptes i del panell docent.
- `wsgi.py`: punt d'entrada per a PythonAnywhere.
- `DEPLOY.md`: guia de publicació.
- `run.bat`, `run.sh`: scripts d'arrencada local.
- `requirements.txt`: dependències Python (Flask i python-dotenv).
