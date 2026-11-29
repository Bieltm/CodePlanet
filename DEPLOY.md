# Publicar CodePlanet a PythonAnywhere

Això permet que qualsevol persona obri l'app en un navegador, sense descarregar ni instal·lar res. El pla Beginner és gratuït i dóna una URL `https://<usuari>.pythonanywhere.com` amb HTTPS.

## 1. Crear el compte

1. Registra't a [pythonanywhere.com](https://www.pythonanywhere.com/) amb l'opció Beginner (gratuïta).
2. Anota el teu usuari: serà el subdomini de la URL pública.

## 2. Pujar el codi

Obre una consola **Bash** al tauler de PythonAnywhere i escriu:

```bash
git clone https://github.com/Bieltm/CodePlanet.git
cd CodePlanet
```

## 3. Crear l'entorn virtual

Fes servir la mateixa versió de Python que triaràs al pas 4 (aquí, 3.13):

```bash
mkvirtualenv --python=python3.13 codeplanet
pip install -r requirements.txt
```

## 4. Configurar els secrets

Crea un fitxer `.env` a l'arrel del projecte amb aquest contingut (canvia el valor per un de aleatori):

```ini
SECRET_KEY=canvia-aquesta-clau-per-una-de-aleatoria
```

`app.py` ja genera una clau si no n'hi ha, però és millor posar-la explícitament. Per al tutor IA real afegeix també `AI_API_KEY` (i opcionalment `AI_MODEL`); si no, l'app fa servir `FALLBACK_HINTS`.

La base de dades `codeplanet.db` es crea automàticament quan s'importa l'app. No cal pujar-la: la del repo local és de proves.

## 5. Crear la web app

1. A la pestanya **Web**, prem **Add a new web app**.
2. Tria **Manual configuration** i Python **3.13** (la mateixa del virtualenv).
3. Al camp **Virtualenv**, escriu `codeplanet` (es completarà amb la ruta completa).
4. Obre l'enllaç del **WSGI configuration file** i substitueix la secció de Flask per:

```python
import sys

path = '/home/<el-teu-usuari>/CodePlanet'
if path not in sys.path:
    sys.path.insert(0, path)

from wsgi import application
```

5. Desa i prem el botó verd **Reload**.

## 6. Provar-ho

Obre `https://<el-teu-usuari>.pythonanywhere.com` i comprova:

- La pàgina d'accés carrega i es pot entrar com a alumne (`Marc Garcia` / `pilot01` / `1r A`).
- `/colony` i `/challenge/1` funcionen amb la sessió d'alumne.
- El professor entra amb id `1` i qualsevol contrasenya no buida.
- Es pot registrar un intent i demanar una pista.

## Actualitzacions posteriors

Pujar a GitHub **no** actualitza PythonAnywhere. Cada cop que hi hagi canvis:

```bash
cd ~/CodePlanet
git pull
workon codeplanet
pip install -r requirements.txt   # només si requirements.txt ha canviat
```

Després prem **Reload** a la pestanya Web.

## Límits i precaucions del pla gratuït

- **Caducitat**: la web app gratuïta expira al cap d'1 mes. El Web tab mostra la data i un botó **Renew** per allargar-la; cal fer-ho un cop al mes. El pla Developer (10 $/mes) evita aquesta renovació.
- **Recursos**: 1 worker, 512 MB de disc i 100 CPU-segons/dia per a consoles. Els segons de CPU **no** compten per a les peticions web.
- **SQLite**: funciona sense configuració però és lent i no està pensat per a molt trànsit. Per a una demo va bé.
- **Dades compartides**: tots els visitants comparteixen la mateixa BD. Fes servir ID d'alumne únics i no hi posis dades reals.
- **Professor de demo**: qualsevol persona pot entrar com a professor amb una contrasenya qualsevol; no és un sistema d'autenticació segur.
- **Xarxa**: el pla gratuït només permet sortir a dominis de la llista d'acceptació. `api.openai.com` hi és, així que el tutor IA pot funcionar si afegeixes `AI_API_KEY`.

## Si alguna cosa falla

- **502/504**: gairebé sempre és per cridar `app.run()` en importar. Comprova que el WSGI importa `wsgi.application` i que `app.run()` segueix dins de `if __name__ == "__main__"`.
- **500 en entrar**: obre el fitxer de log d'error al Web tab de PythonAnywhere; acostuma a ser una dependència que falta o un `.env` mal posat.
- **Pàgina antiga després d'un `git pull`**: prem **Reload** al Web tab.
