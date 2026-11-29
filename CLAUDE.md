# CLAUDE.md · Context de CodePlanet

Resum de context per continuar la feina si es perd la conversa o s'acaben els tokens. Llegeix-ho abans de tocar res i actualitza la secció «Estat actual» si canvia alguna cosa.

## Què és CodePlanet
Joc educatiu de programació. Python + Flask, SQLite, Jinja, JavaScript vanilla i CSS. Els alumnes componen programs en un editor i veuen una simulació determinista; un tutor IA (amb respostes de reserva) dona pistes i el professor consulta un informe.

## Estructura
- `app.py`: rutes Flask, sessió, API (`/api/attempts`, `/api/hint`, `/api/me`, `/api/teacher/*`) i llista blanca `ERRORS`.
- `database.py`, `schema.sql`, `codeplanet.db`: persistència (alumnes, intents, missatges, classes del professor).
- `ai.py`: tutor IA; `FALLBACK_HINTS` ha d'estar sincronitzat amb els codis d'error.
- `templates/`: `index.html`, `challenge.html`, `colony.html`, `teacher.html`, `teacher-classes.html`.
- `static/js/challenges.js`: **configuració de dades** de missions i nivells.
- `static/js/simulator.js`: runner compartit (`CP.createRunner`); reprodueix frames precalculats.
- `static/js/simulators/*.js`: un simulador per escenari (`robot`, `greenhouse`, `warehouse`, `reactor`, `lights`). API: `simulate`, `preview`, `renderPreview`, `mount`, `render`, `idle`.
- `static/js/challenge.js`: controlador del repte: selector de nivells, editor, controls, previsualització, registre d'intents i pistes.
- `static/css/theme.css`: paleta i fons compartits per totes les pàgines (tokens CSS).
- `static/css/challenge.css`: estils de l'editor i de les escenes.
- `static/css/teacher.css`: estils del panell docent.

## Missions i nivells
- La base de dades té **3 missions**, IDs 1, 2 i 3. No hi ha missió 0 ni nivell 3.
- Cada missió té **3 nivells interns**: 0, 1 i 2 (`FINAL_LEVEL = 2` a `app.py`).
- La configuració efectiva d'un nivell és `{ ...missió, ...nivell }`.
- La missió només es compta com a completada en passar el nivell 2. El progrés per nivell es desa als intents i es passa a la pàgina amb `data-completed-levels`.

