/* Gestió comuna de l’execució: reprodueix frames precalculats (pas a pas o automàtic)
   sobre una llista de casos. L’intent es dona per acabat un sol cop. */
(function (g) {
  const CP = g.CP = g.CP || {};
  CP.simulators = CP.simulators || {};

  CP.h = function (tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  CP.createRunner = function (o) {
    const cases = o.mission.cases, total = cases.length, DELAY = 650;
    let ci = -1, fi = 0, cur = null, timer = null, finished = false, running = false;

    function show() {
      o.onFrame(cur.frames[fi], ci, total);
      if (fi === cur.frames.length - 1 && (!cur.ok || ci === total - 1)) {
        finished = true; running = false; clearTimeout(timer);
        o.onFinish({ success: cur.ok, errorType: cur.ok ? null : cur.errorType, hint: cur.hint, caseIndex: ci });
      }
    }
    function startCase(i) {
      ci = i; fi = 0;
      cur = o.sim.simulate(o.getSelection(), cases[i], o.mission);
      o.onCaseStart(i, total, cases[i]);
      show();
    }
    function advance() {
      if (finished) return false;
      if (ci < 0) { startCase(0); return true; }
      if (fi < cur.frames.length - 1) { fi++; show(); return true; }
      startCase(ci + 1);   // cas correcte i queden casos (si no, show() ja ha acabat)
      return true;
    }
    return {
      step() { if (!running) advance(); o.onState(); },
      play() {
        if (running || finished) return;
        running = true; o.onState();
        (function tick() {
          if (!running) return;
          advance();
          if (running) timer = setTimeout(tick, DELAY); else o.onState();
        })();
      },
      reset() {
        clearTimeout(timer); ci = -1; fi = 0; cur = null; finished = false; running = false;
        o.onReset(); o.onState();
      },
      get started() { return ci >= 0; },
      get finished() { return finished; },
      get running() { return running; }
    };
  };
})(window);
