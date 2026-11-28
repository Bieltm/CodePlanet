/* Repte 2 · Variables, arrays i bucles. Simulador determinista (sense eval). */
(function (g) {
  const CP = g.CP = g.CP || {}; CP.simulators = CP.simulators || {};
  const COND = { lt: ['i < len(plantes)', (i, n) => i < n], le: ['i <= len(plantes)', (i, n) => i <= n], ltm1: ['i < len(plantes)-1', (i, n) => i < n - 1] };
  const STEP = { p1: 1, p0: 0, p2: 2 };
  let ctx = null;

  const idleState = n => ({ i: null, n, watered: Array(n).fill(0), active: null, missed: [] });

  function simulate(sel, c) {
    const n = c.n, st = idleState(n), [txt, cond] = COND[sel.cond], step = STEP[sel.update];
    let i = sel.init === 'i1' ? 1 : 0, err = null, guard = 0, hint = '';
    const frames = [];
    const push = (line, msg, extra) => frames.push({ line, msg, state: { ...st, i, watered: st.watered.slice(), missed: st.missed.slice() }, ...extra });
    push(null, n + ' plantes (índexs 0 a ' + (n - 1) + ').');
    push(1, 'i = ' + i);
    for (;;) {
      const r = cond(i, n);
      push(2, txt + ' amb i = ' + i + ' i longitud ' + n + ': ' + (r ? 'Vertader' : 'Fals') + '.');
      if (!r) break;
      if (++guard > n + 1) { err = 'infinite_loop'; break; }
      if (i < 0 || i >= n) {
        err = 'out_of_range'; hint = 'S’ha intentat regar una planta que no existeix. Pensa quin és l’últim índex vàlid amb ' + n + ' plantes.';
        st.active = null; push(3, 'regar(plantes[' + i + ']): no existeix aquesta posició (longitud ' + n + ').', { error: true }); break;
      }
      st.watered[i]++; st.active = i;
      push(3, 'El robot rega la planta ' + i + '.');
      const prev = i; i += step;
      push(4, 'i passa de ' + prev + ' a ' + i + '.');
      if (i === prev) { err = 'infinite_loop'; break; }
    }
    if (err === 'infinite_loop') {
      hint = 'La variable i no canvia i el bucle no acaba. Què hauria de passar a i a cada volta?';
      st.active = null; push(4, 'El bucle no avança: i es queda igual.', { error: true });
    } else if (!err) {
      st.active = null;
      const missed = st.watered.map((w, k) => (w === 0 ? k : -1)).filter(k => k >= 0);
      if (missed.length) {
        err = 'skipped_plants'; st.missed = missed;
        hint = 'Hi ha plantes sense regar (índexs ' + missed.join(', ') + '). Comprova per on comença i com avança i.';
        push(null, 'El bucle acaba, però hi ha plantes sense regar.', { error: true });
      } else push(null, 'Totes les plantes regades exactament una vegada.');
    }
    return { frames, ok: !err, errorType: err, hint };
  }

  function mount(el, c) {
    el.innerHTML = ''; el.className = 'scene scene-greenhouse';
    const hud = CP.h('div', 'hud'), vi = CP.h('span', 'chip'), vn = CP.h('span', 'chip');
    hud.append(vi, vn);
    const list = CP.h('div', 'plant-list'), track = CP.h('div', 'robot-track'), robot = CP.h('div', 'robot', '🤖');
    [list, track].forEach(e => e.style.setProperty('--n', c.n));
    const plants = [];
    for (let k = 0; k < c.n; k++) {
      const p = CP.h('div', 'plant'); p.dataset.index = k;
      p.append(CP.h('span', 'plant-icon'), CP.h('small', null, 'Planta ' + (k + 1)));
      list.appendChild(p); plants.push(p);
    }
    track.appendChild(robot);
    el.append(hud, list, track); ctx = { c, vi, vn, plants, robot };
  }

  function render(f) {
    const st = f.state, n = ctx.c.n;
    ctx.vi.textContent = 'i = ' + (st.i == null ? '—' : st.i);
    ctx.vn.textContent = 'len(plantes) = ' + n;
    ctx.plants.forEach((p, k) => {
      p.className = 'plant' + (st.watered[k] ? ' watered' : '') + (st.active === k ? ' active' : '') + (st.missed.includes(k) ? ' error' : '');
      p.firstChild.textContent = st.watered[k] ? '🌿' : '🌱';
    });
    const col = st.i == null ? 1 : Math.min(Math.max(st.i + 1, 1), n);
    ctx.robot.style.gridColumn = col;
    ctx.robot.className = 'robot' + (f.error ? ' error' : '');
    ctx.robot.textContent = f.error && st.i != null && (st.i >= n || st.i < 0) ? '🤖⚠' : '🤖';
  }

  CP.simulators.greenhouse = { simulate, mount, render, idle: c => ({ line: null, msg: 'El robot espera instruccions.', state: idleState(c.n) }) };
  if (typeof module !== 'undefined') module.exports = CP.simulators.greenhouse;
})(typeof window !== 'undefined' ? window : globalThis);
