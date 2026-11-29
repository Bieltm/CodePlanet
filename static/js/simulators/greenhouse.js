/* Repte 2 · Variables, arrays i bucles. Simulador determinista (sense eval).
   Tres modes: bucle simple, bucle amb patró (pas) i bucle niats per fileres. */
(function (g) {
  const CP = g.CP = g.CP || {}; CP.simulators = CP.simulators || {};

  const COND = {
    lt: ['i < len(plantes)', (i, n) => i < n],
    le: ['i <= len(plantes)', (i, n) => i <= n],
    ltm1: ['i < len(plantes)-1', (i, n) => i < n - 1]
  };
  const STEP = { p1: 1, p0: 0, p2: 2 };
  const FCOND = {
    flt: ['f < len(fileres)', (f, r) => f < r],
    fle: ['f <= len(fileres)', (f, r) => f <= r],
    fltm1: ['f < len(fileres)-1', (f, r) => f < r - 1]
  };
  const ICOND = {
    ilt: ['i < len(fileres[f])', (i, n) => i < n],
    ile: ['i <= len(fileres[f])', (i, n) => i <= n],
    iltm1: ['i < len(fileres[f])-1', (i, n) => i < n - 1]
  };
  const DRY = {
    brots: ['🌱', '🌱', '🌿'],
    patro: ['🌱', '🪴', '🌱', '🌿'],
    fileres: ['🥬', '🍅', '🌱', '🪴']
  };
  const WET = {
    brots: ['🌿', '🌿', '🌱'],
    patro: ['🌿', '🌻', '🌿', '🥬'],
    fileres: ['🥬', '🍅', '🌿', '🌻']
  };
  let ctx = null;

  const modeOf = c => c.mode || (c.fileres ? 'rows' : c.objectiu ? 'pattern' : 'all');
  const themeOf = (active, c) => (active && active.theme) || c.theme || 'brots';
  const stepOf = key => Object.prototype.hasOwnProperty.call(STEP, key) ? STEP[key] : 0;

  function targetIndices(c) {
    const n = c.n || 0;
    if (c.objectiu === 'senars') return Array.from({ length: Math.ceil(n / 2) }, (_, k) => 2 * k + 1);
    if (c.objectiu === 'parells') return Array.from({ length: Math.ceil(n / 2) }, (_, k) => 2 * k);
    return null;
  }

  function iconFor(theme, k, wet) {
    const set = (wet ? WET : DRY)[theme] || (wet ? WET.brots : DRY.brots);
    return set[k % set.length];
  }

  function emptyLineState(c, active) {
    const n = c.n || 0;
    return {
      kind: 'line', theme: themeOf(active, c), i: null, n,
      watered: Array(n).fill(0), active: null, missed: [], target: targetIndices(c)
    };
  }

  function emptyRowsState(c, active) {
    const rows = (c.fileres || []).map(r => r.slice());
    return {
      kind: 'rows', theme: themeOf(active, c), f: null, i: null, rows,
      watered: rows.map(r => Array(r.length).fill(0)), active: null, missed: []
    };
  }

  const idleState = (c, active) => modeOf(c) === 'rows'
    ? emptyRowsState(c, active) : emptyLineState(c, active);

  function snap(st) {
    if (st.kind === 'rows') return {
      kind: 'rows', theme: st.theme, f: st.f, i: st.i,
      rows: st.rows.map(r => r.slice()),
      watered: st.watered.map(r => r.slice()),
      active: st.active ? { ...st.active } : null,
      missed: st.missed.map(m => ({ ...m }))
    };
    return {
      kind: 'line', theme: st.theme, i: st.i, n: st.n,
      watered: st.watered.slice(), active: st.active,
      missed: st.missed.slice(), target: st.target ? st.target.slice() : null
    };
  }

  const push = (frames, st, line, msg, extra) =>
    frames.push({ line, msg, state: snap(st), ...(extra || {}) });

  /* ---------- Nivell 0 i 1 · una sola línia de plantes ---------- */
  function simulateLine(sel, c, active) {
    const n = c.n || 0, target = targetIndices(c), st = emptyLineState(c, active), frames = [];
    const [txt, cond] = COND[sel.cond] || COND.lt, step = stepOf(sel.update);
    let i = sel.init === 'i1' ? 1 : 0, err = null, guard = 0, hint = '';
    st.i = i;
    push(frames, st, null, n + ' plantes (índexs 0 a ' + (n - 1) + ').');
    push(frames, st, 1, 'i = ' + i);
    for (;;) {
      const r = cond(i, n);
      push(frames, st, 2, txt + ' amb i = ' + i + ' i longitud ' + n + ': ' + (r ? 'Vertader' : 'Fals') + '.');
      if (!r) break;
      if (++guard > n + 1) { err = 'infinite_loop'; break; }
      if (i < 0 || i >= n) {
        err = 'out_of_range';
        hint = 'S’ha intentat regar una planta que no existeix. Pensa quin és l’últim índex vàlid amb ' + n + ' plantes.';
        st.active = null;
        push(frames, st, 3, 'regar(plantes[' + i + ']): no existeix aquesta posició (longitud ' + n + ').', { error: true });
        break;
      }
      st.watered[i]++; st.active = i;
      push(frames, st, 3, 'El robot rega la planta ' + i + '.');
      const prev = i; i += step; st.i = i;
      push(frames, st, 4, 'i passa de ' + prev + ' a ' + i + '.');
      if (i === prev) { err = 'infinite_loop'; break; }
    }
    if (err === 'infinite_loop') {
      hint = 'La variable i no canvia i el bucle no acaba. Què hauria de passar a i a cada volta?';
      st.active = null;
      push(frames, st, 4, 'El bucle no avança: i es queda igual.', { error: true });
    } else if (!err) {
      st.active = null;
      const bad = [];
      for (let k = 0; k < n; k++) {
        if (target) {
          const want = target.includes(k);
          if (want ? st.watered[k] !== 1 : st.watered[k] > 0) bad.push(k);
        } else if (st.watered[k] === 0) bad.push(k);
      }
      if (bad.length) {
        err = 'skipped_plants'; st.missed = bad;
        hint = target
          ? 'El patró demanat és ' + c.objectiu + '. Revisa per on comença i i de quant en quant avança.'
          : 'Hi ha plantes sense regar (índexs ' + bad.join(', ') + '). Comprova per on comença i com avança i.';
        push(frames, st, null, 'El bucle acaba, però no s’ha regat el conjunt de plantes demanat.', { error: true });
      } else {
        push(frames, st, null, target
          ? 'Plantes ' + c.objectiu + ' regades exactament una vegada.'
          : 'Totes les plantes regades exactament una vegada.');
      }
    }
    return { frames, ok: !err, errorType: err, hint };
  }

  /* ---------- Nivell 2 · fileres amb bucle dins del bucle ---------- */
  function simulateRows(sel, c, active) {
    const st = emptyRowsState(c, active), frames = [], rows = st.rows;
    const [fTxt, fCond] = FCOND[sel.fcond] || FCOND.flt;
    const [iTxt, iCond] = ICOND[sel.icond] || ICOND.ilt;
    const iStep = stepOf(sel.iupdate), fStep = stepOf(sel.fupdate);
    let f = sel.finit === 'f1' ? 1 : 0, err = null, guardF = 0, hint = '';
    st.f = f;
    push(frames, st, null, rows.length + ' fileres. Cal regar totes les plantes de cada filera.');
    push(frames, st, 1, 'f = ' + f);
    for (;;) {
      const rf = fCond(f, rows.length);
      push(frames, st, 2, fTxt + ' amb f = ' + f + ': ' + (rf ? 'Vertader' : 'Fals') + '.');
      if (!rf) break;
      if (++guardF > rows.length + 1) { err = 'infinite_loop'; break; }
      if (f < 0 || f >= rows.length) {
        err = 'out_of_range';
        hint = 'La filera ' + f + ' no existeix. Amb ' + rows.length + ' fileres, l’última és la ' + (rows.length - 1) + '.';
        st.active = null;
        push(frames, st, 2, 'La filera ' + f + ' no existeix.', { error: true });
        break;
      }
      let i = 0, guardI = 0;
      st.i = 0;
      push(frames, st, 3, 'i = 0 per començar la filera ' + (f + 1) + '.');
      for (;;) {
        const ri = iCond(i, rows[f].length);
        push(frames, st, 4, iTxt + ' amb i = ' + i + ' i ' + rows[f].length + ' plantes: ' + (ri ? 'Vertader' : 'Fals') + '.');
        if (!ri) break;
        if (++guardI > rows[f].length + 1) { err = 'infinite_loop'; break; }
        if (i < 0 || i >= rows[f].length) {
          err = 'out_of_range';
          hint = 'La planta ' + i + ' no existeix a la filera ' + f + '. Revisa la condició del bucle interior.';
          st.active = null;
          push(frames, st, 5, 'regar(fileres[' + f + '][' + i + ']): no existeix aquesta planta.', { error: true });
          break;
        }
        st.watered[f][i]++; st.active = { f, i };
        push(frames, st, 5, 'El robot rega la planta ' + (i + 1) + ' de la filera ' + (f + 1) + '.');
        const prevI = i; i += iStep; st.i = i;
        push(frames, st, 6, 'i passa de ' + prevI + ' a ' + i + '.');
        if (i === prevI) { err = 'infinite_loop'; break; }
      }
      if (err) break;
      const prevF = f; f += fStep; st.f = f;
      push(frames, st, 7, 'f passa de ' + prevF + ' a ' + f + '.');
      if (f === prevF) { err = 'infinite_loop'; break; }
    }
    if (err === 'infinite_loop') {
      hint = 'Un dels dos bucles no avança. Revisa les actualitzacions de i i de f.';
      st.active = null;
      push(frames, st, 7, 'El bucle no avança: la variable es queda igual.', { error: true });
    } else if (!err) {
      st.active = null;
      const missed = [], repeated = [];
      rows.forEach((row, fi) => row.forEach((_, ii) => {
        if (st.watered[fi][ii] === 0) missed.push({ f: fi, i: ii });
        else if (st.watered[fi][ii] > 1) repeated.push({ f: fi, i: ii });
      }));
      if (missed.length || repeated.length) {
        err = 'skipped_plants'; st.missed = missed.concat(repeated);
        hint = missed.length
          ? 'Falten plantes per regar a les fileres ' + [...new Set(missed.map(m => m.f + 1))].join(', ') + '.'
          : 'Algunes plantes han rebut aigua dues vegades. Comprova el salt del bucle interior.';
        push(frames, st, null, 'El bucle acaba, però alguna filera no s’ha regat bé.', { error: true });
      } else {
        push(frames, st, null, 'Totes les plantes de totes les fileres s’han regat una sola vegada.');
      }
    }
    return { frames, ok: !err, errorType: err, hint };
  }

  function simulate(sel, c, active) {
    return modeOf(c) === 'rows' ? simulateRows(sel, c, active) : simulateLine(sel, c, active);
  }

  function makePlant(label, theme, k) {
    const p = CP.h('div', 'plant');
    p.dataset.index = k;
    p.append(CP.h('span', 'plant-icon', iconFor(theme, k, false)), CP.h('small', null, label));
    return p;
  }

  function mount(el, c, active) {
    const mode = modeOf(c), theme = themeOf(active, c);
    el.innerHTML = '';
    el.className = 'scene scene-greenhouse theme-' + theme + ' mode-' + mode;
    const hud = CP.h('div', 'hud'), vi = CP.h('span', 'chip'), vn = CP.h('span', 'chip');
    hud.append(vi, vn);
    let objChip, robot, plants = [];

    if (mode === 'rows') {
      objChip = CP.h('span', 'chip', 'Objectiu: ' + c.fileres.length + ' fileres');
      hud.append(objChip);
      const grid = CP.h('div', 'greenhouse-rows');
      c.fileres.forEach((row, fi) => {
        const line = CP.h('div', 'plant-row');
        line.style.setProperty('--n', row.length);
        line.append(CP.h('span', 'row-tag', 'Fila ' + (fi + 1)));
        const rowPlants = [];
        row.forEach((_, ii) => {
          const p = makePlant('Planta ' + (ii + 1), theme, fi + ii);
          line.appendChild(p); rowPlants.push(p);
        });
        grid.appendChild(line); plants.push(rowPlants);
      });
      robot = CP.h('span', 'robot robot-row', '🤖');
      if (plants[0] && plants[0][0]) plants[0][0].appendChild(robot);
      el.append(hud, grid);
    } else {
      objChip = CP.h('span', 'chip', c.objectiu ? 'Objectiu: ' + c.objectiu : 'Objectiu: totes');
      hud.append(objChip);
      const list = CP.h('div', 'plant-list'), track = CP.h('div', 'robot-track');
      list.style.setProperty('--n', c.n); track.style.setProperty('--n', c.n);
      for (let k = 0; k < c.n; k++) {
        const p = makePlant('Planta ' + (k + 1), theme, k);
        list.appendChild(p); plants.push(p);
      }
      robot = CP.h('div', 'robot robot-' + theme, '🤖');
      track.appendChild(robot);
      el.append(hud, list, track);
    }
    ctx = { mode, theme, c, vi, vn, objChip, plants, robot };
  }

  function renderLine(st, f) {
    ctx.vi.textContent = 'i = ' + (st.i == null ? '—' : st.i);
    ctx.vn.textContent = 'len(plantes) = ' + ctx.c.n;
    ctx.objChip.textContent = ctx.c.objectiu ? 'Objectiu: ' + ctx.c.objectiu : 'Objectiu: totes';
    ctx.plants.forEach((p, k) => {
      const wet = st.watered[k] > 0, missed = st.missed.includes(k);
      p.className = 'plant' + (wet ? ' watered' : '') + (st.active === k ? ' active' : '')
        + (missed ? ' error' : '') + (st.target && st.target.includes(k) ? ' target' : '');
      p.firstChild.textContent = iconFor(ctx.theme, k, wet);
    });
    const col = st.i == null ? 1 : Math.min(Math.max(st.i + 1, 1), ctx.c.n);
    ctx.robot.style.gridColumn = col;
    ctx.robot.className = 'robot robot-' + ctx.theme + (f.error ? ' error' : '');
    ctx.robot.textContent = f.error && st.i != null && (st.i >= ctx.c.n || st.i < 0) ? '🤖⚠' : '🤖';
  }

  function renderRows(st, f) {
    ctx.vi.textContent = 'f = ' + (st.f == null ? '—' : st.f);
    ctx.vn.textContent = 'i = ' + (st.i == null ? '—' : st.i);
    ctx.objChip.textContent = 'Objectiu: ' + st.rows.length + ' fileres';
    const act = st.active || { f: 0, i: 0 };
    const dest = ctx.plants[act.f] && ctx.plants[act.f][act.i];
    if (dest && ctx.robot.parentNode !== dest) dest.appendChild(ctx.robot);
    ctx.robot.className = 'robot robot-row' + (st.active ? ' here' : '') + (f.error ? ' error' : '');
    ctx.robot.textContent = f.error && (act.f >= st.rows.length || act.i >= (st.rows[act.f] || []).length) ? '🤖⚠' : '🤖';
    ctx.plants.forEach((row, fi) => row.forEach((p, ii) => {
      const wet = st.watered[fi][ii] > 0;
      const bad = st.missed.some(m => m.f === fi && m.i === ii);
      p.className = 'plant' + (wet ? ' watered' : '')
        + (st.active && st.active.f === fi && st.active.i === ii ? ' active' : '')
        + (bad ? ' error' : '');
      p.firstChild.textContent = iconFor(ctx.theme, fi * 3 + ii, wet);
    }));
  }

  function render(f) {
    if (f.state.kind === 'rows') renderRows(f.state, f);
    else renderLine(f.state, f);
  }

  CP.simulators.greenhouse = {
    simulate, mount, render, idle: (c, active) => idleState(c, active)
  };
  if (typeof module !== 'undefined') module.exports = CP.simulators.greenhouse;
})(typeof window !== 'undefined' ? window : globalThis);
