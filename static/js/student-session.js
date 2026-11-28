/* Sessió d’alumne: valida l’ID amb el backend (GET /api/progress/{id}) i el desa per als reptes.
   Ús: <form data-student-login data-redirect="/colony"><input name="student_id"><p data-error></p></form> */
(function (g) {
  const KEY = 'student_id';
  async function validate(id) {
    id = String(id || '').trim();
    if (!/^\w{1,64}$/.test(id)) return { ok: false, error: 'Introdueix un ID d’alumne vàlid.' };
    try {
      const r = await fetch('/api/progress/' + encodeURIComponent(id));
      if (r.status === 404) return { ok: false, error: 'No existeix cap alumne amb aquest ID.' };
      if (!r.ok) return { ok: false, error: 'El servidor no ha pogut validar l’ID (' + r.status + ').' };
      return { ok: true, id, progress: await r.json() };
    } catch (e) { return { ok: false, error: 'No hi ha connexió amb el servidor.' }; }
  }
  const S = g.CPSession = {
    validate,
    current() { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    save(id) { try { localStorage.setItem(KEY, id); } catch (e) { /* sense emmagatzematge */ } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) { /* res */ } }
  };
  document.querySelectorAll('form[data-student-login]').forEach(form => {
    const input = form.elements.student_id, err = form.querySelector('[data-error]');
    if (input && !input.value && S.current()) input.value = S.current();
    form.addEventListener('submit', async e => {
      e.preventDefault(); if (err) err.textContent = '';
      const res = await validate(input.value);
      if (!res.ok) { if (err) err.textContent = res.error; input.focus(); return; }
      S.save(res.id);
      location.href = form.dataset.redirect || '/colony';
    });
  });
})(window);
