# CodePlanet

Joc educatiu de programació: l'alumne resol reptes en un editor, veu una simulació pas a pas i rep pistes d'un tutor IA. El professor pot veure el progrés, assignar reforços i enviar missatges.

## Provar en línia

Per veure l'app funcionant sense descarregar res, obre la URL pública de PythonAnywhere del projecte. Si encara no està publicada, segueix la guia de [desplegament a PythonAnywhere](DEPLOY.md).

## Requisits

- Python 3.10 o superior, amb `pip` disponible.
- No cal Node.js, ni base de dades externa, ni cap servei al núvol.

## Posada en marxa ràpida

### Windows

Fes doble clic a **`run.bat`**. Si prefereixes la terminal, des de la carpeta del projecte:

```powershell
.\run.bat
```

### macOS / Linux

Des d'una terminal a la carpeta del projecte:

```bash
chmod +x run.sh   # només la primera vegada
./run.sh
```

El script crea l'entorn virtual `.venv` si encara no existeix, instal·la les dependències i arrenca el servidor. Obre al navegador:

**http://127.0.0.1:5000**

Per aturar el servidor, prem `Ctrl+C` a la terminal (o tanca la finestra de `run.bat`).

## Instal·lació manual

Si no vols emprar els scripts, fes exactament el mateix a mà:

```bash
python -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

## Com provar-ho

- **Alumne**: a la pestanya «Alumnes», posa per exemple nom `Marc Garcia`, ID `pilot01` i classe `1r A`. Qualsevol ID únic funciona; la classe és obligatòria.
- **Professor**: a la pestanya «Professor», tria `Professora 1` i escriu qualsevol contrasenya, p. ex. `professor`. En aquest projecte de demo només es comprova que no sigui buida.
- Un cop dins, la colònia mostra tres edificis. Cada edifici obre el seu repte i es desbloqueja en superar l'anterior.

## Dades i tutor IA

- La base de dades és `codeplanet.db` (SQLite) i es crea automàticament la primera vegada. Per tornar a començar de zero, atura el servidor i elimina aquest fitxer.
- Les úniques dependències són `Flask` i `python-dotenv` (`requirements.txt`). La clau secreta de la sessió es genera i es desa sola al `.env`.
- El tutor IA respon amb pistes de reserva (`FALLBACK_HINTS`) si no hi ha clau. Per fer servir l'API d'OpenAI, afegeix `AI_API_KEY` al `.env` i, opcionalment, `AI_MODEL`.

## Estructura bàsica

- `app.py`: rutes de pàgina, sessió i API JSON (`/api/*`).
- `wsgi.py`, `DEPLOY.md`: punt d'entrada i guia per publicar a PythonAnywhere.
- `database.py`, `schema.sql`: persistència SQLite i migracions.
- `ai.py`: tutor IA amb respostes de reserva.
- `templates/`: pàgines Jinja (accés, colònia, reptes i professor).
- `static/js/`: configuració de missions, simuladors i controladors.
- `static/css/`: estils dels reptes i del panell docent.
