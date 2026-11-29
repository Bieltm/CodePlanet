/* Repte 1 · Seqüències. Simulador determinista (sense eval). */
(function (g) {
  const CP = g.CP = g.CP || {}; CP.simulators = CP.simulators || {};
  const MOVES = { dreta: [1, 0], esquerra: [-1, 0], amunt: [0, -1], avall: [0, 1] };
  const HINTS = {
    collision: 'El robot ha xocat amb un obstacle. Revisa per quines caselles passa el camí.',
    out_of_bounds: 'El robot ha sortit de la graella. Compta les caselles disponibles en aquesta direcció.',
    invalid_pickup: 'Només es pot recollir quan el robot és sobre la caixa.',
    invalid_build: 'Per construir cal ser a la base i portar la caixa.',
    goal_not_reached: 'El programa ha acabat i la base no s’ha construït. Falta alguna instrucció o el camí no hi arriba.'
  };
  let ctx = null;

  const initial = c => ({ x: c.robot.x, y: c.robot.y, carry: false, boxAt: { ...c.box }, built: false });

  function apply(s, ins, c, m) {   // mou l’estat s; compartit per la simulació i la previsualització
    if (MOVES[ins]) {
      const nx = s.x + MOVES[ins][0], ny = s.y + MOVES[ins][1];
      if (nx < 0 || ny < 0 || nx >= m.grid.w || ny >= m.grid.h) return { err: 'out_of_bounds', msg: ins + '(): (' + nx + ', ' + ny + ') és fora de la graella.' };
      if (c.obstacle && nx === c.obstacle.x && ny === c.obstacle.y) return { err: 'collision', msg: ins + '(): hi ha un obstacle a (' + nx + ', ' + ny + ').', bump: { x: nx, y: ny } };
      s.x = nx; s.y = ny; return { msg: ins + '(): el robot va a (' + s.x + ', ' + s.y + ').' };
    }
    if (ins === 'recollir') {
      if (s.boxAt && s.boxAt.x === s.x && s.boxAt.y === s.y) { s.carry = true; s.boxAt = null; return { msg: 'recollir(): el robot porta la caixa.' }; }
      return { err: 'invalid_pickup', msg: 'recollir(): aquí no hi ha cap caixa.' };
    }
    if (s.carry && s.x === c.base.x && s.y === c.base.y) { s.built = true; return { msg: 'Base construïda!', done: true }; }
    return { err: 'invalid_build', msg: 'construir(): cal ser a la base amb càrrega.' };
  }

  function simulate(seq, c, m) {
    const s = initial(c), snap = () => JSON.parse(JSON.stringify(s));
    const frames = [{ line: null, msg: 'El robot és a (' + s.x + ', ' + s.y + ').', state: snap() }];
    let ok = false, err = null;
    for (let i = 0; i < seq.length && !err && !ok; i++) {
      const r = apply(s, seq[i], c, m), line = i + 1;
      if (r.err) { err = r.err; frames.push({ line, msg: r.msg, state: snap(), error: true, ...(r.bump ? { bump: r.bump } : {}) }); }
      else { frames.push({ line, msg: r.msg, state: snap() }); ok = !!r.done; }
    }
    if (!ok && !err) { err = 'goal_not_reached'; frames.push({ line: null, msg: 'El programa ha acabat i la base no s’ha construït.', state: snap(), error: true }); }
    return { frames, ok, errorType: err, hint: err ? HINTS[err] : '' };
  }

  /* Previsualització tipus debugger: funció pura sobre una còpia; no toca l’estat real ni registra res. */
  function preview(seq, k, c, m) {
    const s = initial(c), clone = () => JSON.parse(JSON.stringify(s)), yn = v => (v ? 'sí' : 'no');
    for (let i = 0; i < k; i++) {
      const r = apply(s, seq[i], c, m);
      if (r.err || r.done) return { unreachable: true, before: clone(), msg: r.err
        ? 'La línia ' + (i + 1) + ' falla abans (' + r.msg + ') i aquesta línia no s’arribaria a executar.'
        : 'La base ja és construïda a la línia ' + (i + 1) + ': aquesta línia no s’executaria.' };
    }
    const ins = seq[k], d = MOVES[ins], before = clone();
    const target = { x: s.x + (d ? d[0] : 0), y: s.y + (d ? d[1] : 0) };
    const r = apply(s, ins, c, m), after = clone(), e = r.err ? '— (bloquejat)' : null;
    return { line: k + 1, next: k + 1 < seq.length ? k + 2 : null, dir: d ? ins : null, before, after, target, err: r.err || null, msg: r.msg,
      vars: [['x', before.x, e || after.x], ['y', before.y, e || after.y], ['càrrega', yn(before.carry), yn(after.carry)]] };
  }

  function mount(el, c, m) {
    el.innerHTML = ''; el.className = 'scene scene-robot';
    const hud = CP.h('div', 'hud'), pos = CP.h('span', 'chip'), carry = CP.h('span', 'chip');
    hud.append(pos, carry);
    const grid = CP.h('div', 'robot-grid'); grid.style.setProperty('--w', m.grid.w);
    const cells = [];
    for (let y = 0; y < m.grid.h; y++) for (let x = 0; x < m.grid.w; x++) {
      const cell = CP.h('div', 'cell'); grid.appendChild(cell); cells.push({ x, y, cell });
    }
    const pvVars = CP.h('div', 'pv-vars'); pvVars.hidden = true;
    el.append(hud, grid, pvVars); ctx = { c, cells, pos, carry, pvVars };
  }

  function render(f) {
    const st = f.state, c = ctx.c; ctx.pvVars.hidden = true;
    ctx.pos.textContent = 'Posició (' + st.x + ', ' + st.y + ')';
    ctx.carry.textContent = 'Càrrega: ' + (st.carry ? 'sí' : 'no');
    ctx.cells.forEach(({ x, y, cell }) => {
      const isRobot = st.x === x && st.y === y, isBase = c.base.x === x && c.base.y === y;
      const isObs = !!(c.obstacle && c.obstacle.x === x && c.obstacle.y === y), hasBox = st.boxAt && st.boxAt.x === x && st.boxAt.y === y;
      cell.className = 'cell' + (isBase ? ' base' : '') + (isObs ? ' obstacle' : '') + (isRobot ? ' robot-here' : '') +
        (isBase && st.built ? ' built' : '') + (f.bump && f.bump.x === x && f.bump.y === y ? ' bump' : '') +
        (isRobot && f.error && !f.bump ? ' bump' : '');
      cell.textContent = '';
      cell.append(CP.h('small', null, x + ',' + y),
        CP.h('span', 'cell-icons', (isBase ? (st.built ? '✅' : '🏗️') : '') + (isObs ? '🪨' : '') + (hasBox ? '📦' : '') + (isRobot ? '🤖' + (st.carry ? '📦' : '') : '')));
    });
  }

  const ARROW = { dreta: '→', esquerra: '←', amunt: '↑', avall: '↓' };
  function renderPreview(p) {
    render({ state: p.before });
    if (p.unreachable) return;
    const at = (x, y) => ctx.cells.find(q => q.x === x && q.y === y), from = at(p.before.x, p.before.y), to = at(p.target.x, p.target.y), bad = !!p.err;
    if (p.dir) from.cell.appendChild(CP.h('span', 'pv-arrow ' + p.dir, ARROW[p.dir]));
    if (to) { to.cell.classList.add(bad ? 'ghost-bad' : 'ghost'); to.cell.appendChild(CP.h('span', 'pv-ghost', bad ? '🤖⚠' : '🤖' + (p.after.carry ? '📦' : '') + (p.after.built ? '✅' : ''))); }
    else from.cell.classList.add('bump');
    const t = CP.h('table', 'pv-table'), row = (cells, th) => { const tr = CP.h('tr'); cells.forEach(v => tr.appendChild(CP.h(th ? 'th' : 'td', null, v))); t.appendChild(tr); };
    row(['variable', 'ara', 'previst'], true); p.vars.forEach(v => row(v));
    ctx.pvVars.textContent = ''; ctx.pvVars.append(t); ctx.pvVars.hidden = false;
  }

  CP.simulators.robot = { simulate, preview, renderPreview, mount, render, idle: c => ({ line: null, msg: 'El robot espera instruccions.', state: initial(c) }) };
  if (typeof module !== 'undefined') module.exports = CP.simulators.robot;
})(typeof window !== 'undefined' ? window : globalThis);
