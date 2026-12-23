/* Conexión con el backend Express: cookies httpOnly + token CSRF en cada petición que modifica. */
'use strict';
const Api = (() => {
  const readCookie = (name) => document.cookie.split('; ').find((c) => c.startsWith(name + '='))?.split('=')[1];

  // Si varias peticiones vencen a la vez, comparten una sola renovación.
  let refreshing = null;
  const refresh = () => (refreshing ??= fetch('/api/auth/refresh', {
    method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': readCookie('csrf_token') || '', 'X-App-Version': VERSION },
  }).then((r) => r.ok || r.status === 409).finally(() => { refreshing = null; }));

  const VERSION = document.querySelector('meta[name="app-version"]')?.content || '';
  function checkVersion(res) {
    if (res.headers.get('X-App-Reload') !== '1') return;
    let last = null;
    try { last = sessionStorage.getItem('reloadedFor'); sessionStorage.setItem('reloadedFor', VERSION); } catch { /* sin storage */ }
    // Hay versión nueva: se bota el cascarón guardado para que la recarga traiga el actual.
    if (last !== VERSION) Promise.resolve(window.caches?.delete('cascaron-v1')).catch(() => {}).then(() => location.reload()); // una sola vez, por si el servidor y el cliente no coinciden
  }

  async function call(method, url, body, retry = true) {
    const headers = { Accept: 'application/json', 'X-App-Version': VERSION };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') headers['X-CSRF-Token'] = readCookie('csrf_token') || '';
    const res = await fetch(url, { method, headers, credentials: 'same-origin', body: body === undefined ? undefined : JSON.stringify(body) });
    checkVersion(res);

    // Token de acceso vencido (15 min): se renueva una vez con el refresh token y se repite.
    if (res.status === 401 && retry && !/^\/api\/auth\/(refresh|login|register|logout)/.test(url)) {
      await Api.ready;
      if (await refresh().catch(() => false)) return call(method, url, body, false);
      // Sin sesión renovable: al arrancar se muestra el acceso; a mitad de uso, se recarga hacia el acceso.
      if (url !== '/api/auth/me') location.reload();
    }
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = data.detalles?.[0]?.error;
      throw new Error(detail ? `${data.error}: ${detail}` : data.error || 'Algo falló, intenta de nuevo');
    }
    return data;
  }

  const store = {
    summary: (m) => call('GET', `/api/summary?month=${m}`),
    listTx: async (m) => (await call('GET', `/api/transactions?month=${m}`)).transactions,
    addTx: (t) => call('POST', '/api/transactions', t.pocket_id ? { ...t, pocket_id: Number(t.pocket_id) } : t),
    deleteTx: (id) => call('DELETE', `/api/transactions/${id}`),
    listRecurring: async () => (await call('GET', '/api/recurring')).recurring,
    updateRecurring: (id, changes) => call('PATCH', `/api/recurring/${id}`, changes),
    deleteRecurring: (id) => call('DELETE', `/api/recurring/${id}`),
    listBudgets: async (m) => (await call('GET', `/api/budgets?month=${m}`)).budgets,
    setBudget: (b) => call('PUT', '/api/budgets', b),
    deleteBudget: (id) => call('DELETE', `/api/budgets/${id}`),
    listGoals: async () => (await call('GET', '/api/goals')).goals,
    addGoal: (g) => call('POST', '/api/goals', g),
    contribute: (id, amount) => call('POST', `/api/goals/${id}/contributions`, { amount }),
    deleteGoal: (id) => call('DELETE', `/api/goals/${id}`),
    listPockets: async () => (await call('GET', '/api/pockets')).pockets,
    addPocket: (name) => call('POST', '/api/pockets', { name }),
    renamePocket: (id, name) => call('PATCH', `/api/pockets/${id}`, { name }),
    deletePocket: (id, moveTo) => call('DELETE', `/api/pockets/${id}${moveTo ? `?move_to=${moveTo}` : ''}`),
  };

  return { call, store };
})();

