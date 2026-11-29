# CodePlanet

Joc educatiu de programació: l'alumne resol reptes en un editor, veu una simulació pas a pas i rep pistes d'un tutor IA. El professor pot veure el progrés, assignar reforços i enviar missatges.

## 1. Per provar-ho des del navegador (alumnes i professors)

No cal descarregar ni instal·lar res. Obre la URL pública:

**https://<el-teu-usuari>.pythonanywhere.com**

Fins que no estigui publicada, aquest enllaç encara no existeix: qui publica ha de seguir l'apartat 2.

Dades per entrar-hi:

- **Alumne**: pestanya «Alumnes», nom `Marc Garcia`, ID `pilot01`, classe `1r A`. Qualsevol ID únic funciona; la classe és obligatòria.
- **Professor**: pestanya «Professor», id `1` (`Professora 1`) i qualsevol contrasenya no buida, p. ex. `professor`. És una demo, no es verifica la contrasenya.
- Un cop dins, la colònia mostra tres edificis. Cada edifici obre el seu repte i es desbloqueja en superar l'anterior.

## 2. Per publicar-ho (propietari del repo)

Segueix la guia [**DEPLOY.md**](DEPLOY.md). En resum: crear un compte Beginner gratuït a PythonAnywhere, clonar-hi aquest repo, crear el virtualenv, configurar `.env` i el WSGI (`wsgi.py`), i prémer *Reload*. Després substitueix la URL de l'apartat 1 per la teva i comparteix-la.

Recordatori: la web app gratuïta caduca al cap d'un mes i cal prémer *Renew*. Pujar canvis a GitHub no actualitza la web; cal `git pull` a PythonAnywhere i *Reload*.

## 3. Per executar-ho en local (desenvolupadors)

Requisits: Python 3.10 o superior amb `pip`. No cal Node.js ni base de dades externa; per a l'ús local no cal cap servei al núvol.

### Arrencada ràpida

**Windows** — fes doble clic a `run.bat` o, des d'una terminal a la carpeta del projecte:

```powershell
.\run.bat
```

**macOS / Linux** — des d'una terminal a la carpeta del projecte:

```bash
chmod +x run.sh   # només la primera vegada
./run.sh
```

El script crea l'entorn virtual `.venv` si encara no existeix, instal·la les dependències i arrenca el servidor. Obre **http://127.0.0.1:5000** i atura'l amb `Ctrl+C`.

Si el doble clic a `run.bat` no obre cap finestra, obre PowerShell a la carpeta del projecte (barra d'adreces de l'Explorador → escriu `powershell` → Enter) i escriu:

```powershell
.\run.bat
```

O directament, amb l'entorn que ja existeix:

```powershell
.\.venv\Scripts\python.exe app.py
```

### Instal·lació manual

```bash
python -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

### Dades i tutor IA

- La base de dades és `codeplanet.db` (SQLite) i es crea automàticament la primera vegada. Per tornar a començar de zero, atura el servidor i elimina aquest fitxer.
- Les úniques dependències són `Flask` i `python-dotenv` (`requirements.txt`). La clau secreta de la sessió es genera i es desa sola al `.env`.
- El tutor IA respon amb pistes de reserva (`FALLBACK_HINTS`) si no hi ha clau. Per fer servir l'API d'OpenAI, afegeix `AI_API_KEY` al `.env` i, opcionalment, `AI_MODEL`.

### Estructura bàsica

- `app.py`: rutes de pàgina, sessió i API JSON (`/api/*`).
- `wsgi.py`, `DEPLOY.md`: punt d'entrada i guia per publicar a PythonAnywhere.
- `database.py`, `schema.sql`: persistència SQLite i migracions.
- `ai.py`: tutor IA amb respostes de reserva.
- `templates/`: pàgines Jinja (accés, colònia, reptes i professor).
- `static/js/`: configuració de missions, simuladors i controladors.
- `static/css/`: estils dels reptes i del panell docent.
