/* Nivell 1 del repte 1 · Funcions amb paràmetres. Simulador determinista (sense eval). */
(function (g) {
  const CP = g.CP = g.CP || {}; CP.simulators = CP.simulators || {};
  const BUILDINGS = ['base', 'hivernacle', 'magatzem'];
  const HINTS = {
    invalid_parameter: 'Aquest paràmetre no és vàlid. Tria una quantitat o un edifici de la llista.',
    invalid_building: 'connectar() només accepta edificis de la colònia: base, hivernacle o magatzem.',
    missing_connection: 'El reactor s’ha activat abans de connectar tots els edificis que demana el cas.',
    insufficient_energy: 'La bateria no té prou càrrega. Genera més energia abans d’activar el reactor.',
    overheat: 'El reactor s’ha escalfat massa. Afegeix refredar(quantitat) abans d’activar-lo.',
    missing_activation: 'El programa acaba sense cridar activar_reactor().'
  };
  let ctx = null;

  const initial = () => ({ battery: 0, temp: 20, connected: [], active: false, powered: [] });
  const clone = s => JSON.parse(JSON.stringify(s));

  // Una sola font de veritat per a la simulació i la previsualització línia a línia.
  function apply(s, p, c, m) {
    const q = Number(p.param) || 0;
    if (p.fn === 'generar_energia') {
      if (q <= 0 || q > 100) return { err: 'invalid_parameter', msg: `generar_energia(${q}): quantitat invàlida.` };
      s.battery = Math.min(100, s.battery + q);
      s.temp = +(s.temp + q * (m.heatPerUnit || 0.8)).toFixed(1);
      return { msg: `generar_energia(${q}): bateria ${s.battery}%, temperatura ${s.temp}°.` };
    }
    if (p.fn === 'refredar') {
      if (q <= 0 || q > 50) return { err: 'invalid_parameter', msg: `refredar(${q}): quantitat invàlida.` };
      s.temp = Math.max(20, +(s.temp - q).toFixed(1));
      return { msg: `refredar(${q}): temperatura ${s.temp}°.` };
    }
    if (p.fn === 'connectar') {
      if (!BUILDINGS.includes(p.param)) return { err: 'invalid_building', msg: `connectar(${p.param}): edifici desconegut.` };
      if (!s.connected.includes(p.param)) s.connected.push(p.param);
      return { msg: `connectar("${p.param}"): ${s.connected.join(', ') || 'cap'}.` };
    }
    if (p.fn === 'activar_reactor') {
      const missing = c.buildings.filter(b => !s.connected.includes(b));
      if (missing.length) return { err: 'missing_connection', msg: `activar_reactor(): falten ${missing.join(', ')}.` };
      if (s.battery < c.need) return { err: 'insufficient_energy', msg: `activar_reactor(): ${s.battery}% i cal ${c.need}%.` };
      if (s.temp > m.limitTemp) return { err: 'overheat', msg: `activar_reactor(): ${s.temp}° és massa calor.` };
      s.active = true; s.powered = c.buildings.slice();
      return { done: true, msg: 'activar_reactor(): energia subministrada als edificis.' };
    }
    return { err: 'invalid_parameter', msg: `Funció desconeguda: ${p.fn}.` };
  }

  function simulate(program, c, m) {
    const s = initial(), frames = [];
    let err = null;
    const push = (line, msg, extra) => {
      const state = { battery: s.battery, temp: s.temp, connected: s.connected.slice(), active: s.active, powered: s.powered.slice() };
      frames.push({ line, msg, state,
        vars: [['bateria', state.battery + '%'], ['temperatura', state.temp + '°'],
               ['connectats', state.connected.join(', ') || '—'], ['encesos', state.powered.join(', ') || '—']],
        ...(extra || {}) });
    };

    push(null, `Objectiu: ${c.need}% per a ${c.buildings.join(', ')}. Temperatura màxima ${m.limitTemp}°.`);
    for (let i = 0; i < program.length && !err && !s.active; i++) {
      const r = apply(s, program[i], c, m);
      push(i + 1, r.msg, r.err || r.done ? { error: !!r.err, done: !!r.done } : null);
      if (r.err) { err = r.err; break; }
      if (program[i].fn === 'generar_energia' && s.temp > m.limitTemp) {
        err = 'overheat';
        push(null, `Temperatura ${s.temp}° per sobre del límit (${m.limitTemp}°).`, { error: true });
        break;
      }
    }
    if (!err && !s.active) {
      err = 'missing_activation'; push(null, 'El programa acaba sense activar el reactor.', { error: true });
    }
    return { frames, ok: !err, errorType: err, hint: err ? HINTS[err] : '' };
  }

  function preview(program, k, c, m) {
    const s = initial();
    for (let i = 0; i < k; i++) {
      const r = apply(s, program[i], c, m);
      const hot = program[i].fn === 'generar_energia' && s.temp > m.limitTemp;
      if (r.err || hot || r.done) return { unreachable: true, before: clone(s),
        msg: r.err ? `La línia ${i + 1} falla abans (${r.msg}) i aquesta no s’arribaria a executar.`
          : `La línia ${i + 1} ja acaba l’execució; aquesta no s’arribaria a executar.` };
    }
    const before = clone(s), r = apply(s, program[k], c, m), after = clone(s);
    const err = r.err || (program[k].fn === 'generar_energia' && s.temp > m.limitTemp ? 'overheat' : null);
    const txt = a => a.length ? a.join(', ') : '—';
    return {
      line: k + 1, next: k + 1 < program.length ? k + 2 : null, before, after, err, msg: r.msg,
      hint: err ? HINTS[err] : '',
      vars: [
        ['bateria', before.battery + '%', after.battery + '%'],
        ['temperatura', before.temp + '°', after.temp + '°'],
        ['connectats', txt(before.connected), txt(after.connected)],
        ['encesos', txt(before.powered), txt(after.powered)]
      ]
    };
  }

  function mount(el, c, m) {
    el.innerHTML = ''; el.className = 'scene scene-reactor';
    const hud = CP.h('div', 'hud'), bat = CP.h('span', 'chip'), temp = CP.h('span', 'chip');
    hud.append(bat, temp);
    const bar = CP.h('div', 'battery'), fill = CP.h('div', 'battery-fill'); bar.append(fill);
    const core = CP.h('div', 'reactor-core', '⚛');
    const buildings = CP.h('div', 'reactor-buildings'), nodes = {};
    BUILDINGS.forEach(b => { const n = CP.h('div', 'reactor-building', b); nodes[b] = n; buildings.append(n); });
    const pvVars = CP.h('div', 'pv-vars'); pvVars.hidden = true;
    el.append(hud, bar, core, buildings, pvVars);
    ctx = { bat, temp, fill, nodes, pvVars, limit: m.limitTemp };
  }

  function render(f) {
    const st = f.state;
    ctx.pvVars.hidden = true;
    ctx.bat.textContent = `Bateria ${st.battery}%`;
    ctx.temp.textContent = `Temperatura ${st.temp}°`;
    ctx.temp.classList.toggle('over', st.temp > ctx.limit);
    ctx.fill.style.width = st.battery + '%';
    Object.entries(ctx.nodes).forEach(([b, n]) => {
      n.classList.toggle('connected', st.connected.includes(b));
      n.classList.toggle('powered', st.powered.includes(b));
    });
  }

  function renderPreview(p) {
    render({ state: p.before });
    if (p.unreachable) {
      ctx.pvVars.textContent = p.msg; ctx.pvVars.hidden = false; return;
    }
    ctx.temp.classList.toggle('over', p.after.temp > ctx.limit);
    const t = CP.h('table', 'pv-table'), row = (cells, th) => {
      const tr = CP.h('tr'); cells.forEach(v => tr.appendChild(CP.h(th ? 'th' : 'td', null, v))); t.appendChild(tr);
    };
    row(['variable', 'ara', 'previst'], true); p.vars.forEach(v => row(v));
    ctx.pvVars.textContent = ''; ctx.pvVars.append(t); ctx.pvVars.hidden = false;
  }

  CP.simulators.reactor = {
    simulate, preview, renderPreview, mount, render,
    idle: () => ({ line: null, msg: 'El reactor espera instruccions.', state: initial() })
  };
  if (typeof module !== 'undefined') module.exports = CP.simulators.reactor;
})(typeof window !== 'undefined' ? window : globalThis);
