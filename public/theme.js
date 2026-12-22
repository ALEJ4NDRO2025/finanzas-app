/* Tema de temporada. Va antes de pintar la página para que no parpadee el tema clásico.
   La elección queda en este navegador; sin elección, manda la temporada. */
'use strict';
const Tema = (() => {
  const root = document.documentElement;
  const read = () => { try { return localStorage.getItem('tema'); } catch { return null; } };
  function apply(t) {
    if (t === 'edo') root.dataset.theme = 'edo'; else delete root.dataset.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'edo' ? '#0a0c12' : '#0d1017');
    // El logo sigue al tema también en la pestaña y en el ícono con que se instala la app.
    // El HTML ya trae el de temporada, que es el que revisa el celular para actualizar el ícono instalado.
    const v = t === 'edo' ? '-edo' : '';
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', `/manifest${v ? '' : '-clasico'}.webmanifest`);
    document.querySelector('link[rel="icon"]')?.setAttribute('href', v ? '/icons/dragon-192.png' : '/icons/icon-192.png');
    document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', v ? '/icons/dragon-apple-180.png' : '/icons/apple-touch-icon.png');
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
