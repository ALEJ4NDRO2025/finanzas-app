/* Tema de temporada. Va antes de pintar la página para que no parpadee el tema clásico.
   La elección queda en este navegador; sin elección, manda la temporada. */
'use strict';
const Tema = (() => {
  const root = document.documentElement;
  const read = () => { try { return localStorage.getItem('tema'); } catch { return null; } };
  function apply(t) {
    if (t === 'edo') root.dataset.theme = 'edo'; else delete root.dataset.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'edo' ? '#120c0b' : '#0d1017');
  }
  apply(read() ?? 'edo');
  return {
    isEdo: () => root.dataset.theme === 'edo',
    toggle() {
      const t = root.dataset.theme === 'edo' ? 'clasico' : 'edo';
      try { localStorage.setItem('tema', t); } catch { /* sin storage: dura hasta recargar */ }
      apply(t);
    },
  };
})();
