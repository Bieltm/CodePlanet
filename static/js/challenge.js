/* Controlador dels reptes: editor, controls, simulació i registre d’intents. */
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
  let activeLevel = 0;
  const activeCases = () => levels[activeLevel].cases;
  const isFinalLevel = () => activeLevel === levels.length - 1;
  const sim = CP.simulators[mission.sim], scene = $('simulation-scene'), trace = $('trace');
  const btn = { step: $('step-button'), run: $('execute-button'), reset: $('reset-button') };
  let seq = [], slotVals = {}, sel = null, lastError = null;   // sel: línia seleccionada per a la previsualització

  /* ---------- Capçalera ---------- */
  $('mission-number').textContent = mission.number;
  $('mission-concept').textContent = mission.concept;
  $('mission-title').textContent = mission.title;
  $('mission-description').textContent = mission.goal;
  $('editor-hint').textContent = mission.hint;
  document.title = 'CodePlanet · ' + mission.title;

  /* ---------- Editor ---------- */
  const area = $('program-area');

  function renderSequence() {
    area.textContent = '';
    if (!seq.length) area.appendChild(CP.h('p', 'editor-empty', 'Programa buit. Afegeix instruccions des de la paleta.'));
    seq.forEach((ins, i) => {
      const row = CP.h('div', 'code-line'); row.dataset.line = i + 1;
      row.append(CP.h('span', 'line-number', i + 1), CP.h('code', null, ins + '()'));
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
        const b = CP.h('button', 'tool-btn', t); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label + ' ' + ins + '() línia ' + (i + 1));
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
    const p = sim.preview(seq, sel, mission.cases[0], mission);
    sim.renderPreview(p);
    setMsg(p.unreachable ? p.msg : 'Previsió de la línia ' + p.line + ': ' + p.msg + (p.err ? ' ⚠ Col·lisió o error previst.' : ''), p.err || p.unreachable ? 'error' : '');
  }

  function buildPalette() {
    const pal = $('palette'); pal.hidden = false;
    mission.palette.forEach(ins => {
      const b = CP.h('button', 'palette-btn', ins + '()'); b.type = 'button';
      b.addEventListener('click', () => { if (seq.length < 20) { seq.push(ins); sel = seq.length - 1; changed(); } });
      pal.appendChild(b);
    });
  }

  function buildSlots() {
    area.textContent = '';
    mission.code.forEach((ln, i) => {
      const row = CP.h('div', 'code-line' + (ln.indent ? ' indent-' + ln.indent : '')); row.dataset.line = i + 1;
      const code = CP.h('code'); row.append(CP.h('span', 'line-number', i + 1), code);
      ln.parts.forEach(p => {
        if (typeof p === 'string') return code.append(p);
        const def = mission.slots[p.slot], sel = CP.h('select', 'code-slot'); sel.setAttribute('aria-label', def.label);
        sel.append(new Option('— tria —', '', true, true)); sel.options[0].disabled = true;
        def.options.forEach(([v, t]) => sel.append(new Option(t, v)));
        sel.addEventListener('change', () => { slotVals[p.slot] = sel.value; sel.classList.add('filled'); changed(); });
        code.appendChild(sel);
      });
      area.appendChild(row);
    });
  }

  const complete = () => mission.editor === 'sequence' ? seq.length > 0 : Object.keys(mission.slots).every(k => slotVals[k]);
  const selection = () => mission.editor === 'sequence' ? seq.slice() : { ...slotVals };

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
  function sceneLabel(ci, total) { $('scene-label').textContent = levels[activeLevel].nom + ' · ' + mission.scene + (ci != null ? ' · CAS ' + (ci + 1) + '/' + total : ''); }

  /* ---------- Intents (API existent) ---------- */
  // El backend només accepta aquests tipus d’error (app.py: ERRORS); els simuladors usen noms propis.
  const ERROR_MAP = {
    collision: 'WRONG_ORDER', out_of_bounds: 'WRONG_ORDER', invalid_pickup: 'WRONG_ORDER',
    invalid_build: 'WRONG_ORDER', goal_not_reached: 'WRONG_ORDER',
    out_of_range: 'INDEX_OUT_OF_BOUNDS', infinite_loop: 'INFINITE_LOOP', skipped_plants: 'INCOMPLETE_TRAVERSAL',
    wrong_operator: 'WRONG_CONDITION', wrong_destination: 'WRONG_CONDITION'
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
        body: JSON.stringify({ student_id: sid, mission_id: mission.id, success, error_type: success ? null : (ERROR_MAP[errorType] || errorType) })
      });
      return r.ok ? null : (r.status === 401 ? 'sessió caducada' : 'error ' + r.status);
    } catch (e) { return 'sense connexió'; }
  }

  /* ---------- Runner ---------- */
  const runner = CP.createRunner({
    mission, sim, cases: activeCases, getSelection: selection,
    onCaseStart(i, total, c) {
      if (sel !== null) { sel = null; renderSequence(); }   // en executar, s’amaga la previsualització
      sim.mount(scene, c, mission); sceneLabel(i, total);
      const li = CP.h('li', 'trace-case', 'Cas ' + (i + 1) + ' de ' + total); trace.appendChild(li);
    },
    onFrame(f) {
      sim.render(f); highlight(f.line); setMsg(f.msg, f.error ? 'error' : '');
      const li = CP.h('li', f.error ? 'error' : '', (f.line ? 'Línia ' + f.line + ': ' : '') + f.msg);
      trace.appendChild(li); li.scrollIntoView({ block: 'nearest' });
    },
    async onFinish(res) {
      lastError = res.errorType ? (ERROR_MAP[res.errorType] || res.errorType) : null;   // mateix codi que el backend i la IA
      const finalLevel = isFinalLevel();
      if (res.success) {
        setFeedback(finalLevel
          ? 'Repte superat! Tots els nivells funcionen: ' + mission.building + ' desbloquejat.'
          : levels[activeLevel].nom + ' superat! Prova el següent nivell.', 'success');
      } else setFeedback(res.hint, 'error');
      updateControls();
      // Els errors de qualsevol nivell es registren; només superar l'últim nivell desbloqueja l'edifici.
      const problem = (res.success && !finalLevel) ? null : await postAttempt(res.success, res.errorType);
      if (res.success && finalLevel) $('colony-link').hidden = false;
      if (problem) { const li = CP.h('li', 'warn', 'L’intent no s’ha pogut registrar (' + problem + ').'); trace.appendChild(li); }
    },
    onReset() {
      lastError = null; trace.textContent = ''; $('colony-link').hidden = true; highlight(null);
      const c0 = activeCases()[0], idle = sim.idle(c0, mission);
      sim.mount(scene, c0, mission); sim.render(idle); sceneLabel(0, activeCases().length);
      setMsg(idle.msg);
      setFeedback('Completa el programa i executa’l per veure el resultat.');
    },
    onState: updateControls
  });

  function changed() {
    if (mission.editor === 'sequence') renderSequence();
    runner.reset(); showPreview();
  }

  /* ---------- Inici ---------- */
  if (mission.editor === 'sequence') { buildPalette(); renderSequence(); } else buildSlots();
  btn.step.addEventListener('click', () => runner.step());
  btn.run.addEventListener('click', () => runner.play());
  btn.reset.addEventListener('click', () => runner.reset());
  const levelSelect = $('level-select');
  levels.forEach((level, i) => levelSelect.append(new Option(level.nom, String(i))));
  levelSelect.addEventListener('change', () => {
    activeLevel = Number(levelSelect.value);
    runner.reset();
  });
  /* ---------- Pista de la IA (POST /api/hint); no toca el runner ni registra intents ---------- */
  function readableSelection() {   // text llegible (no claus internes) per al tutor
    if (mission.editor === 'sequence') return seq.map(i => i + '()');
    return Object.keys(slotVals).map(k => {
      const o = mission.slots[k].options.find(x => x[0] === slotVals[k]);
      return mission.slots[k].label + ': ' + (o ? o[1] : slotVals[k]);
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
