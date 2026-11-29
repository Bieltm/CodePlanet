/* Repte 4 · Funcions amb paràmetres. Simulador determinista (sense eval). */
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

  function simulate(program, c, m) {
    const s = initial(), frames = [];
    let err = null;
    const snap = () => ({ battery: s.battery, temp: s.temp, connected: s.connected.slice(),
      active: s.active, powered: s.powered.slice() });
    const push = (line, msg, extra) => frames.push({ line, msg, state: snap(), ...(extra || {}) });

    push(null, `Objectiu: ${c.need}% per a ${c.buildings.join(', ')}. Temperatura màxima ${m.limitTemp}°.`);
    for (let i = 0; i < program.length && !err && !s.active; i++) {
      const p = program[i], q = Number(p.param) || 0;
      if (p.fn === 'generar_energia') {
        if (q <= 0 || q > 100) {
          err = 'invalid_parameter'; push(i + 1, `generar_energia(${q}): quantitat invàlida.`, { error: true }); break;
        }
        s.battery = Math.min(100, s.battery + q);
        s.temp = +(s.temp + q * 0.8).toFixed(1);
        push(i + 1, `generar_energia(${q}): bateria ${s.battery}%, temperatura ${s.temp}°.`);
        if (s.temp > m.limitTemp) {
          err = 'overheat'; push(null, `Temperatura ${s.temp}° per sobre del límit (${m.limitTemp}°).`, { error: true });
        }
      } else if (p.fn === 'refredar') {
        if (q <= 0 || q > 50) {
          err = 'invalid_parameter'; push(i + 1, `refredar(${q}): quantitat invàlida.`, { error: true }); break;
        }
        s.temp = Math.max(20, +(s.temp - q).toFixed(1));
        push(i + 1, `refredar(${q}): temperatura ${s.temp}°.`);
      } else if (p.fn === 'connectar') {
        const b = p.param;
        if (!BUILDINGS.includes(b)) {
          err = 'invalid_building'; push(i + 1, `connectar(${b}): edifici desconegut.`, { error: true }); break;
        }
        if (!s.connected.includes(b)) s.connected.push(b);
        push(i + 1, `connectar("${b}"): ${s.connected.join(', ')}.`);
      } else if (p.fn === 'activar_reactor') {
        const missing = c.buildings.filter(b => !s.connected.includes(b));
        if (missing.length) {
          err = 'missing_connection'; push(i + 1, `activar_reactor(): falten ${missing.join(', ')}.`, { error: true }); break;
        }
        if (s.battery < c.need) {
          err = 'insufficient_energy'; push(i + 1, `activar_reactor(): ${s.battery}% i cal ${c.need}%.`, { error: true }); break;
        }
        if (s.temp > m.limitTemp) {
          err = 'overheat'; push(i + 1, `activar_reactor(): ${s.temp}° és massa calor.`, { error: true }); break;
        }
        s.active = true; s.powered = c.buildings.slice();
        push(i + 1, 'activar_reactor(): energia subministrada als edificis.', { done: true });
      }
    }
    if (!err && !s.active) {
      err = 'missing_activation'; push(null, 'El programa acaba sense activar el reactor.', { error: true });
    }
    return { frames, ok: !err, errorType: err, hint: err ? HINTS[err] : '' };
  }

  function mount(el, c, m) {
    el.innerHTML = ''; el.className = 'scene scene-reactor';
    const hud = CP.h('div', 'hud'), bat = CP.h('span', 'chip'), temp = CP.h('span', 'chip');
    hud.append(bat, temp);
    const bar = CP.h('div', 'battery'), fill = CP.h('div', 'battery-fill'); bar.append(fill);
    const core = CP.h('div', 'reactor-core', '⚛');
    const buildings = CP.h('div', 'reactor-buildings'), nodes = {};
    BUILDINGS.forEach(b => { const n = CP.h('div', 'reactor-building', b); nodes[b] = n; buildings.append(n); });
    el.append(hud, bar, core, buildings);
    ctx = { bat, temp, fill, nodes };
  }

  function render(f) {
    const st = f.state;
    ctx.bat.textContent = `Bateria ${st.battery}%`;
    ctx.temp.textContent = `Temperatura ${st.temp}°`;
    ctx.fill.style.width = st.battery + '%';
    Object.entries(ctx.nodes).forEach(([b, n]) => {
      n.classList.toggle('connected', st.connected.includes(b));
      n.classList.toggle('powered', st.powered.includes(b));
    });
  }

  CP.simulators.reactor = {
    simulate, mount, render,
    idle: () => ({ line: null, msg: 'El reactor espera instruccions.', state: initial() })
  };
  if (typeof module !== 'undefined') module.exports = CP.simulators.reactor;
})(typeof window !== 'undefined' ? window : globalThis);