### Repte 1 · Base central
- **Nivell 0 · Robot**: 2 casos senzills (caixa a `(1,2)`, base a `(3,0)`; només canvia l'obstacle entre `(1,1)` i `(2,1)`). S'han eliminat el 3r cas (caixa a `(0,0)`, base a `(3,2)`) i el 4t cas avançat perquè feien massa difícil. Editor `sequence`.
- **Nivell 1 · Sala de control (llums)**: `encendre`/`apagar` amb paràmetres `roja|verda|blava`. `perCase: true`: cada cas s'executa per separat i cal modificar el programa abans del següent. Només l'últim cas registra l'èxit del nivell; els fallits de cada cas sí que es registren.
- **Nivell 2 · Reactor d'energia (simple)**: sense temperatura ni `refredar`. Tres funcions (`generar_energia`, `connectar`, `activar_reactor`), 3 casos amb objectiu «almenys» i un sol programa que els resol tots. Camp `steps` amb el panell «Com resoldre-ho».

### Reptes 2 i 3
- Hivernacle (bucles, editor `slots`) i Centre logístic (condicionals, editor `slots`), amb 3 nivells cadascun.
- **Repte 3 · Centre logístic**: cada nivell té el seu `code`, els seus `slots` i una `shape` (la configuració efectiva és `{...missió, ...nivell}`); les cintes són les mateixes de sempre. Les **estructures són diferents**, no només els buits:
  - Nivell 0 (`elif`, 7 línies, 3 buits): codi original intacte; solució `and`/hivernacle/reciclatge.
  - Nivell 1 (`nested`, 8 línies, 4 buits): `if recurs.tipus [op0] "aigua"` amb `if recurs.net` niat i `else`; slots `op0` (`eq`/`ne`), `d1`, `d2`, `d3`; solució `==`/hivernacle/reciclatge/taller.
  - Nivell 2 (`sequential`, 7 línies, 5 buits): tres `if` independents sense `else` (`eines`, `aigua and net`, `aigua and not net`); slots `d1`, `op1`, `d2`, `op2`, `d3`; solució `taller`/`and`/hivernacle/`and not`/reciclatge.
  - `warehouse.js` llegeix `m.shape` (`elif` per defecte) i mostra els comparadors/operadors triats al pas a pas, amb números de línia que coincideixen amb el codi visible. Si cap condició envia el recurs, marca l'error amb l'hint corresponent.
  - L'explicació de dalt del codi (`#mission-description`, que ve de `active.goal`) comença **igual als 3 nivells** amb la regla de classificació (el `goal` de la missió): «Classifica cada recurs de la cinta: aigua neta a l’hivernacle, aigua bruta al reciclatge i eines al taller.» El nivell 0 mostra només la regla; els nivells 1 i 2 hi afegeixen una frase curta sobre la seva estructura (condició niada / tres if sense else). Així l'alumne sempre sap què ha de fer abans de mirar el codi.

## Convencions importants
- `withLevels()` etiqueta els casos amb `level`/`levelName` i els aplana a `m.cases`.
- Un nivell pot tenir `example` (programa resolt amb `summary`; s'executa amb `cases[0]`), `rules`, `steps`, `hint`, `goal`, `functions`, `cases` i `perCase`.
- Si canvies un codi d'error al client, actualitza **tres llocs**: `ERROR_MAP` a `challenge.js`, `ERRORS` a `app.py` i `FALLBACK_HINTS` a `ai.py`.
- El text de l'opció del selector i el seu `disabled` s'actualitzen junts amb `syncLevelOptions()`; no canviis només `disabled`.
- `paramLabel()` afegeix informació a l'etiqueta, però el valor de l'opció continua sent el paràmetre.

## Flux de treball amb Git
- Treballa sempre en una branca `feature/...` des de `main`. **No fer commits directament a `main`.**
- El company també puja canvis: abans de fusionar, `git fetch origin` i comprova si `origin/main` ha avançat.
- L'usuari demana explícitament el merge. No fusionar fins que ho digui.
- Missatges de commit en català, per exemple: `Simplifica el reactor i afegeix passos i objectius clars`.

### Estat actual
- `main` conté: cas 4 eliminat (`8a35560`), llums cas per cas, reactor simple (`be20dd5`), `CLAUDE.md` (`2f8e005`), robot amb 2 casos (3r i 4t eliminats) i codi/estructures diferents per nivell al Centre logístic (`elif` / `nested` / `sequential`).
- `main` també inclou el merge de `pau`: nivell recomanat al missatge del professor, columnes `level` a missatges/recomanacions/reinicis i `/challenge/<id>?level=N` per obrir el nivell assignat.
- `main` també inclou l'hivernacle amb nivell 1 «Reg amb patró» (parells/senars amb `i += 2`) i nivell 2 «Reg per fileres» (bucle niat `f`/`i`), amb temes visuals i animacions diferents.
- `challenge.js` desbloqueja **només** els nivells recomanats (`assignedLevels`); `?level=N` serveix per obrir directament aquell nivell. `colony.js` entra pel nivell recomanat més alt. La recomanació s'esborra en superar el nivell (`app.py`), però el nivell segueix obert perquè passa a `passed`.
- Branques antiques que **no** s'han de fer servir com a base: `feature/nivell-1-llums` (`be42831`, encara té el 3r i el 4t cas), `feature/nivells-0` (`613d4dc`), `feature/reactor-intuitivitat` (`b5b8b5f`). Si veus el cas de la caixa a `(0,0)` o el 4t cas, mira quina branca tens activa abans de canviar res.
- El codi `OVERHEAT` es manté al backend per compatibilitat, però el reactor simple ja no el pot generar.
- `main` també inclou la paleta dels exercicis aplicada a tota l'app amb `static/css/theme.css`; la foto `colonia-mart.png` ja no es fa servir i el mapa de la colònia és un esquema CSS. La lògica, les APIs i els ids/classes del DOM no han canviat.
- Branca de treball `feature/mapa-pixelart` (encara no fusionada): el mapa de la colònia porta un SVG pixelart decoratiu al fons; cada edifici del dibuix s'il·umina en construir la seva missió amb selectors `:has()`, sense tocar JavaScript.

## Comprovacions
Fitxers de prova temporals (no estan al repo): `C:\Users\Biel\AppData\Local\Temp\opencode\`
- `test_levels.js`: configuració, simuladors i runner (inclou els 3/4/5 slots del magatzem).
- `test_reactor_simple.js`: passos, objectiu visible i un programa per als 3 casos del reactor.
- `test_warehouse_levels.js`: DOM mínim del magatzem; obre cada nivell, omple els buits i executa les 2 cintes.
- `test_lights_per_case.js`: flux cas per cas de les llums amb un DOM mínim.
- `test_unlock_label.js`: etiqueta «Bloquejat» en desbloquejar un nivell.
- `test_unlock_exclusiu.js`: només el nivell recomanat queda desbloquejat, amb DOM mínim de `challenge.js`.
- `test_hivernacle.js`: nivells de reg amb patró i fileres, temes i animacions.
- `test_classe_alumne.py`: Flask, API, professor i progrés.

Ordres (des de l'arrel del repo):
```powershell
node --check static/js/challenge.js
node C:\Users\Biel\AppData\Local\Temp\opencode\test_levels.js
node C:\Users\Biel\AppData\Local\Temp\opencode\test_reactor_simple.js
node C:\Users\Biel\AppData\Local\Temp\opencode\test_warehouse_levels.js
node C:\Users\Biel\AppData\Local\Temp\opencode\test_lights_per_case.js
node C:\Users\Biel\AppData\Local\Temp\opencode\test_unlock_label.js
& .venv\Scripts\python.exe C:\Users\Biel\AppData\Local\Temp\opencode\test_classe_alumne.py
```

### Trucs per al DOM mínim dels tests Node
- El `set textContent` ha de buidar `children` (com fa el navegador); si no, s'acumulen línies falses a `program-area`.
- `classList` és un `Set` separat de la cadena `className`; comprova estats amb `classList.contains(...)`.
- El DOM del magatzem necessita `lastChild` i `childNodes` a l'stub (mount/render de `warehouse.js`).
- Es pot substituir `fetch` per registrar els cossos enviats a `/api/attempts`.

## Problemes freqüents
- Si el codi nou no es veu al navegador, recàrrega forçada (Ctrl+F5): els fitxers estàtics poden quedar en memòria.
- Si un pas falla, mira primer quina branca i quin commit tens (`git status --short --branch`).
- El `runner` acaba un intent quan l'últim cas falla o quan s'arriba a l'últim cas; en nivells `perCase` això s'ha de tenir en compte a `onFinish`.
