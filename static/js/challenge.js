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
  const sim = CP.simulators[mission.sim], scene = $('simulation-scene'), trace = $('trace');
  const btn = { step: $('step-button'), run: $('execute-button'), reset: $('reset-button') };
  let seq = [], slotVals = {};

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
      const tools = CP.h('span', 'line-tools');
      [['↑', 'Moure amunt', () => move(i, -1), i === 0], ['↓', 'Moure avall', () => move(i, 1), i === seq.length - 1],
       ['✕', 'Eliminar', () => { seq.splice(i, 1); changed(); }, false]].forEach(([t, label, fn, dis]) => {
        const b = CP.h('button', 'tool-btn', t); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label + ' ' + ins + '() línia ' + (i + 1));
        b.disabled = dis; b.addEventListener('click', fn); tools.appendChild(b);
      });
      row.appendChild(tools); area.appendChild(row);
    });
  }
  function move(i, d) { [seq[i], seq[i + d]] = [seq[i + d], seq[i]]; changed(); }

  function buildPalette() {
    const pal = $('palette'); pal.hidden = false;
    mission.palette.forEach(ins => {
      const b = CP.h('button', 'palette-btn', ins + '()'); b.type = 'button';
      b.addEventListener('click', () => { if (seq.length < 20) { seq.push(ins); changed(); } });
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
  function sceneLabel(ci, total) { $('scene-label').textContent = mission.scene + (ci != null ? ' · CAS ' + (ci + 1) + '/' + total : ''); }

  /* ---------- Intents (API existent) ---------- */
  function studentId() {
    let v = main.dataset.studentId;
    try { v = v || localStorage.getItem('student_id') || localStorage.getItem('studentId'); } catch (e) { /* sense emmagatzematge */ }
    return v && /^\d+$/.test(v) ? Number(v) : (v || null);
  }
  async function postAttempt(success, errorType) {
    const sid = studentId();
    if (!sid) return 'sense alumne identificat';
    try {
      const r = await fetch('/api/attempts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: sid, mission_id: mission.id, success, error_type: success ? null : errorType })
      });
      return r.ok ? null : 'error ' + r.status;
    } catch (e) { return 'sense connexió'; }
  }

  /* ---------- Runner ---------- */
  const runner = CP.createRunner({
    mission, sim, getSelection: selection,
    onCaseStart(i, total) {
      sim.mount(scene, mission.cases[i], mission); sceneLabel(i, total);
      const li = CP.h('li', 'trace-case', 'Cas ' + (i + 1) + ' de ' + total); trace.appendChild(li);
    },
    onFrame(f) {
      sim.render(f); highlight(f.line); setMsg(f.msg, f.error ? 'error' : '');
      const li = CP.h('li', f.error ? 'error' : '', (f.line ? 'Línia ' + f.line + ': ' : '') + f.msg);
      trace.appendChild(li); li.scrollIntoView({ block: 'nearest' });
    },
    async onFinish(res) {
      if (res.success) {
        setFeedback('Repte superat! Tots els casos funcionen: ' + mission.building + ' desbloquejat.', 'success');
        $('colony-link').hidden = false;
      } else setFeedback(res.hint, 'error');
      updateControls();
      const problem = await postAttempt(res.success, res.errorType);
      if (problem) { const li = CP.h('li', 'warn', 'L’intent no s’ha pogut registrar (' + problem + ').'); trace.appendChild(li); }
    },
    onReset() {
      trace.textContent = ''; $('colony-link').hidden = true; highlight(null);
      sim.mount(scene, mission.cases[0], mission); sim.render(sim.idle(mission.cases[0], mission)); sceneLabel(0, mission.cases.length);
      setMsg(sim.idle(mission.cases[0], mission).msg);
      setFeedback('Completa el programa i executa’l per veure el resultat.');
    },
    onState: updateControls
  });

  function changed() {
    if (mission.editor === 'sequence') renderSequence();
    runner.reset();
  }

  /* ---------- Inici ---------- */
  if (mission.editor === 'sequence') { buildPalette(); renderSequence(); } else buildSlots();
  btn.step.addEventListener('click', () => runner.step());
  btn.run.addEventListener('click', () => runner.play());
  btn.reset.addEventListener('click', () => runner.reset());
  runner.reset();
})();
