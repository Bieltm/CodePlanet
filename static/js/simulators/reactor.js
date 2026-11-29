/* Nivell 2 del repte 1 · Funcions amb paràmetres sense efectes amagats. Simulador determinista. */
(function (g) {
  const CP = g.CP = g.CP || {}; CP.simulators = CP.simulators || {};
  const BUILDINGS = ['base', 'hivernacle', 'magatzem'];
  const HINTS = {
    invalid_parameter: 'Tria una quantitat de la llista (10, 20, 30, 40 o 50).',
    invalid_building: 'connectar() només accepta base, hivernacle o magatzem.',
    missing_connection: 'Falta connectar algun edifici abans d’activar el reactor.',
    insufficient_energy: 'No hi ha prou bateria. Genera més energia abans d’activar-lo.',
    missing_activation: 'El programa acaba sense cridar activar_reactor().'
  };
  let ctx = null;

  const initial = () => ({ battery: 0, connected: [], active: false, powered: [] });
  const clone = s => JSON.parse(JSON.stringify(s));
  const txt = a => a.length ? a.join(', ') : '—';
  const vars = s => [['bateria', s.battery + '%'], ['connectats', txt(s.connected)], ['encesos', txt(s.powered)]];
  const goal = c => `Objectiu: almenys ${c.need}% per a ${c.buildings.join(', ')}.`;

  // Una sola font de veritat per a la simulació i la previsualització línia a línia.
  function apply(s, p, c) {
    const q = Number(p.param) || 0;
    if (p.fn === 'generar_energia') {
      if (q <= 0 || q > 100) return { err: 'invalid_parameter', msg: `generar_energia(${q}): quantitat invàlida.` };
      s.battery = Math.min(100, s.battery + q);
      return { msg: `generar_energia(${q}): bateria ${s.battery}%.` };
    }
    if (p.fn === 'connectar') {
      if (!BUILDINGS.includes(p.param)) return { err: 'invalid_building', msg: `connectar(${p.param}): edifici desconegut.` };
      if (!s.connected.includes(p.param)) s.connected.push(p.param);
      return { msg: `connectar("${p.param}"): ${txt(s.connected)}.` };
    }
    if (p.fn === 'activar_reactor') {
      const missing = c.buildings.filter(b => !s.connected.includes(b));
      if (missing.length) return { err: 'missing_connection', msg: `activar_reactor(): falten ${missing.join(', ')}.` };
      if (s.battery < c.need) return { err: 'insufficient_energy', msg: `activar_reactor(): ${s.battery}% i cal almenys ${c.need}%. Genera més energia.` };
      s.active = true; s.powered = c.buildings.slice();
      return { done: true, msg: `activar_reactor(): ${s.battery}% subministrat a ${txt(s.powered)}.` };
    }
    return { err: 'invalid_parameter', msg: `Funció desconeguda: ${p.fn}.` };
  }

  function simulate(program, c) {
    const s = initial(), frames = [];
    let err = null;
    const push = (line, msg, extra) => {
      const state = { battery: s.battery, connected: s.connected.slice(), active: s.active, powered: s.powered.slice() };
      frames.push({ line, msg, state, vars: vars(state), ...(extra || {}) });
    };
    push(null, goal(c) + ' Un sol programa per als 3 casos.');
    for (let i = 0; i < program.length && !err && !s.active; i++) {
      const r = apply(s, program[i], c);
      push(i + 1, r.msg, r.err || r.done ? { error: !!r.err, done: !!r.done } : null);
      if (r.err) { err = r.err; break; }
    }
    if (!err && !s.active) {
      err = 'missing_activation'; push(null, 'El programa acaba sense activar el reactor.', { error: true });
    }
    return { frames, ok: !err, errorType: err, hint: err ? HINTS[err] : '' };
  }

  function preview(program, k, c) {
    const s = initial();
    for (let i = 0; i < k; i++) {
      const r = apply(s, program[i], c);
      if (r.err || r.done) return { unreachable: true, before: clone(s),
        msg: r.err ? `La línia ${i + 1} falla abans (${r.msg}) i aquesta no s’arribaria a executar.`
          : `La línia ${i + 1} ja acaba l’execució; aquesta no s’arribaria a executar.` };
    }
    const before = clone(s), r = apply(s, program[k], c), after = clone(s);
    return {
      line: k + 1, next: k + 1 < program.length ? k + 2 : null, before, after, err: r.err || null, msg: r.msg,
      hint: r.err ? HINTS[r.err] : '',
      vars: [
        ['bateria', before.battery + '%', after.battery + '%'],
        ['connectats', txt(before.connected), txt(after.connected)],
        ['encesos', txt(before.powered), txt(after.powered)]
      ]
    };
  }

  function mount(el, c) {
    el.innerHTML = ''; el.className = 'scene scene-reactor';
    const hud = CP.h('div', 'hud'), bat = CP.h('span', 'chip'), obj = CP.h('span', 'chip', goal(c));
    hud.append(bat, obj);
    const bar = CP.h('div', 'battery'), fill = CP.h('div', 'battery-fill'); bar.append(fill);
    const core = CP.h('div', 'reactor-core', '⚛');
    const buildings = CP.h('div', 'reactor-buildings'), nodes = {};
    BUILDINGS.forEach(b => { const n = CP.h('div', 'reactor-building', b); nodes[b] = n; buildings.append(n); });
    const pvVars = CP.h('div', 'pv-vars'); pvVars.hidden = true;
    el.append(hud, bar, core, buildings, pvVars);
    ctx = { bat, fill, nodes, pvVars };
  }

  function render(f) {
    const st = f.state;
    ctx.pvVars.hidden = true;
    ctx.bat.textContent = `Bateria ${st.battery}%`;
    ctx.fill.style.width = st.battery + '%';
    Object.entries(ctx.nodes).forEach(([b, n]) => {
      n.classList.toggle('connected', st.connected.includes(b));
      n.classList.toggle('powered', st.powered.includes(b));
    });
  }

  function renderPreview(p) {
    render({ state: p.before });
    if (p.unreachable) { ctx.pvVars.textContent = p.msg; ctx.pvVars.hidden = false; return; }
    const t = CP.h('table', 'pv-table'), row = (cells, th) => {
      const tr = CP.h('tr'); cells.forEach(v => tr.appendChild(CP.h(th ? 'th' : 'td', null, v))); t.appendChild(tr);
    };
    row(['variable', 'ara', 'previst'], true); p.vars.forEach(v => row(v));
    ctx.pvVars.textContent = ''; ctx.pvVars.append(t); ctx.pvVars.hidden = false;
  }

  CP.simulators.reactor = {
    simulate, preview, renderPreview, mount, render,
    idle: () => ({ line: null, msg: 'El reactor espera: genera energia, connecta edificis i activa-ho.', state: initial() })
  };
  if (typeof module !== 'undefined') module.exports = CP.simulators.reactor;
})(typeof window !== 'undefined' ? window : globalThis);
