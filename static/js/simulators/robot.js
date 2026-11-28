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

  function simulate(seq, c, m) {
    const s = initial(c), W = m.grid.w, H = m.grid.h;
    const snap = () => JSON.parse(JSON.stringify(s));
    const frames = [{ line: null, msg: 'El robot és a (' + s.x + ', ' + s.y + ').', state: snap() }];
    let ok = false, err = null;
    const fail = (e, line, msg, extra) => { err = e; frames.push({ line, msg, state: snap(), error: true, ...extra }); };

    for (let i = 0; i < seq.length && !err && !ok; i++) {
      const ins = seq[i], line = i + 1;
      if (MOVES[ins]) {
        const nx = s.x + MOVES[ins][0], ny = s.y + MOVES[ins][1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) fail('out_of_bounds', line, ins + '(): (' + nx + ', ' + ny + ') és fora de la graella.');
        else if (nx === c.obstacle.x && ny === c.obstacle.y) fail('collision', line, ins + '(): hi ha un obstacle a (' + nx + ', ' + ny + ').', { bump: { x: nx, y: ny } });
        else { s.x = nx; s.y = ny; frames.push({ line, msg: ins + '(): el robot va a (' + s.x + ', ' + s.y + ').', state: snap() }); }
      } else if (ins === 'recollir') {
        if (s.boxAt && s.boxAt.x === s.x && s.boxAt.y === s.y) { s.carry = true; s.boxAt = null; frames.push({ line, msg: 'recollir(): el robot porta la caixa.', state: snap() }); }
        else fail('invalid_pickup', line, 'recollir(): aquí no hi ha cap caixa.');
      } else if (ins === 'construir') {
        if (s.carry && s.x === c.base.x && s.y === c.base.y) { s.built = true; ok = true; frames.push({ line, msg: 'Base construïda!', state: snap() }); }
        else fail('invalid_build', line, 'construir(): cal ser a la base amb càrrega.');
      }
    }
    if (!ok && !err) fail('goal_not_reached', null, 'El programa ha acabat i la base no s’ha construït.');
    return { frames, ok, errorType: err, hint: err ? HINTS[err] : '' };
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
    el.append(hud, grid); ctx = { c, cells, pos, carry };
  }

  function render(f) {
    const st = f.state, c = ctx.c;
    ctx.pos.textContent = 'Posició (' + st.x + ', ' + st.y + ')';
    ctx.carry.textContent = 'Càrrega: ' + (st.carry ? 'sí' : 'no');
    ctx.cells.forEach(({ x, y, cell }) => {
      const isRobot = st.x === x && st.y === y, isBase = c.base.x === x && c.base.y === y;
      const isObs = c.obstacle.x === x && c.obstacle.y === y, hasBox = st.boxAt && st.boxAt.x === x && st.boxAt.y === y;
      cell.className = 'cell' + (isBase ? ' base' : '') + (isObs ? ' obstacle' : '') + (isRobot ? ' robot-here' : '') +
        (isBase && st.built ? ' built' : '') + (f.bump && f.bump.x === x && f.bump.y === y ? ' bump' : '') +
        (isRobot && f.error && !f.bump ? ' bump' : '');
      cell.textContent = '';
      cell.append(CP.h('small', null, x + ',' + y),
        CP.h('span', 'cell-icons', (isBase ? (st.built ? '✅' : '🏗️') : '') + (isObs ? '🪨' : '') + (hasBox ? '📦' : '') + (isRobot ? '🤖' + (st.carry ? '📦' : '') : '')));
    });
  }

  CP.simulators.robot = { simulate, mount, render, idle: c => ({ line: null, msg: 'El robot espera instruccions.', state: initial(c) }) };
  if (typeof module !== 'undefined') module.exports = CP.simulators.robot;
})(typeof window !== 'undefined' ? window : globalThis);
