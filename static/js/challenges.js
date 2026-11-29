/* Configuració dels reptes (IDs 1–3, nivells interns 0–2). Dades només; la lògica és als simuladors. */
(function (g) {
  const CP = g.CP = g.CP || {};
  CP.simulators = CP.simulators || {};

  // Els nivells són interns: no canviem els IDs de missió (1–3) de la base de dades.
  // Els casos es conserven en una llista plana per als simuladors i el runner existents.
  const withLevels = (m) => {
    m.levels.forEach((level, index) => {
      level.cases.forEach(c => { c.level = index; c.levelName = level.nom; });
      // L’exemple sempre es resol amb el primer cas del nivell; no cal repetir-lo a la configuració.
      if (level.example && !level.example.case) level.example.case = level.cases[0];
    });
    m.cases = m.levels.flatMap(level => level.cases);
    return m;
  };

  CP.missions = {
    1: withLevels({
      id: 1, number: '01', concept: 'PROGRAMACIÓ · SEQÜÈNCIES',
      title: 'Base central',
      goal: 'Porta la caixa fins a la base i construeix l’edifici. El robot executa les instruccions en ordre.',
      building: 'Base central', scene: 'BASE CENTRAL', sim: 'robot', editor: 'sequence',
      hint: 'Afegeix instruccions, canvia’n l’ordre amb ↑ ↓ o elimina-les amb ✕. Clica una línia per veure’n la previsió.',
      grid: { w: 4, h: 3 },
      palette: ['dreta', 'esquerra', 'amunt', 'avall', 'recollir', 'construir'],
      levels: [
        {
          nom: 'Nivell 0',
          cases: [
            { robot: { x: 0, y: 2 }, box: { x: 1, y: 2 }, obstacle: { x: 1, y: 1 }, base: { x: 3, y: 0 } },
            { robot: { x: 0, y: 2 }, box: { x: 1, y: 2 }, obstacle: { x: 2, y: 1 }, base: { x: 3, y: 0 } }
            // S’han eliminat el 3r cas (caixa a 0,0) i el 4t cas avançat: feien massa difícil el nivell 0.
          ]
        },
        {
          // Pont entre el nivell 0 i el reactor: funcions amb paràmetres sense efectes amagats.
          nom: 'Nivell 1',
          title: 'Sala de control', concept: 'PROGRAMACIÓ · FUNCIONS',
          scene: 'SALA DE CONTROL', building: 'Sala de control',
          goal: 'Deixa enceses exactament les llums que demana el cas. Les altres han de quedar apagades.',
          hint: 'Clica una funció per afegir-la i tria la llum al desplegable. Cada cas s’executa per separat: modifica el programa abans de passar al següent. Clica una línia per veure quines llums queden enceses.',
          rules: ['Objectiu: només les llums indicades', 'encendre(llum) l’encén · apagar(llum) l’apaga',
                  'L’última ordre sobre una llum és la que compta', 'Cada cas té el seu objectiu: canvia el codi entre casos'],
          example: {
            title: 'Exemple resolt · només la llum roja',
            summary: 'Objectiu: només la roja encesa',
            program: [{ fn: 'encendre', param: 'roja' }]
          },
          sim: 'lights', editor: 'program', perCase: true,
          functions: [
            { name: 'encendre', label: 'encendre(llum)', params: ['roja', 'verda', 'blava'] },
            { name: 'apagar', label: 'apagar(llum)', params: ['roja', 'verda', 'blava'] }
          ],
          cases: [
            { initial: [], target: ['roja'] },
            { initial: [], target: ['roja', 'blava'] },
            { initial: ['verda'], target: ['roja', 'blava'] }
          ]
        },
        {
          // Funcions amb paràmetres, sense efectes amagats: un sol programa per als 3 casos.
          nom: 'Nivell 2',
          title: 'Reactor d’energia', concept: 'PROGRAMACIÓ · FUNCIONS',
          scene: 'REACTOR D’ENERGIA', building: 'Reactor',
          goal: 'Carrega la bateria, connecta els edificis i activa el reactor. El mateix programa s’executa en els 3 casos: genera prou energia per al més exigent (50%) i connecta els tres edificis. No cal ser exacte.',
          hint: 'Segueix els tres passos de «Com resoldre-ho» i clica una línia per veure la bateria i els edificis abans i després. La fitxa «Objectiu» de la simulació diu el mínim d’energia i quins edificis cal il·luminar.',
          rules: ['Objectiu de cada cas: almenys l’energia indicada i els edificis indicats',
                  'Un sol programa per als 3 casos: 50% i els tres edificis ho cobreixen tot',
                  'L’energia sobrant i els edificis extres no són un error',
                  'activar_reactor() ha de ser l’última línia'],
          steps: [
            'Genera energia amb generar_energia(50). Cinquanta és el màxim que demana qualsevol cas.',
            'Connecta els tres edificis: connectar(base), connectar(hivernacle) i connectar(magatzem).',
            'Acaba amb activar_reactor(). Això il·lumina els edificis que demana cada cas.'
          ],
          example: {
            title: 'Exemple resolt · un programa per als 3 casos',
            summary: 'Objectiu: 50% · els tres edificis · un programa per a tots',
            program: [
              { fn: 'generar_energia', param: '50' },
              { fn: 'connectar', param: 'base' },
              { fn: 'connectar', param: 'hivernacle' },
              { fn: 'connectar', param: 'magatzem' },
              { fn: 'activar_reactor', param: null }
            ]
          },
          sim: 'reactor', editor: 'program',
          functions: [
            { name: 'generar_energia', label: 'generar_energia(quantitat)', params: [10, 20, 30, 40, 50] },
            { name: 'connectar', label: 'connectar(edifici)', params: ['base', 'hivernacle', 'magatzem'] },
            { name: 'activar_reactor', label: 'activar_reactor()', params: [] }
          ],
          cases: [
            { need: 30, buildings: ['hivernacle'] },
            { need: 40, buildings: ['base', 'magatzem'] },
            { need: 50, buildings: ['base', 'hivernacle', 'magatzem'] }
          ]
        }
      ]
    }),
    2: withLevels({
      id: 2, number: '02', concept: 'PROGRAMACIÓ · BUCLES',
      title: 'Automatitza l’hivernacle',
      goal: 'Configura el robot perquè regui totes les plantes de la colònia sense haver de repetir manualment cada instrucció.',
      building: 'Hivernacle', scene: 'HIVERNACLE', sim: 'greenhouse', editor: 'slots',
      hint: 'Tria una opció a cada forat. Cada nivell es prova amb quantitats de plantes diferents.',
      code: [
        { parts: ['i = ', { slot: 'init' }] },
        { parts: ['while ', { slot: 'cond' }, ':'] },
        { indent: 1, parts: ['regar(plantes[i])'] },
        { indent: 1, parts: [{ slot: 'update' }] }
      ],
      slots: {
        init:   { label: 'valor inicial', options: [['i1', '1'], ['i0', '0']] },
        cond:   { label: 'condició', options: [['le', 'i <= len(plantes)'], ['ltm1', 'i < len(plantes)-1'], ['lt', 'i < len(plantes)']] },
        update: { label: 'actualització', options: [['p2', 'i += 2'], ['p1', 'i += 1'], ['p0', 'i += 0']] }
      },
      levels: [
        {
          nom: 'Nivell 0',
          theme: 'brots',
          cases: [{ n: 3 }, { n: 5 }, { n: 7 }]
        },
        {
          nom: 'Nivell 1',
          title: 'Reg amb patró',
          concept: 'PROGRAMACIÓ · BUCLES AMB PAS',
          goal: 'Rega només les plantes que demani el cas: les dels índexs parells o els dels senars.',
          hint: 'Tria on comença i de quant en quant avança i. No cal regar-les totes: fixa’t en el patró de cada cas.',
          rules: ['Objectiu: només les plantes del patró', 'i = 0 és la primera planta · i = 1, la segona', 'i += 2 salta de dues en dues'],
          theme: 'patro',
          cases: [
            { n: 4, objectiu: 'senars', mode: 'pattern' },
            { n: 6, objectiu: 'parells', mode: 'pattern' },
            { n: 9, objectiu: 'senars', mode: 'pattern' }
          ]
        },
        {
          nom: 'Nivell 2',
          title: 'Reg per fileres',
          concept: 'PROGRAMACIÓ · BUCLES NIATS',
          goal: 'Rega cada planta de cada filera una sola vegada, passant d’una filera a la següent.',
          hint: 'El bucle de dins recorre una filera i el de fora passa a la següent. Vigila com es reinicia i en començar cada filera.',
          rules: ['f recorre les fileres · i recorre les plantes de la filera actual', 'En acabar una filera, cal passar a la següent', 'Cap planta pot quedar sense regar ni rebre aigua dues vegades'],
          theme: 'fileres',
          sim: 'greenhouse',
          code: [
            { parts: ['f = ', { slot: 'finit' }] },
            { parts: ['while ', { slot: 'fcond' }, ':'] },
            { indent: 1, parts: ['i = 0'] },
            { indent: 1, parts: ['while ', { slot: 'icond' }, ':'] },
            { indent: 2, parts: ['regar(fileres[f][i])'] },
            { indent: 2, parts: [{ slot: 'iupdate' }] },
            { indent: 1, parts: [{ slot: 'fupdate' }] }
          ],
          slots: {
            finit:   { label: 'fila inicial', options: [['f1', '1'], ['f0', '0']] },
            fcond:   { label: 'condició de la filera', options: [['fle', 'f <= len(fileres)'], ['fltm1', 'f < len(fileres)-1'], ['flt', 'f < len(fileres)']] },
            icond:   { label: 'condició de la planta', options: [['ile', 'i <= len(fileres[f])'], ['iltm1', 'i < len(fileres[f])-1'], ['ilt', 'i < len(fileres[f])']] },
            iupdate: { label: 'actualització de i', options: [['p2', 'i += 2'], ['p1', 'i += 1'], ['p0', 'i += 0']] },
            fupdate: { label: 'actualització de f', options: [['p2', 'f += 2'], ['p0', 'f += 0'], ['p1', 'f += 1']] }
          },
          cases: [
            { fileres: [[3, 3], [2, 4]], mode: 'rows' },
            { fileres: [[1, 5], [4, 2]], mode: 'rows' },
            { fileres: [[2, 2, 3]], mode: 'rows' }
          ]
        }
      ]
    }),
    3: withLevels({
      id: 3, number: '03', concept: 'PROGRAMACIÓ · CONDICIONALS',
      title: 'Centre logístic',
      goal: 'Classifica cada recurs de la cinta: aigua neta a l’hivernacle, aigua bruta al reciclatge i eines al taller.',
      building: 'Centre logístic', scene: 'CENTRE LOGÍSTIC', sim: 'warehouse', editor: 'slots',
      hint: 'Cada nivell té un codi diferent: buits senzills, condicions niades i, al final, tres if independents. Fixa’t en l’estructura abans de triar operadors i destinacions.',
      levels: [
        {
          nom: 'Nivell 0',
          goal: 'Classifica cada recurs de la cinta: aigua neta a l’hivernacle, aigua bruta al reciclatge i eines al taller.',
          code: [
            { parts: ['for recurs in recursos:'] },
            { indent: 1, parts: ['if recurs.tipus == "aigua" ', { slot: 'op' }, ' recurs.net:'] },
            { indent: 2, parts: ['enviar(recurs, ', { slot: 'd1' }, ')'] },
            { indent: 1, parts: ['elif recurs.tipus == "aigua":'] },
            { indent: 2, parts: ['enviar(recurs, ', { slot: 'd2' }, ')'] },
            { indent: 1, parts: ['else:'] },
            { indent: 2, parts: ['enviar(recurs, "taller")'] }
          ],
          slots: {
            op: { label: 'operador', options: [['or', 'or'], ['andnot', 'and not'], ['and', 'and']] },
            d1: { label: 'destinació aigua neta', options: [['taller', '"taller"'], ['hivernacle', '"hivernacle"'], ['reciclatge', '"reciclatge"']] },
            d2: { label: 'destinació aigua bruta', options: [['hivernacle', '"hivernacle"'], ['taller', '"taller"'], ['reciclatge', '"reciclatge"']] }
          },
          cases: [
            { items: [['Aigua', 'aigua', true], ['Aigua', 'aigua', false], ['Eina', 'eines', true], ['Eina', 'eines', false]] },
            { items: [['Eina', 'eines', true], ['Aigua', 'aigua', false], ['Eina', 'eines', false], ['Aigua', 'aigua', true]] }
          ]
        },
        {
          nom: 'Nivell 1',
          shape: 'nested',
          goal: 'Classifica cada recurs de la cinta: aigua neta a l’hivernacle, aigua bruta al reciclatge i eines al taller. En aquest nivell la classificació està niada dins d’un segon if: tria == o != i el destí de cada branca.',
          code: [
            { parts: ['for recurs in recursos:'] },
            { indent: 1, parts: ['if recurs.tipus ', { slot: 'op0' }, ' "aigua":'] },
            { indent: 2, parts: ['if recurs.net:'] },
            { indent: 3, parts: ['enviar(recurs, ', { slot: 'd1' }, ')'] },
            { indent: 2, parts: ['else:'] },
            { indent: 3, parts: ['enviar(recurs, ', { slot: 'd2' }, ')'] },
            { indent: 1, parts: ['else:'] },
            { indent: 2, parts: ['enviar(recurs, ', { slot: 'd3' }, ')'] }
          ],
          slots: {
            op0: { label: 'comparador', options: [['ne', '!='], ['eq', '==']] },
            d1: { label: 'destinació aigua neta', options: [['taller', '"taller"'], ['hivernacle', '"hivernacle"'], ['reciclatge', '"reciclatge"']] },
            d2: { label: 'destinació aigua bruta', options: [['hivernacle', '"hivernacle"'], ['taller', '"taller"'], ['reciclatge', '"reciclatge"']] },
            d3: { label: 'destinació eines', options: [['hivernacle', '"hivernacle"'], ['taller', '"taller"'], ['reciclatge', '"reciclatge"']] }
          },
          cases: [
            { items: [['Aigua', 'aigua', true], ['Eina', 'eines', false], ['Aigua bruta', 'aigua', false], ['Eina 2', 'eines', true], ['Aigua 2', 'aigua', true]] },
            { items: [['Eina', 'eines', false], ['Aigua', 'aigua', false], ['Aigua 2', 'aigua', true], ['Eina 2', 'eines', false], ['Aigua 3', 'aigua', true], ['Aigua bruta 2', 'aigua', false]] }
          ]
        },
        {
          nom: 'Nivell 2',
          shape: 'sequential',
          goal: 'Classifica cada recurs de la cinta: aigua neta a l’hivernacle, aigua bruta al reciclatge i eines al taller. En aquest nivell la mateixa classificació està escrita en tres if independents sense else: tria els dos operadors i els tres destins.',
          code: [
            { parts: ['for recurs in recursos:'] },
            { indent: 1, parts: ['if recurs.tipus == "eines":'] },
            { indent: 2, parts: ['enviar(recurs, ', { slot: 'd1' }, ')'] },
            { indent: 1, parts: ['if recurs.tipus == "aigua" ', { slot: 'op1' }, ' recurs.net:'] },
            { indent: 2, parts: ['enviar(recurs, ', { slot: 'd2' }, ')'] },
            { indent: 1, parts: ['if recurs.tipus == "aigua" ', { slot: 'op2' }, ' recurs.net:'] },
            { indent: 2, parts: ['enviar(recurs, ', { slot: 'd3' }, ')'] }
          ],
          slots: {
            d1: { label: 'destinació eines', options: [['hivernacle', '"hivernacle"'], ['taller', '"taller"'], ['reciclatge', '"reciclatge"']] },
            op1: { label: 'operador 1', options: [['or', 'or'], ['and', 'and']] },
            d2: { label: 'destinació aigua neta', options: [['taller', '"taller"'], ['hivernacle', '"hivernacle"'], ['reciclatge', '"reciclatge"']] },
            op2: { label: 'operador 2', options: [['and', 'and'], ['or', 'or'], ['andnot', 'and not']] },
            d3: { label: 'destinació aigua bruta', options: [['hivernacle', '"hivernacle"'], ['taller', '"taller"'], ['reciclatge', '"reciclatge"']] }
          },
          cases: [
            { items: [['Aigua neta', 'aigua', true], ['Aigua bruta', 'aigua', false], ['Eina', 'eines', true], ['Eina bruta', 'eines', false], ['Aigua neta 2', 'aigua', true]] },
            { items: [['Eina', 'eines', true], ['Aigua bruta', 'aigua', false], ['Eina 2', 'eines', false], ['Aigua neta', 'aigua', true], ['Aigua bruta 2', 'aigua', false], ['Eina 3', 'eines', true]] }
          ]
        }
      ]
    })
  };
})(window);