/* Arranque: si hay sesión → app; si no → pantalla de acceso. */
(async () => {
  const { h, mount, logo, Motion, icon } = FinanzasUI;
  const root = document.getElementById('app');

  // App instalable: el service worker solo guarda la pantalla "sin conexión", nunca datos ni respuestas de la API.
  // En el APK (WebView) no se usa, y se retira si quedó de antes: podía dejar la app en blanco.
  if (/; wv\)/.test(navigator.userAgent)) navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((x) => x.unregister())).catch(() => {});
  else navigator.serviceWorker?.register('/sw.js').catch(() => {});
  // Chrome avisa cuando se puede instalar; en ese momento aparece el botón en la cabecera.
  let installEvent = null;
  let ui = null;
  let onInstallable = null, onInstalled = null; // los usa la pantalla de instalar
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; ui?.render(); onInstallable?.(); });
  window.addEventListener('appinstalled', () => { installEvent = null; ui?.render(); onInstalled?.(); });

  /* El ícono de un APK va guardado dentro del APK y no se puede cambiar desde aquí. El de la app instalada
     desde Chrome sí se actualiza solo. Por eso el APK invita a pasarse, y /?instalar lo hace fácil. */
  const ua = navigator.userAgent;
  const inApk = /MisFinanzasAndroid\//.test(ua);
  const inWebView = !inApk && /; wv\)/.test(ua); // navegador interno de otra app: tampoco puede instalar
  const installed = matchMedia('(display-mode: standalone)').matches;
  const dragonIcon = () => h('img', { class: 'inst-icon', src: '/icons/dragon-192.png', alt: 'Ícono nuevo: la cara de un dragón', width: '112', height: '112' });

  function installScreen() {
    const status = h('p', { class: 'hint', role: 'status' }, 'Preparando la instalación…');
    const title = h('h1', {}, 'Instala Mis Finanzas');
    const step = (...t) => h('li', {}, ...t);
    let body;
    if (inWebView) {
      const url = `${location.origin}/?instalar`;
      const copy = h('button', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(url); copy.textContent = 'Enlace copiado'; } catch { copy.textContent = url; } } }, 'Copiar enlace');
      body = [h('p', { class: 'auth-intro' }, 'Estás en el navegador interno de otra app, y desde ahí no se puede instalar. Ábrela en Chrome.'),
        h('a', { class: 'btn-primary inst-go', href: `intent://${location.host}/?instalar#Intent;scheme=https;package=com.android.chrome;end` }, 'Abrir en Chrome'), copy,
        h('p', { class: 'hint' }, 'Si no se abre, copia el enlace y pégalo en Chrome.')];
    } else {
      const go = h('button', { class: 'btn-primary inst-go', type: 'button', hidden: true, onclick: async () => { const e = installEvent; installEvent = null; await e?.prompt(); const c = await e?.userChoice; status.textContent = c?.outcome === 'accepted' ? 'Instalando…' : 'Cuando quieras, usa el menú de Chrome.'; go.hidden = true; } }, 'Instalar');
      const steps = h('ol', { class: 'inst-steps' }, step('Toca los ', h('strong', {}, 'tres puntos'), ' de Chrome, arriba a la derecha.'), step('Elige ', h('strong', {}, 'Instalar app'), ' o ', h('strong', {}, 'Agregar a pantalla principal'), '.'), step('Confirma. El dragón aparece en tu pantalla de inicio.'));
      const isChrome = /Chrome\//.test(ua) && !/EdgA|OPR|SamsungBrowser|MiuiBrowser/.test(ua);
      status.textContent = isChrome ? 'O espera un momento en esta pantalla: Chrome puede tardar unos 30 segundos en mostrar aquí el botón Instalar.' : 'Este no es Chrome. Abre esta misma dirección en Chrome para que el ícono se actualice solo.';
      onInstallable = () => { go.hidden = false; steps.hidden = true; status.textContent = 'Listo para instalar.'; };
      onInstalled = () => { title.textContent = '¡Listo!'; go.hidden = true; steps.hidden = true; status.textContent = 'Busca el dragón en tu pantalla de inicio y entra desde ahí. Ya puedes desinstalar la app de las velas: tus datos no se pierden.'; };
      body = [h('p', { class: 'auth-intro' }, 'Con el ícono del dragón. Desde aquí, los cambios de ícono llegan solos.'), go, steps, status];
      if (installEvent) onInstallable();
    }
    root.replaceChildren(h('div', { class: 'auth-wrap inst' }, h('main', { class: 'auth' }, dragonIcon(), title, ...body,
      h('a', { class: 'inst-skip', href: '/' }, 'Seguir sin instalar'))));
  }
  if (new URLSearchParams(location.search).has('instalar') && !inApk && !installed) { installScreen(); return; }

  // Dentro del APK: aviso para pasarse, como mucho una vez por semana.
  if (inApk) {
    let seen = false; try { seen = Date.now() - Number(localStorage.getItem('aviso-icono') || 0) < 7 * 864e5; } catch { /* sin storage */ }
    if (!seen) setTimeout(() => {
      const close = () => { try { localStorage.setItem('aviso-icono', String(Date.now())); } catch { /* sin storage */ } box.remove(); };
      // El APK entrega a Android todo enlace que no sea de este sitio; googlechrome:// abre justo en Chrome.
      const url = `${location.origin}/?instalar`;
      const msg = h('p', {}, 'Trae el ícono del dragón y se actualiza sola. Se instala desde Chrome. Esta sigue funcionando y tus datos son los mismos.');
      const copy = h('button', { type: 'button', hidden: true, onclick: async () => { try { await navigator.clipboard.writeText(url); copy.textContent = 'Enlace copiado'; } catch { copy.textContent = url; } } }, 'Copiar enlace');
      const go = h('a', { class: 'btn-primary inst-go', href: `googlechrome://navigate?url=${encodeURIComponent(url)}`, onclick: () => setTimeout(() => {
        if (document.visibilityState === 'hidden') { close(); return; }
        msg.textContent = 'Chrome no se abrió. Copia el enlace, abre Chrome y pégalo arriba.'; copy.hidden = false;
      }, 2000) }, 'Instalar la nueva');
      const box = h('div', { class: 'inst-back' }, h('div', { class: 'inst-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'inst-t' }, dragonIcon(),
        h('h2', { id: 'inst-t' }, 'Hay una versión nueva de la app'), msg, go, copy,
        h('button', { class: 'btn-ghost', type: 'button', onclick: close }, 'Ahora no')));
      document.body.append(box); go.focus();
    }, 2200);
  }

  // Se pregunta por la sesión a la vez que se pide el token, para no hacer un viaje detrás de otro.
  if (Yak.on() && Dragon3D.supported()) Dragon3D.load().catch(() => {}); // el dragón va bajando mientras tanto
  let offline = false;
  Api.ready = Api.call('GET', '/api/auth/csrf').catch((e) => { offline ||= e instanceof TypeError; });
  const session = Api.call('GET', '/api/auth/me').then((r) => r.user, (e) => { offline ||= e instanceof TypeError; return null; });

  // Fondo del acceso: el dragón en el tema yakuza; en el clásico, el video de velas (en bucle, sin sonido, con pausa).
  let bg = null;
  function showBg(swim) {
    if (bg) return;
    bg = h('div', { class: 'auth-bg', 'aria-hidden': 'true' });
    document.body.prepend(bg);
    const d3 = Yak.on() && Dragon3D.supported();
    document.body.classList.toggle('d3', d3);
    document.body.classList.toggle('d3-espera', d3 && swim);
    if (d3) bg.dragon = Dragon3D.mount(bg, { intro: swim, onFail: () => { if (bg?.dragon?.is3d) { hideBg(); showBg(true); } } });
    else if (Yak.edo()) { bg.dragon = Yak.full(bg); if (swim) Yak.swimIn(bg.dragon); }
    else {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Versión vertical para celular y horizontal para pantallas anchas (así no se recorta el gráfico).
      const o = window.innerWidth > window.innerHeight ? 'h' : 'v';
      const video = h('video', { class: 'auth-video', muted: true, loop: true, playsinline: true, poster: `/media/bolsa-${o}.jpg`, preload: reduce ? 'none' : 'auto' },
        h('source', { src: `/media/bolsa-${o}.mp4`, type: 'video/mp4' }),
        h('source', { src: `/media/bolsa-${o}.webm`, type: 'video/webm' }));
      video.muted = true;
      const toggle = h('button', { class: 'bg-toggle', type: 'button' });
      const sync = () => { toggle.textContent = video.paused ? 'Reproducir fondo' : 'Pausar fondo'; };
      toggle.addEventListener('click', () => { if (video.paused) video.play().catch(() => {}); else video.pause(); });
      video.addEventListener('play', sync); video.addEventListener('pause', sync); sync();
      bg.append(video, h('div', { class: 'auth-veil' }));
      document.body.append(toggle);
      bg.toggle = toggle;
      if (!reduce) video.play().catch(sync);
    }
  }
  function hideBg() { Yak.calm(); document.body.classList.remove('d3', 'd3-espera'); bg?.dragon?.destroy?.(); bg?.toggle?.remove(); bg?.remove(); bg = null; }
  // Al girar el celular o cambiar el ancho, el dragón se vuelve a acomodar (el teclado solo cambia el alto).
  let lastW = innerWidth;
  window.addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; if (bg?.dragon && !bg.dragon.is3d) { hideBg(); showBg(false); } });

  const start = (user) => {
    if (!bg?.dragon || !Yak.on() || (bg.dragon.is3d && !bg.dragon.live)) { hideBg(); return mountApp(user); }
    const box = bg; bg = null; Yak.calm(); document.body.classList.remove('d3', 'd3-espera'); Yak.markToday(); // lo quita la propia animación
    return Yak.bite(box.dragon, box, root.querySelector('.auth'), () => mountApp(user));
  };
  const mountApp = (user) => ui = mount(root, Api.store, {
    userName: user.name,
    onTheme: Tema.toggle,
    canInstall: () => !!installEvent,
    onInstall: async () => {
      const e = installEvent; installEvent = null;
      await e?.prompt();
      ui.render();
    },
    onLogout: async () => { await Api.call('POST', '/api/auth/logout'); location.reload(); },
  });

  const user = await session; await Api.ready;
  if (offline) return location.replace('/offline.html');
  if (user) return Yak.firstToday() ? Yak.opening(() => mountApp(user)) : mountApp(user);
  showBg(true);

  // Pantalla que muestra el código de recuperación una sola vez, antes de entrar a la app.
  function showRecoveryCode(user, code, recovered) {
    const [g1, g2, g3, g4] = code.split('-');
    const box = h('div', { class: 'recovery-code num', id: 'recovery-code', tabindex: '0', 'aria-label': code }, `${g1}-${g2}-`, h('wbr'), `${g3}-${g4}`);
    const copyBtn = h('button', {
      type: 'button', onclick: async () => {
        try { await navigator.clipboard.writeText(code); copyBtn.textContent = 'Copiado'; }
        catch { const r = document.createRange(); r.selectNodeContents(box); getSelection().removeAllRanges(); getSelection().addRange(r); copyBtn.textContent = 'Selecciónalo y cópialo'; }
      },
    }, 'Copiar código');
    const check = h('input', { type: 'checkbox', id: 'saved-check' });
    const go = h('button', { class: 'btn-primary', disabled: true, onclick: () => start(user) }, 'Entrar a mi cuenta');
    check.addEventListener('change', () => { go.disabled = !check.checked; });
    root.replaceChildren(h('div', { class: 'auth-wrap' }, h('main', { class: 'auth' },
      h('span', { class: 'auth-brand' }, logo(), 'Mis Finanzas'),
      h('h1', {}, recovered ? 'Contraseña cambiada' : 'Guarda tu código'),
      h('p', { class: 'auth-intro' }, recovered
        ? 'Cerramos tus otras sesiones. Tu código anterior ya no sirve; este es el nuevo.'
        : 'Si olvidas tu contraseña, con este código la recuperas. Solo lo verás esta vez.'),
      box,
      copyBtn,
      h('p', { class: 'hint' }, 'Guárdalo en tu gestor de contraseñas o en una nota segura. Sin él no hay forma de recuperar la cuenta.'),
      h('label', { class: 'check-row', for: 'saved-check' }, check, 'Ya lo guardé'),
      go)));
    Motion.auth(root.querySelector('.auth'));
    box.focus();
  }

  const afterAuth = ({ user, recoveryCode }, recovered) => (recoveryCode ? showRecoveryCode(user, recoveryCode, recovered) : start(user));

  // Cambiar de diseño sin entrar. Lo que ya escribiste se queda.
  const themeButton = (mode) => h('button', { class: 'theme-switch', type: 'button', id: 'auth-theme', onclick: () => {
    const typed = ['name', 'email', 'code', 'password'].map((id) => [id, document.getElementById(id)?.value]);
    Tema.toggle(); hideBg(); showBg(true); authScreen(mode);
    typed.forEach(([id, v]) => { const e = document.getElementById(id); if (e && v) e.value = v; });
    document.getElementById('auth-theme').focus();
  } }, icon('tema'), Yak.edo() ? 'Diseño clásico' : 'Diseño yakuza');

  function authScreen(mode) {
    const isReg = mode === 'register';
    const isRec = mode === 'recover';
    const err = h('p', { class: 'error', role: 'alert', hidden: true });
    const name = isReg ? h('input', { id: 'name', autocomplete: 'name', required: true, minlength: '2', maxlength: '60' }) : null;
    const email = h('input', { id: 'email', type: 'email', autocomplete: 'email', required: true });
    const code = isRec ? h('input', { id: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', required: true, placeholder: 'XXXXX-XXXXX-XXXXX-XXXXX', maxlength: '40' }) : null;
    const pass = h('input', { id: 'password', type: 'password', autocomplete: isReg || isRec ? 'new-password' : 'current-password', autocapitalize: 'none', spellcheck: 'false', required: true, minlength: isReg || isRec ? '10' : '1' });
    // Ojito para ver lo que se escribe. Al enviar se vuelve a ocultar.
    const eye = h('button', { class: 'eye', type: 'button', 'aria-label': 'Mostrar contraseña', 'aria-pressed': 'false', 'aria-controls': 'password', onclick: () => showPass(pass.type === 'password') }, icon('ojo'));
    const showPass = (on) => {
      const at = pass.selectionStart, focused = document.activeElement === pass;
      pass.type = on ? 'text' : 'password'; eye.setAttribute('aria-pressed', String(on));
      eye.setAttribute('aria-label', on ? 'Ocultar contraseña' : 'Mostrar contraseña'); eye.replaceChildren(icon(on ? 'ojoNo' : 'ojo')); bg?.dragon?.shy?.(on);
      if (focused && at !== null) pass.setSelectionRange(at, at);
    };
    eye.addEventListener('pointerdown', (e) => e.preventDefault()); // no quita el foco del campo ni cierra el teclado
    const submit = h('button', { class: 'btn-primary', type: 'submit' }, isReg ? 'Crear cuenta' : isRec ? 'Cambiar contraseña' : 'Entrar');
    const form = h('form', {
      onsubmit: async (e) => {
        e.preventDefault(); showPass(false); err.hidden = true; submit.disabled = true;
        try {
          const body = { email: email.value, password: pass.value, ...(isReg && { name: name.value }), ...(isRec && { code: code.value }) };
          const url = isReg ? '/api/auth/register' : isRec ? '/api/auth/recover' : '/api/auth/login';
          afterAuth(await Api.call('POST', url, body), isRec);
        } catch (ex) { err.textContent = ex.message; err.hidden = false; submit.disabled = false; }
      },
    },
      isReg ? h('div', { class: 'field' }, h('label', { for: 'name' }, 'Tu nombre'), name) : null,
      h('div', { class: 'field' }, h('label', { for: 'email' }, 'Correo'), email),
      isRec ? h('div', { class: 'field' }, h('label', { for: 'code' }, 'Código de recuperación'), code) : null,
      h('div', { class: 'field' }, h('label', { for: 'password' }, isRec ? 'Contraseña nueva' : 'Contraseña'), h('div', { class: 'pass-wrap' }, pass, eye)),
      isReg || isRec ? h('p', { class: 'hint' }, 'Mínimo 10 caracteres, con mayúscula, minúscula y número.') : null,
      err, submit);
    const intro = isReg ? 'Lleva ingresos, gastos, presupuestos y metas en un solo lugar.'
      : isRec ? 'Usa el código que guardaste al crear tu cuenta.' : 'Entra para ver cómo vas este mes.';
    root.replaceChildren(h('div', { class: `auth-wrap is-${mode}` }, h('main', { class: 'auth' },
      h('span', { class: 'auth-brand' }, logo(), 'Mis Finanzas'),
      h('h1', {}, isRec ? 'Recuperar acceso' : isReg ? 'Crea tu cuenta' : 'Hola de nuevo'),
      h('p', { class: 'auth-intro' }, intro),
      form,
      h('div', { class: 'auth-links' },
        mode === 'login' ? h('button', { class: 'btn-ghost', onclick: () => authScreen('recover') }, 'Olvidé mi contraseña') : null,
        document.documentElement.dataset.registro === 'cerrado' && !isReg && !isRec ? null : h('button', { class: 'btn-ghost', onclick: () => authScreen(isReg || isRec ? 'login' : 'register') }, isReg || isRec ? 'Volver a entrar' : 'Crear una cuenta nueva'))), themeButton(mode)));
    const card = root.querySelector('.auth'), first = isReg ? name : email, show = () => {
      const sea = document.body.classList.contains('d3-espera'); document.body.classList.remove('d3-espera'); if (!card.isConnected) return;
      if (innerWidth >= 900) first.focus({ preventScroll: true });
      if (sea) { Yak.surface(card); bg?.dragon?.watch?.(); } else Motion.auth(card);
    };
    // En la entrada con dragón, el formulario sube cuando él se acomoda. Un toque lo adelanta.
    if (document.body.classList.contains('d3-espera')) { let done = false; const once = () => { if (!done) { done = true; show(); } }; bg.dragon.enter.then(once); addEventListener('pointerdown', once, { once: true }); }
    else show();
  }
  authScreen('login');
})();
