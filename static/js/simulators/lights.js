/* Nivell 1 del repte 1 · Funcions amb paràmetres sense efectes amagats. Simulador determinista. */
(function (g) {
  const CP = g.CP = g.CP || {}; CP.simulators = CP.simulators || {};
  const LIGHTS = ['roja', 'verda', 'blava'];
  const HINTS = {
    invalid_light: 'Aquesta llum no existeix. Tria roja, verda o blava.',
    wrong_lights: 'Compara quines llums demana el cas amb les que queden enceses al final.'
  };
  let ctx = null;

  const initial = c => ({ on: (c.initial || []).slice() });
  const clone = s => JSON.parse(JSON.stringify(s));
  const vars = s => [['llums enceses', s.on.length ? s.on.join(', ') : '—']];
  const txt = a => a.length ? a.join(', ') : '—';

  // Una sola font de veritat per a la simulació i la previsualització.
  function apply(s, p) {
    const light = String(p.param == null ? '' : p.param);
    if (!LIGHTS.includes(light)) return { err: 'invalid_light', msg: `${p.fn}(${light}): llum desconeguda.` };
    if (p.fn === 'encendre') {
      if (!s.on.includes(light)) s.on.push(light);
      return { msg: `encendre("${light}"): ${txt(s.on)}.` };
    }
    if (p.fn === 'apagar') {
      s.on = s.on.filter(l => l !== light);
      return { msg: `apagar("${light}"): ${txt(s.on)}.` };
    }
    return { err: 'invalid_light', msg: `Funció desconeguda: ${p.fn}.` };
  }

  function simulate(program, c, m) {
    const s = initial(c), frames = [];
    let err = null;
    const push = (line, msg, extra) => frames.push({ line, msg, state: clone(s), vars: vars(s), ...(extra || {}) });

    push(null, `Objectiu: ${txt(c.target)}.`);
    for (let i = 0; i < program.length && !err; i++) {
      const r = apply(s, program[i]);
      push(i + 1, r.msg, r.err ? { error: true } : null);
      if (r.err) { err = r.err; break; }
    }
    if (!err) {
      const missing = c.target.filter(l => !s.on.includes(l)), extraOn = s.on.filter(l => !c.target.includes(l));
      if (missing.length || extraOn.length) {
        err = 'wrong_lights';
        const parts = [];
        if (missing.length) parts.push(`falten ${missing.join(', ')}`);
        if (extraOn.length) parts.push(`sobra ${extraOn.join(', ')}`);
        push(null, `Objectiu no assolit: ${parts.join(' i ')}.`, { error: true });
      } else push(null, '✓ Llums correctes.', { done: true });
    }
    return { frames, ok: !err, errorType: err, hint: err ? HINTS[err] : '' };
  }

  function preview(program, k, c, m) {
    const s = initial(c);
    for (let i = 0; i < k; i++) {
      const r = apply(s, program[i]);
      if (r.err) return { unreachable: true, before: clone(s),
        msg: `La línia ${i + 1} falla abans (${r.msg}) i aquesta no s’arribaria a executar.` };
    }
    const before = clone(s), r = apply(s, program[k]), after = clone(s);
    return {
      line: k + 1, next: k + 1 < program.length ? k + 2 : null, before, after, err: r.err || null,
      msg: r.msg, hint: r.err ? HINTS[r.err] : '',
      vars: [['llums enceses', txt(before.on), txt(after.on)]]
    };
  }

  function mount(el, c, m) {
    el.innerHTML = ''; el.className = 'scene scene-lights';
    const hud = CP.h('div', 'hud'), goal = CP.h('span', 'chip', 'Objectiu: ' + txt(c.target));
    hud.append(goal);
    const lamps = CP.h('div', 'lamps'), nodes = {};
    LIGHTS.forEach(l => { const n = CP.h('div', 'lamp lamp-' + l, l); nodes[l] = n; lamps.append(n); });
    const pv = CP.h('div', 'pv-vars'); pv.hidden = true;
    el.append(hud, lamps, pv);
    ctx = { nodes, pv };
  }

  function render(f) {
    ctx.pv.hidden = true;
    Object.entries(ctx.nodes).forEach(([l, n]) => n.classList.toggle('on', f.state.on.includes(l)));
  }

  function renderPreview(p) {
    render({ state: p.before });
    if (p.unreachable) { ctx.pv.textContent = p.msg; ctx.pv.hidden = false; return; }
    Object.entries(ctx.nodes).forEach(([l, n]) => n.classList.toggle('on', p.after.on.includes(l)));
    const t = CP.h('table', 'pv-table'), row = (cells, th) => {
      const tr = CP.h('tr'); cells.forEach(v => tr.appendChild(CP.h(th ? 'th' : 'td', null, v))); t.appendChild(tr);
    };
    row(['variable', 'ara', 'previst'], true); p.vars.forEach(v => row(v));
    ctx.pv.textContent = ''; ctx.pv.append(t); ctx.pv.hidden = false;
  }

  CP.simulators.lights = {
    simulate, preview, renderPreview, mount, render,
    idle: c => ({ line: null, msg: 'La sala espera instruccions.', state: initial(c) })
  };
  if (typeof module !== 'undefined') module.exports = CP.simulators.lights;
})(typeof window !== 'undefined' ? window : globalThis);
