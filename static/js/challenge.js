/* Controlador dels reptes: editor, controls, simulació i registre d’intents.
   Cada nivell pot tenir el seu propi simulador i editor (config = missió + nivell). */
(function () {
  const CP = window.CP, $ = id => document.getElementById(id);
  const main = document.querySelector('.challenge-page');
  const mission = CP && CP.missions[Number(main.dataset.missionId)];
  const feedback = $('feedback');

  if (!mission || !CP.simulators[mission.sim]) {
    feedback.textContent = 'No s’ha pogut carregar aquest repte.';
    return;
  }
  const levels = mission.levels || [{ nom: 'Nivell 0', cases: mission.cases }];
  const passed = (main.dataset.completedLevels || '').split(',').filter(Boolean).map(Number);
  const assignedLevels = (main.dataset.assignedLevels || '').split(',').filter(Boolean).map(Number);
  const requestedRaw = main.dataset.requestedLevel || '';
  const requested = requestedRaw === '' ? -1 : Number(requestedRaw);
  const firstPending = () => {
    const i = levels.findIndex((_, n) => !passed.includes(n));
    return i === -1 ? levels.length - 1 : i;
  };
  let unlocked = firstPending(), activeLevel = unlocked;
  // Una recomanació del professor desbloqueja i obre directament el seu nivell.
  if (assignedLevels.includes(requested)) {
    unlocked = Math.max(unlocked, requested);
    activeLevel = requested;
  }
  const isAllowed = i => i <= unlocked || passed.includes(i);
  const levelLabel = i => levels[i].nom + (isAllowed(i) ? '' : ' · Bloquejat');
  // L'etiqueta i l'estat desactivat s'actualitzen junts en desbloquejar un nivell.
  function syncLevelOptions() {
    for (let i = 0; i < levels.length; i++) {
      levelSelect.options[i].textContent = levelLabel(i);
      levelSelect.options[i].disabled = !isAllowed(i);
    }
  }
  const allCases = () => levels[activeLevel].cases;
  const perCase = () => !!active.perCase;
  let caseIndex = 0;   // cas actual als nivells que s'executen d'un en un
  const activeCases = () => perCase() ? [allCases()[caseIndex]] : allCases();
  const isFinalLevel = () => activeLevel === levels.length - 1;
  let active = { ...mission, ...levels[activeLevel] }, sim = CP.simulators[active.sim];
  const scene = $('simulation-scene'), trace = $('trace');
  const btn = { step: $('step-button'), run: $('execute-button'), reset: $('reset-button') };
  const levelSelect = $('level-select'), area = $('program-area');
  let seq = [], slotVals = {}, sel = null, lastError = null;   // sel: línia seleccionada per a la previsualització

  const fnCode = p => p.fn + '(' + (p.param == null ? '' : p.param) + ')';
  const heatPer = () => active.heatPerUnit || 0.8;
  // El valor de l'opció continua sent el paràmetre; l'etiqueta només afegeix informació.
  const paramLabel = (def, v) => def.name === 'generar_energia'
    ? `${v} (+${v * heatPer()}°)`
    : def.name === 'refredar' ? `${v} (−${v}°)` : String(v);

  /* ---------- Capçalera i editor segons el nivell ---------- */
  function buildExample() {
    const panel = $('example-panel'), body = $('example-body');
    panel.hidden = !active.example;
    if (!active.example) return;
    $('example-summary').textContent = active.example.title;
    body.textContent = '';
    const c = active.example.case, r = sim.simulate(active.example.program, c, active);
    const table = CP.h('table', 'example-table');
    const row = (cells, th) => {
      const tr = CP.h('tr');
      cells.forEach(v => tr.appendChild(CP.h(th ? 'th' : 'td', null, v)));
      table.appendChild(tr);
      return tr;
    };
    const frames = r.frames.filter(f => f.line != null), cols = (frames[0] && frames[0].vars || []).map(v => v[0]);
    row(['Objectiu', active.example.summary || active.goal]);
    row(['Línia', 'Funció', ...cols], true);
    frames.forEach(f => {
      const tr = row([f.line, fnCode(active.example.program[f.line - 1]),
        ...(f.vars || []).map(v => v[1])]);
      tr.title = f.msg;
    });
    body.appendChild(table);
    body.appendChild(CP.h('p', 'example-note',
      'Aquest exemple mostra una solució possible. Clica una línia del teu programa per veure els mateixos valors abans i després.'));
  }

  function renderHeader() {
    $('mission-number').textContent = active.number;
    $('mission-concept').textContent = active.concept;
    $('mission-title').textContent = active.title;
    $('mission-description').textContent = active.goal;
    $('editor-hint').textContent = active.hint;
    const rules = $('mission-rules');
    rules.hidden = !active.rules;
    rules.textContent = (active.rules || []).join(' · ');
    const steps = $('mission-steps');
    steps.hidden = !active.steps;
    if (active.steps) {
      const list = $('mission-steps-list'); list.textContent = '';
      active.steps.forEach(s => list.appendChild(CP.h('li', null, s)));
    }
    document.title = 'CodePlanet · ' + active.title;
    buildExample();
  }
  function applyLevel() {
    active = { ...mission, ...levels[activeLevel] };
    sim = CP.simulators[active.sim];
    if (!sim) { feedback.textContent = 'No s’ha pogut carregar aquest repte.'; return; }
    caseIndex = 0;   // cada nivell comença pel seu primer cas
    renderHeader();
    buildEditor();
    runner.reset();
  }

  function renderSequence() {
    area.textContent = '';
    if (!seq.length) area.appendChild(CP.h('p', 'editor-empty', 'Programa buit. Afegeix instruccions des de la paleta.'));
    seq.forEach((ins, i) => {
      const row = CP.h('div', 'code-line'); row.dataset.line = i + 1;
      const code = CP.h('code'), isProgram = active.editor === 'program';
      const def = isProgram ? active.functions.find(f => f.name === ins.fn) : null;
      const name = isProgram ? def.label.split('(')[0] : ins;
      if (isProgram && def.params.length) {
        const p = CP.h('select', 'code-slot program-param');
        p.setAttribute('aria-label', 'Paràmetre de ' + def.name);
        p.append(new Option('— tria —', '', true, ins.param == null)); p.options[0].disabled = true;
        def.params.forEach(v => p.append(new Option(paramLabel(def, v), String(v))));
        p.value = ins.param == null ? '' : String(ins.param);
        p.addEventListener('change', () => { ins.param = p.value; p.classList.add('filled'); changed(); });
        code.append(name + '(', p, ')');
      } else code.textContent = name + '()';
      row.append(CP.h('span', 'line-number', i + 1), code);
      if (sim.preview) {
        row.tabIndex = 0; row.setAttribute('role', 'button'); row.setAttribute('aria-pressed', String(sel === i));
        if (sel === i) row.classList.add('selected');
        if (sel !== null && sel + 1 === i) row.classList.add('next');
        row.addEventListener('click', e => { if (!e.target.closest('.tool-btn')) select(i); });
        row.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === row) { e.preventDefault(); select(i); } });
      }
      const tools = CP.h('span', 'line-tools');
      [['↑', 'Moure amunt', () => move(i, -1), i === 0], ['↓', 'Moure avall', () => move(i, 1), i === seq.length - 1],
       ['✕', 'Eliminar', () => { seq.splice(i, 1); sel = null; changed(); }, false]].forEach(([t, label, fn, dis]) => {
        const b = CP.h('button', 'tool-btn', t); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label + ' ' + name + '() línia ' + (i + 1));
        b.disabled = dis; b.addEventListener('click', fn); tools.appendChild(b);
      });
      row.appendChild(tools); area.appendChild(row);
    });
  }
  function move(i, d) { [seq[i], seq[i + d]] = [seq[i + d], seq[i]]; sel = i + d; changed(); }

  /* ---------- Previsualització (no toca el runner ni registra intents) ---------- */
  function select(i) {
    if (runner.started) runner.reset();
    sel = sel === i ? null : i; renderSequence(); showPreview();
  }
  function showPreview() {
    if (!sim.preview || sel === null || runner.started) return;
    const p = sim.preview(seq, sel, activeCases()[0], active);
    sim.renderPreview(p);
    const warning = p.hint ? ' ⚠ ' + p.hint : p.err ? ' ⚠ Col·lisió o error previst.' : '';
    setMsg(p.unreachable ? p.msg : 'Previsió de la línia ' + p.line + ': ' + p.msg + warning,
           p.err || p.unreachable ? 'error' : '');
  }

  function buildPalette() {
    const pal = $('palette'); pal.hidden = false;
    const items = active.editor === 'program'
      ? active.functions.map(f => ({
          label: f.label, add: () => ({ fn: f.name, param: null }),
          title: f.name === 'generar_energia' ? `Cada unitat escalfa ${heatPer()}°`
            : f.name === 'refredar' ? 'Baixa la temperatura' : null
        }))
      : active.palette.map(ins => ({ label: ins + '()', add: () => ins }));
    items.forEach(({ label, add, title }) => {
      const b = CP.h('button', 'palette-btn', label); b.type = 'button';
      if (title) b.title = title;
      b.addEventListener('click', () => { if (seq.length < 20) { seq.push(add()); sel = seq.length - 1; changed(); } });
      pal.appendChild(b);
    });
  }

  function buildSlots() {
    area.textContent = '';
    active.code.forEach((ln, i) => {
      const row = CP.h('div', 'code-line' + (ln.indent ? ' indent-' + ln.indent : '')); row.dataset.line = i + 1;
      const code = CP.h('code'); row.append(CP.h('span', 'line-number', i + 1), code);
      ln.parts.forEach(p => {
        if (typeof p === 'string') return code.append(p);
        const def = active.slots[p.slot], s = CP.h('select', 'code-slot'); s.setAttribute('aria-label', def.label);
        s.append(new Option('— tria —', '', true, true)); s.options[0].disabled = true;
        def.options.forEach(([v, t]) => s.append(new Option(t, v)));
        s.addEventListener('change', () => { slotVals[p.slot] = s.value; s.classList.add('filled'); changed(); });
        code.appendChild(s);
      });
      area.appendChild(row);
    });
  }

  function buildEditor() {
    seq = []; slotVals = {}; sel = null; lastError = null;
    const pal = $('palette'); pal.textContent = ''; pal.hidden = true; area.textContent = '';
    if (active.editor === 'sequence' || active.editor === 'program') { buildPalette(); renderSequence(); }
    else buildSlots();
  }

  const needsParam = p => !!active.functions.find(f => f.name === p.fn).params.length;
  const complete = () => {
    if (active.editor === 'sequence') return seq.length > 0;
    if (active.editor === 'program') return seq.length > 0 && seq.every(p => !needsParam(p) || p.param != null);
    return Object.keys(active.slots).every(k => slotVals[k]);
  };
  const selection = () => (active.editor === 'sequence' || active.editor === 'program') ? seq.slice() : { ...slotVals };

  function highlight(line) {
    area.querySelectorAll('.code-line.active').forEach(e => e.classList.remove('active'));
    if (line) { const e = area.querySelector('[data-line="' + line + '"]'); if (e) e.classList.add('active'); }
  }

  /* ---------- Estat dels controls ---------- */
  function updateControls() {
    const ok = complete(), busy = runner.running, done = runner.finished;
    btn.step.disabled = !ok || busy || done;
    btn.run.disabled = !ok || busy || done;
    btn.reset.disabled = !runner.started;
    area.inert = busy; $('palette').inert = busy;   // bloqueja l’edició mentre s’executa
  }

  function setMsg(text, kind) { const m = $('simulation-message'); m.textContent = text; m.className = 'sim-message' + (kind ? ' ' + kind : ''); }
  function setFeedback(html, kind) { feedback.className = 'feedback' + (kind ? ' ' + kind : ''); feedback.textContent = html; }
  function sceneLabel(ci, total) { $('scene-label').textContent = levels[activeLevel].nom + ' · ' + active.scene + (ci != null ? ' · CAS ' + (ci + 1) + '/' + total : ''); }
  // Als nivells cas per cas el runner només veu un cas; etiqueta i traça mostren la posició real.
  function casePos(i, total) { return perCase() ? { i: caseIndex, total: allCases().length } : { i, total }; }

  /* ---------- Intents (API existent) ---------- */
  // El backend només accepta aquests tipus d’error (app.py: ERRORS); els simuladors usen noms propis.
  const ERROR_MAP = {
    collision: 'WRONG_ORDER', out_of_bounds: 'WRONG_ORDER', invalid_pickup: 'WRONG_ORDER',
    invalid_build: 'WRONG_ORDER', goal_not_reached: 'WRONG_ORDER',
    out_of_range: 'INDEX_OUT_OF_BOUNDS', infinite_loop: 'INFINITE_LOOP', skipped_plants: 'INCOMPLETE_TRAVERSAL',
    wrong_operator: 'WRONG_CONDITION', wrong_destination: 'WRONG_CONDITION',
    invalid_parameter: 'INVALID_PARAMETER', invalid_building: 'INVALID_BUILDING',
    missing_connection: 'MISSING_CONNECTION', insufficient_energy: 'INSUFFICIENT_ENERGY',
    overheat: 'OVERHEAT', missing_activation: 'MISSING_ACTIVATION',
    invalid_light: 'INVALID_LIGHT', wrong_lights: 'WRONG_LIGHTS'
  };
  // L’alumne actiu el posa el servidor (sessió Flask) a data-student-id
  function studentId() {
    const v = main.dataset.studentId;
    return v && /^\d+$/.test(v) ? Number(v) : null;
  }
  async function postAttempt(success, errorType) {
    const sid = studentId();
    if (!sid) return 'sense alumne identificat';
    try {
      const r = await fetch('/api/attempts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ student_id: sid, mission_id: mission.id, level: activeLevel,
                               success, error_type: success ? null : (ERROR_MAP[errorType] || errorType) })
      });
      return r.ok ? null : (r.status === 401 ? 'sessió caducada' : 'error ' + r.status);
    } catch (e) { return 'sense connexió'; }
  }

  /* ---------- Runner ---------- */
  const runner = CP.createRunner({
    mission: () => active, sim: () => sim, cases: activeCases, getSelection: selection,
    onCaseStart(i, total, c) {
      if (sel !== null) { sel = null; renderSequence(); }   // en executar, s’amaga la previsualització
      const pos = casePos(i, total);
      sim.mount(scene, c, active); sceneLabel(pos.i, pos.total);
      const li = CP.h('li', 'trace-case', 'Cas ' + (pos.i + 1) + ' de ' + pos.total); trace.appendChild(li);
    },
    onFrame(f) {
      sim.render(f); highlight(f.line); setMsg(f.msg, f.error ? 'error' : '');
      const li = CP.h('li', f.error ? 'error' : '', (f.line ? 'Línia ' + f.line + ': ' : '') + f.msg);
      trace.appendChild(li); li.scrollIntoView({ block: 'nearest' });
    },
    async onFinish(res) {
      lastError = res.errorType ? (ERROR_MAP[res.errorType] || res.errorType) : null;   // mateix codi que el backend i la IA
      const finalLevel = isFinalLevel();
      // Nivells cas per cas: cada cas demana un programa diferent, així que passar un cas
      // no tanca el nivell; es mostra el següent i es deixa modificar el codi abans d'executar-lo.
      const moreCases = res.success && perCase() && caseIndex < allCases().length - 1;
      let nextMsg = null;
      if (res.success) {
        if (moreCases) {
          nextMsg = 'Cas ' + (caseIndex + 1) + ' superat! Modifica el programa i torna a executar per al cas ' + (caseIndex + 2) + '.';
          setFeedback(nextMsg, 'success');
        } else {
          setFeedback(finalLevel
            ? 'Repte superat! Tots els nivells funcionen: ' + active.building + ' desbloquejat.'
            : levels[activeLevel].nom + ' superat! Prova el següent nivell.', 'success');
        }
      } else setFeedback(res.hint, 'error');
      updateControls();
      // Fallades sempre registrades (tutor i profe); l'èxit només es registra en tancar el nivell.
      const problem = (!res.success || !moreCases) ? await postAttempt(res.success, res.errorType) : null;
      if (res.success && !moreCases) {
        passed.push(activeLevel);
        unlocked = firstPending();
        syncLevelOptions();
      }
      if (res.success && !moreCases && finalLevel) $('colony-link').hidden = false;
      if (problem) { const li = CP.h('li', 'warn', 'L’intent no s’ha pogut registrar (' + problem + ').'); trace.appendChild(li); }
      if (moreCases) {
        caseIndex++;
        runner.reset();   // mostra el cas següent en estat inicial, amb el programa encara editable
        setFeedback(nextMsg, 'success');
      }
    },
    onReset() {
      lastError = null; trace.textContent = ''; $('colony-link').hidden = true; highlight(null);
      const c0 = activeCases()[0], idle = sim.idle(c0, active);
      const pos = casePos(0, activeCases().length);
      sim.mount(scene, c0, active); sim.render(idle); sceneLabel(pos.i, pos.total);
      setMsg(idle.msg);
      setFeedback('Completa el programa i executa’l per veure el resultat.');
    },
    onState: updateControls
  });

  function changed() {
    if (active.editor === 'sequence' || active.editor === 'program') renderSequence();
    runner.reset(); showPreview();
  }

  /* ---------- Inici ---------- */
  renderHeader();
  buildEditor();
  btn.step.addEventListener('click', () => runner.step());
  btn.run.addEventListener('click', () => runner.play());
  btn.reset.addEventListener('click', () => runner.reset());
  levels.forEach((level, i) => levelSelect.append(new Option(levelLabel(i), String(i))));
  syncLevelOptions();
  levelSelect.value = String(activeLevel);
  levelSelect.addEventListener('change', () => {
    const i = Number(levelSelect.value);
    if (!isAllowed(i)) { levelSelect.value = String(activeLevel); return; }
    activeLevel = i;
    applyLevel();
  });
  /* ---------- Pista de la IA (POST /api/hint); no toca el runner ni registra intents ---------- */
  function readableSelection() {   // text llegible (no claus internes) per al tutor
    if (active.editor === 'sequence') return seq.map(i => i + '()');
    if (active.editor === 'program') return seq.map(p =>
      p.fn + '(' + (p.param == null ? '?' : p.param) + ')');
    return Object.keys(slotVals).map(k => {
      const o = active.slots[k].options.find(x => x[0] === slotVals[k]);
      return active.slots[k].label + ': ' + (o ? o[1] : slotVals[k]);
    });
  }
  $('hint-button').addEventListener('click', async () => {
    const sid = studentId(), q = $('hint-question'), b = $('hint-button');
    if (!sid) { setFeedback('Cal identificar-se per demanar una pista.', 'error'); return; }
    b.disabled = true; setFeedback('El tutor està pensant una pista…');
    try {
      const r = await fetch('/api/hint', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: sid, mission_id: mission.id, selected_options: readableSelection(),
                               error_type: lastError, student_question: q.value.trim() })
      });
      if (!r.ok) throw new Error('error ' + r.status);
      setFeedback('💡 ' + (await r.json()).hint); q.value = '';
    } catch (e) { setFeedback('No s’ha pogut obtenir la pista. Torna-ho a provar.', 'error'); }
    finally { b.disabled = false; }
  });

  runner.reset();
})();
