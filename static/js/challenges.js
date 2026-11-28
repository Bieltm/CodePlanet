/* Configuració dels reptes (IDs 1–3). Dades només; la lògica és als simuladors. */
(function (g) {
  const CP = g.CP = g.CP || {};
  CP.simulators = CP.simulators || {};

  CP.missions = {
    1: {
      id: 1, number: '01', concept: 'PROGRAMACIÓ · SEQÜÈNCIES',
      title: 'Base central',
      goal: 'Porta la caixa fins a la base i construeix l’edifici. El robot executa les instruccions en ordre.',
      building: 'Base central', scene: 'BASE CENTRAL', sim: 'robot', editor: 'sequence',
      hint: 'Afegeix instruccions, canvia’n l’ordre amb ↑ ↓ o elimina-les amb ✕. Clica una línia per veure’n la previsió.',
      grid: { w: 4, h: 3 },
      palette: ['dreta', 'esquerra', 'amunt', 'avall', 'recollir', 'construir'],
      cases: [
        { robot: { x: 0, y: 2 }, box: { x: 1, y: 2 }, obstacle: { x: 1, y: 1 }, base: { x: 3, y: 0 } },
        { robot: { x: 0, y: 2 }, box: { x: 1, y: 2 }, obstacle: { x: 2, y: 1 }, base: { x: 3, y: 0 } }
      ]
    },
    2: {
      id: 2, number: '02', concept: 'PROGRAMACIÓ · BUCLES',
      title: 'Automatitza l’hivernacle',
      goal: 'Configura el robot perquè regui totes les plantes de la colònia sense haver de repetir manualment cada instrucció.',
      building: 'Hivernacle', scene: 'HIVERNACLE', sim: 'greenhouse', editor: 'slots',
      hint: 'Tria una opció a cada forat. El programa es prova amb 3, 5 i 7 plantes.',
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
      cases: [{ n: 3 }, { n: 5 }, { n: 7 }]
    },
    3: {
      id: 3, number: '03', concept: 'PROGRAMACIÓ · CONDICIONALS',
      title: 'Centre logístic',
      goal: 'Classifica cada recurs de la cinta: aigua neta a l’hivernacle, aigua bruta al reciclatge i eines al taller.',
      building: 'Centre logístic', scene: 'CENTRE LOGÍSTIC', sim: 'warehouse', editor: 'slots',
      hint: 'Tria l’operador i les dues destinacions. El programa es prova amb dues cintes diferents.',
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
        d1: { label: 'destinació', options: [['taller', '"taller"'], ['hivernacle', '"hivernacle"'], ['reciclatge', '"reciclatge"']] },
        d2: { label: 'destinació', options: [['hivernacle', '"hivernacle"'], ['taller', '"taller"'], ['reciclatge', '"reciclatge"']] }
      },
      cases: [
        { items: [['Aigua', 'aigua', true], ['Aigua', 'aigua', false], ['Eina', 'eines', true], ['Eina', 'eines', false]] },
        { items: [['Eina', 'eines', true], ['Aigua', 'aigua', false], ['Eina', 'eines', false], ['Aigua', 'aigua', true]] }
      ]
    }
  };
})(window);
