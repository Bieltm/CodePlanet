/* Repte 3 · Condicionals i lògica. Simulador determinista (sense eval). */
(function (g) {
  const CP = g.CP = g.CP || {}; CP.simulators = CP.simulators || {};
  const OPS = { and: (a, n) => a && n, or: (a, n) => a || n, andnot: (a, n) => a && !n };
  const DESTS = ['hivernacle', 'reciclatge', 'taller'];
  const expected = r => (r.tipus === 'aigua' ? (r.net ? 'hivernacle' : 'reciclatge') : 'taller');
  const mk = c => c.items.map(([nom, tipus, net], id) => ({ id, nom, tipus, net }));
  const label = r => r.nom + ' (net=' + (r.net ? 'True' : 'False') + ')';
  const opText = op => op === 'andnot' ? 'and not' : op;
  const CMP = { eq: (a, b) => a === b, ne: (a, b) => a !== b };
  const cmpText = op => op === 'ne' ? '!=' : '==';
  let ctx = null;

  function simulate(sel, c, m) {
    const shape = (m && m.shape) || 'elif';
    const items = mk(c), sent = [], frames = [], wrong = [];
    const push = (line, msg, extra) => frames.push({ line, msg, state: { items, sent: sent.slice(), current: null, ...(extra && extra.st) }, ...(extra && extra.f) });
    push(null, 'Cinta amb ' + items.length + ' recursos.');
    for (const r of items) {
      push(1, 'Següent recurs: ' + label(r) + '.', { st: { current: r.id } });
      const aigua = r.tipus === 'aigua', st = { current: r.id };
      let dest = null, line = null;
      if (shape === 'nested') {
        const outer = CMP[sel.op0](r.tipus, 'aigua');
        push(2, 'if tipus ' + cmpText(sel.op0) + ' "aigua" → ' + (outer ? 'Vertader' : 'Fals') + '.', { st });
        if (outer) {
          push(3, 'if net → ' + (r.net ? 'Vertader' : 'Fals') + '.', { st });
          if (r.net) { dest = sel.d1; line = 4; }
          else { push(5, 'else → Fals.', { st }); dest = sel.d2; line = 6; }
        } else { push(7, 'else → Fals.', { st }); dest = sel.d3; line = 8; }
      } else if (shape === 'sequential') {
        const eines = r.tipus === 'eines';
        push(2, 'if tipus == "eines" → ' + (eines ? 'Vertader' : 'Fals') + '.', { st });
        if (eines) { dest = sel.d1; line = 3; }
        else {
          const c1 = OPS[sel.op1](aigua, r.net);
          push(4, 'if tipus == "aigua" ' + opText(sel.op1) + ' net → ' + (c1 ? 'Vertader' : 'Fals') + '.', { st });
          if (c1) { dest = sel.d2; line = 5; }
          else {
            const c2 = OPS[sel.op2](aigua, r.net);
            push(6, 'if tipus == "aigua" ' + opText(sel.op2) + ' net → ' + (c2 ? 'Vertader' : 'Fals') + '.', { st });
            if (c2) { dest = sel.d3; line = 7; }
            else push(null, 'Cap condició ha enviat «' + label(r) + '».', { f: { error: true } });
          }
        }
      } else {
        const cond = OPS[sel.op](aigua, r.net);
        push(2, 'if tipus == "aigua" ' + opText(sel.op) + ' net → ' + (cond ? 'Vertader' : 'Fals') + '.', { st });
        if (cond) { dest = sel.d1; line = 3; }
        else if (sel.op2) {
          const cond2 = OPS[sel.op2](aigua, r.net);
          push(4, 'elif tipus == "aigua" ' + opText(sel.op2) + ' net → ' + (cond2 ? 'Vertader' : 'Fals') + '.', { st });
          if (cond2) { dest = sel.d2; line = 5; } else { dest = sel.d3; line = 7; }
        } else {
          push(4, 'elif tipus == "aigua" → ' + (aigua ? 'Vertader' : 'Fals') + '.', { st });
          if (aigua) { dest = sel.d2; line = 5; } else { dest = sel.d3 || 'taller'; line = 7; }
        }
      }
      if (dest == null) { wrong.push({ r, dest: 'cap destí' }); continue; }
      const ok = dest === expected(r);
      sent.push({ id: r.id, dest, ok }); if (!ok) wrong.push({ r, dest });
      push(line, 'enviar(' + r.nom + ', "' + dest + '")' + (ok ? '.' : ' ✕ destí incorrecte.'), { st, f: ok ? {} : { error: true } });
    }
    let err = null, hint = '';
    if (wrong.length) {
      const w = wrong[0];
      const badOperator = shape === 'nested' ? sel.op0 === 'ne'
        : shape === 'sequential' ? (sel.op1 === 'or' || sel.op2 !== 'andnot')
          : (sel.op === 'or' || sel.op2 === 'or' || sel.op2 === 'and');
      err = badOperator ? 'wrong_operator' : 'wrong_destination';
      hint = w.dest === 'cap destí'
        ? 'Cap condició ha enviat «' + label(w.r) + '». Repassa els operadors perquè aquest recurs no es quedi sense destí.'
        : err === 'wrong_operator'
          ? 'Hi ha recursos que entren en una condició quan no tocava, com «' + label(w.r) + '». Pensa què fan els comparadors i operadors.'
          : 'El recurs «' + label(w.r) + '» ha anat a "' + w.dest + '". Comprova quin destí correspon a cada branca.';
      push(null, wrong.length + ' recurs(os) mal classificats.', { f: { error: true } });
    } else push(null, 'Tots els recursos classificats correctament.');
    return { frames, ok: !err, errorType: err, hint };
  }

  function mount(el, c) {
    el.innerHTML = ''; el.className = 'scene scene-warehouse';
    const belt = CP.h('div', 'belt'), bins = CP.h('div', 'bins'), binEls = {};
    DESTS.forEach(d => {
      const b = CP.h('div', 'bin'); b.dataset.dest = d;
      b.append(CP.h('strong', null, d), CP.h('div', 'bin-items')); bins.appendChild(b); binEls[d] = b.lastChild;
    });
    el.append(CP.h('div', 'hud', 'Cinta transportadora'), belt, bins); ctx = { c, belt, binEls };
  }

  function chip(r, cls) {
    const e = CP.h('div', 'item ' + cls);
    e.append(CP.h('span', null, (r.tipus === 'aigua' ? '💧' : '🔧') + ' ' + r.nom), CP.h('small', null, 'tipus="' + r.tipus + '" · net=' + (r.net ? 'True' : 'False')));
    return e;
  }

  function render(f) {
    const st = f.state, done = new Map(st.sent.map(s => [s.id, s]));
    ctx.belt.textContent = '';
    st.items.forEach(r => { if (!done.has(r.id)) ctx.belt.appendChild(chip(r, st.current === r.id ? 'current' : '')); });
    if (!ctx.belt.childNodes.length) ctx.belt.appendChild(CP.h('span', 'belt-empty', 'Cinta buida'));
    DESTS.forEach(d => ctx.binEls[d].textContent = '');
    st.sent.forEach(s => {
      const r = st.items[s.id], e = chip(r, s.ok ? 'ok' : 'bad');
      e.firstChild.textContent = (s.ok ? '✓ ' : '✕ ') + e.firstChild.textContent;
      ctx.binEls[s.dest].appendChild(e);
    });
  }

  CP.simulators.warehouse = { simulate, mount, render, idle: c => ({ line: null, msg: 'La cinta espera instruccions.', state: { items: mk(c), sent: [], current: null } }) };
  if (typeof module !== 'undefined') module.exports = CP.simulators.warehouse;
})(typeof window !== 'undefined' ? window : globalThis);
