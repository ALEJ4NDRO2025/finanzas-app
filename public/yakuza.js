/* Animaciones del tema yakuza: dragón vivo, corte de katana, cartas que golpean y sellos.
   Solo adornan: todo se guarda antes de animar, y la capa de efectos nunca recibe toques.
   Intensidad: 1 brutal, .55 media, 0 quieta (también si el celular pide reducir movimiento). */
'use strict';
const Yak = (() => {
  const TAU = Math.PI * 2, R = (a, b) => a + Math.random() * (b - a);
  const edo = () => document.documentElement.dataset.theme === 'edo';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin storage: dura hasta recargar */ } };
  const level = () => { const v = read('intensidad'); return v === null ? (reduced() ? 0 : 1) : Number(v); };
  const on = () => edo() && !!window.gsap && level() > 0;
  const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
  const el = (cls, parent, text) => { const e = document.createElement('div'); e.className = cls; if (text) e.textContent = text; parent?.append(e); return e; };

  /* ---------- Capa de efectos ---------- */
  let layer = null;
  function fx() {
    if (!layer?.isConnected) { layer = el('yk-fx', document.body); layer.setAttribute('aria-hidden', 'true'); }
    return layer;
  }

  /* ---------- Dragón: el cuerpo sigue una curva y ondula; la cabeza tiene mandíbula aparte ---------- */
  const heads = {};
  function part(n) { if (!heads[n]) { heads[n] = new Image(); heads[n].src = `/edo/cabeza-${n}.svg`; } return heads[n]; }
  function curve(p) { // puntos cada 2 px sobre una curva suave
    const raw = [];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      for (let k = 0; k < 30; k++) { const t = k / 30, f = (j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); raw.push([f(0), f(1)]); }
    }
    const o = [raw[0]]; let ac = 0;
    for (let i = 1; i < raw.length; i++) {
      let a = raw[i - 1]; const b = raw[i]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (ac + d >= 2) { const q = (2 - ac) / d; a = [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]; o.push(a); d = Math.hypot(b[0] - a[0], b[1] - a[1]); ac = 0; }
      ac += d;
    }
    return o;
  }
  // Cabeza pasada a imagen una sola vez: volver a dibujar el SVG en cada cuadro era lo más lento.
  const headCache = new Map();
  function headAt(n, px) { // px: píxeles reales por unidad de dibujo
    const src = part(n); if (!src.complete || !src.naturalWidth) return null;
    const key = `${n}@${px.toFixed(2)}`; if (headCache.has(key)) return headCache.get(key);
    const c = document.createElement('canvas'); c.width = Math.ceil(680 * px); c.height = Math.ceil(440 * px);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); headCache.set(key, c); return c;
  }

  // Un tramo del cuerpo en coordenadas propias: x a lo largo, y de lomo (-) a vientre (+).
  const LEVELS = 24;
  function paintSegment(g, w, ds, odd) {
    g.lineCap = g.lineJoin = 'round';
    const e = Math.min(1.6, w * .3); // el relleno queda un poco adentro para no tapar el filo dorado del tramo vecino
    g.fillStyle = '#1a2233'; g.fillRect(0, e - w, ds * 2, (w - e) * 2);
    g.strokeStyle = '#d9b25f'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(0, -w); g.lineTo(ds * 1.5, -w); g.moveTo(0, w); g.lineTo(ds * 1.5, w); g.stroke();
    if (w > 4) {
      g.lineWidth = .9; const r = w * .36;
      for (const s of odd ? [-.72, -.3, .12] : [-.92, -.51, -.09, .3]) {
        const y = s * w; g.fillStyle = s < -.1 ? '#28344e' : '#1a2233'; g.beginPath(); g.moveTo(-r * .3, y - r * .7);
        g.quadraticCurveTo(r, y - r * .6, r * 1.05, y); g.quadraticCurveTo(r, y + r * .6, -r * .3, y + r * .7); g.fill(); g.stroke();
      }
    }
    g.fillStyle = '#ecdfc2'; g.strokeStyle = '#07080c'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, w * .5); g.lineTo(ds, w * .5); g.quadraticCurveTo(ds * 2, w * .74, ds, w * .96); g.lineTo(0, w * .96); g.closePath(); g.fill(); g.stroke();
  }
  function paintSpine(g, w, odd) {
    const h = w * .85, q = -1; g.fillStyle = odd ? '#c01c33' : '#8a1526'; g.strokeStyle = '#07080c'; g.lineWidth = 1.2; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-w * .24, 0); g.quadraticCurveTo(Math.cos(q) * h * .5, Math.sin(q) * h * .5, Math.cos(q + .3) * h, Math.sin(q + .3) * h); g.lineTo(w * .3, 0); g.fill(); g.stroke();
  }

  function dragon(cv, W0, H0, path, W, hs, len) {
    const g = cv.getContext('2d'), P = curve(path), n = Math.round(len / (W * .25)), ds = len / n, pad = 3;
    const D = { at: 0, jaw: .05, zoom: 1, amp: 1, run: true, ox: 0, oy: 0, fast: false, visible: true, cv };
    const io = window.IntersectionObserver ? new IntersectionObserver((e) => { D.visible = e.at(-1).isIntersecting; }) : null; io?.observe(cv);
    const wd = (q) => W * (.74 + .26 * Math.min(1, q / .22)) * (1 - Math.max(0, (q - .38) / .62) ** 1.5 * .93);

    // Nitidez de la pantalla real; si el celular no alcanza, baja sola un paso antes que ir a saltos.
    let dpr = Math.min(2.5, window.devicePixelRatio || 1), seg = null, spine = null;
    function setup() {
      cv.width = Math.round(W0 * dpr); cv.height = Math.round(H0 * dpr);
      const make = (w, h, ox, oy, fn) => { const c = document.createElement('canvas'); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr); const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr); fn(x); return { c, w: c.width / dpr, h: c.height / dpr, ox, oy }; };
      seg = []; spine = [];
      for (let k = 0; k <= LEVELS; k++) {
        const w = Math.max(.6, W * k / LEVELS), r = w * .4;
        for (const odd of [0, 1]) {
          seg.push(make(Math.max(ds * 2, r * 1.1) + r + pad * 2, w * 2 + pad * 2, r + pad, w + pad, (x) => paintSegment(x, w, ds, odd)));
          spine.push(make(w * 1.2 + pad * 2, w * .95 + pad * 2, w * .24 + pad, w * .9 + pad, (x) => paintSpine(x, w, odd)));
        }
      }
    }
    setup();

    let seen = false, drawn = 0, last = 0, slow = 0, count = 0;
    function frame(now) {
      if (cv.isConnected) seen = true; else if (seen) { io?.disconnect(); return; }
      const still = level() === 0;
      const ready = ['atras', 'mandibula', 'arriba'].every((k) => part(k).complete);
      if (still && drawn && ready) { io?.disconnect(); return; } // quieta: un solo cuadro, sin gastar batería
      requestAnimationFrame(frame);
      const gap = now - last;
      if (gap < 12) return; // en pantallas de 90 o 120 Hz no hace falta dibujar más de unas 60 veces por segundo
      last = now;
      if (!D.run || !D.visible || !seen || (drawn && !D.fast && document.getElementById('app')?.inert)) return; // tapado por una hoja: no se dibuja
      if (gap < 120 && !still) { count++; if (gap > 24) slow++; if (count === 45) { if (slow > 15 && dpr > 1.5) { dpr = Math.max(1.5, dpr - .5); setup(); } count = slow = 0; } }
      draw(still ? 1.2 : now / 1000, still); if (ready) drawn = 1;
    }

    const X = new Float32Array(n + 3), Y = new Float32Array(n + 3);
    function draw(t, still) {
      const m = P.length - 2;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingQuality = 'high';
      for (let i = 0; i <= n + 2; i++) { // posición exacta entre dos puntos de la curva: sin saltitos
        const f = Math.min(m - .001, Math.max(1, D.at + i * ds / 2)), k = Math.floor(f), q = f - k, a = P[k], b = P[k + 1], c = P[k - 1], d = P[Math.min(m + 1, k + 2)];
        const tx = (b[0] - c[0]) * (1 - q) + (d[0] - a[0]) * q, ty = (b[1] - c[1]) * (1 - q) + (d[1] - a[1]) * q, l = Math.hypot(tx, ty) || 1;
        const w = Math.sin(i * .17 - t * 2.6) * W * .42 * Math.min(1, i / 12) * D.amp;
        X[i] = a[0] + (b[0] - a[0]) * q - ty / l * w; Y[i] = a[1] + (b[1] - a[1]) * q + tx / l * w;
      }
      const hx = X[0], hy = Y[0], z = D.zoom, big = z > 1.25;
      // Todo queda como: pantalla = base + zoom · (punto − cabeza)
      const bx = hx + D.ox, by = hy + D.oy, S = dpr * z;
      const place = (x, y, a, s = 1) => { const c = Math.cos(a) * S * s, e = Math.sin(a) * S * s; g.setTransform(c, e, -e, c, (bx + (x - hx) * z) * dpr, (by + (y - hy) * z) * dpr); };
      const mx = 90 / z + W * 2; // margen para no dibujar lo que cae fuera
      for (let i = n - 1; i >= 0; i--) { // de la cola a la cabeza, para que las vueltas se monten bien
        const sx = bx + (X[i] - hx) * z, sy = by + (Y[i] - hy) * z; if (sx < -mx * z || sy < -mx * z || sx > W0 + mx * z || sy > H0 + mx * z) continue;
        const p = Math.max(0, i - 1), a = Math.atan2(Y[i + 1] - Y[p], X[i + 1] - X[p]), w = wd(i / n), odd = i % 2;
        const lv = Math.min(LEVELS, Math.max(1, Math.round(w / W * LEVELS))), k = lv * 2 + odd, fit = w / (W * lv / LEVELS);
        if (i % 3 === 0 && i > 2) { // espina, con su vaivén
          const e = spine[k], u = -.9 * w; place(X[i] - Math.sin(a) * u, Y[i] + Math.cos(a) * u, a + Math.sin(t * 4 - i * .4) * .12, fit);
          if (big) paintSpine(g, w / fit, odd); else g.drawImage(e.c, -e.ox, -e.oy, e.w, e.h);
        }
        const e = seg[k]; place(X[i], Y[i], a);
        if (big) paintSegment(g, w, ds, odd); // de cerca, en trazo para que no se pixele
        else g.drawImage(e.c, -e.ox, -e.oy * fit, e.w, e.h * fit);
      }
      const ha = Math.atan2(Y[2] - Y[0], X[2] - X[0]) * .55 + Math.sin(t * 1.3) * .05 * D.amp, j = D.jaw + (still ? 0 : Math.max(0, Math.sin(t * .9)) * .05);
      place(hx, hy, ha, hs); g.translate(-92, -18);
      const px = big ? 3 : Math.min(3, hs * dpr);
      const im = (k) => { const x = headAt(k, px); if (x) g.drawImage(x, -320, -200, 680, 440); };
      const turn = (x, y, a, fn) => { g.save(); g.translate(x, y); g.rotate(a); g.translate(-x, -y); fn(); g.restore(); };
      turn(110, 0, Math.sin(t * 2.2) * .035, () => im('atras'));
      const J = (x, y) => { const c = Math.cos(-j), s = Math.sin(-j); return [62 + (x - 62) * c - (y - 22) * s, 22 + (x - 62) * s + (y - 22) * c]; };
      g.fillStyle = '#4a0c16'; g.beginPath(); g.moveTo(70, 10); g.lineTo(-100, -14); g.lineTo(...J(-92, 32)); g.lineTo(...J(-20, 50)); g.lineTo(...J(80, 55)); g.fill();
      turn(62, 22, -j, () => im('mandibula')); turn(62, 10, j * .28, () => im('arriba'));
    }
    // La versión grande de la cabeza (el mordisco) se prepara en un rato libre, no a mitad del golpe.
    if (W0 >= innerWidth * .95 && H0 > 500) { const warm = () => ['atras', 'mandibula', 'arriba'].forEach((k) => headAt(k, 3)); setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(warm, { timeout: 600 }) : warm()), 250); }
    requestAnimationFrame(frame);
    return D;
  }

  /* ---------- Láminas ---------- */
  // Franja del Resumen.
  function banner(box) {
    const cv = document.createElement('canvas'); box.append(cv); el('yk-waves', box);
    requestAnimationFrame(() => {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      const s = Math.min(1.5, w / 390, h / 118);
      dragon(cv, w, h, [[112, 62], [165, 68], [215, 96], [262, 86], [300, 42], [350, 34], [400, 70], [460, 64], [520, 36], [640, 56], [800, 56], [1100, 56], [1500, 56]].map(([x, y]) => [x * s, h - (118 - y) * s]), 16 * s, .34 * s, Math.max(560, w / s + 40) * s);
    });
  }
  // Pantalla completa (entrada). Vertical: anclado abajo. Ancha: el dragón ocupa la derecha.
  function full(box) {
    const w = innerWidth, h = innerHeight, cv = document.createElement('canvas'); box.append(cv); el('yk-waves', box);
    if (w >= 900) {
      const s = Math.max(w / 1600, h / 900), ox = (w - 1600 * s) / 2, oy = h - 900 * s;
      return dragon(cv, w, h, [[1010, 372], [1110, 400], [1215, 505], [1170, 660], [1010, 700], [900, 800], [1040, 900], [1240, 850], [1400, 720], [1440, 520], [1360, 360], [1420, 200], [1580, 160], [1750, 220], [2200, 240], [3400, 240]].map(([x, y]) => [x * s + ox, y * s + oy]), 60 * s, 1.28 * s, 2150 * s);
    }
    const s = Math.min(1.5, w / 390), ox = (w - 390 * s) / 2;
    return dragon(cv, w, h, [[150, 640], [212, 650], [272, 700], [262, 770], [190, 800], [210, 850], [300, 820], [378, 730], [370, 630], [330, 540], [300, 440], [420, 340], [620, 320], [900, 330], [1300, 340]].map(([x, y]) => [x * s + ox, h - (780 - y) * s]), 29 * s, .68 * s, 1000 * s);
  }

  /* ---------- Partículas: existen solo mientras hay algo cayendo ---------- */
  let S = [], raf = 0, pc = null;
  function particles(list) {
    if (!pc?.isConnected) { pc = document.createElement('canvas'); pc.className = 'yk-parts'; fx().append(pc); }
    const k = Math.min(2, window.devicePixelRatio || 1); S.push(...list);
    if (!raf) { pc.width = innerWidth * k; pc.height = innerHeight * k; pc.getContext('2d').scale(k, k); }
    if (raf) return;
    let last = performance.now(); const c = pc.getContext('2d');
    const step = (now) => {
      const d = Math.min(.04, (now - last) / 1000); last = now; c.clearRect(0, 0, innerWidth, innerHeight);
      S = S.filter((s) => {
        s.x += s.vx * d; s.y += s.vy * d; s.vy += s.g * d; s.a -= d * s.f; c.globalAlpha = Math.max(0, Math.min(1, s.a * 2));
        if (s.coin) {
          s.w += s.vw * d; c.save(); c.translate(s.x, s.y); c.rotate(s.w); c.scale(Math.cos(s.w * 2.2), 1); c.fillStyle = '#d9b25f'; c.beginPath(); c.ellipse(0, 0, 8, 13, 0, 0, TAU); c.fill();
          c.strokeStyle = '#7a5a1c'; c.lineWidth = 1.5; for (const y of [-6, 0, 6]) { c.beginPath(); c.moveTo(-4, y); c.lineTo(4, y); c.stroke(); } c.restore();
        } else { c.strokeStyle = s.c; c.lineWidth = s.r; c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - s.vx * .035, s.y - s.vy * .035); c.stroke(); }
        return s.a > 0 && s.y < innerHeight + 40;
      });
      if (S.length) raf = requestAnimationFrame(step); else { raf = 0; pc.remove(); }
    };
    raf = requestAnimationFrame(step);
  }
  const sparks = (x, y, n, cs = ['#d9b25f', '#fff', '#e3243f']) => particles(Array.from({ length: Math.round(n * level()) }, (_, i) => { const a = R(0, TAU), v = R(120, 620); return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 700, f: R(1.3, 2.4), a: 1, r: R(1, 3), c: cs[i % cs.length] }; }));
  const coins = () => particles(Array.from({ length: Math.round(36 * level()) }, () => ({ coin: true, x: R(10, innerWidth - 10), y: R(-260, -10), vx: R(-20, 20), vy: R(160, 360), g: 520, f: .42, a: 1, w: R(0, 6), vw: R(-5, 5) })));

  /* ---------- Golpes ---------- */
  function shake(p = 1) { // se sacude el contenido, no la barra de abajo
    const m = document.querySelector('#app .main'), k = p * level(); if (!m) return;
    gsap.fromTo(m, { x: -11 * k, y: 7 * k, rotation: -.7 * k }, { x: 0, y: 0, rotation: 0, duration: .5, ease: 'elastic.out(1.4,.16)', clearProps: 'transform' });
  }
  function flash(c, o) { const f = el('yk-flash', fx()); f.style.backgroundColor = c; gsap.fromTo(f, { opacity: o * level() }, { opacity: 0, duration: .32, ease: 'power2.out', onComplete: () => f.remove() }); }
  const NS = 'http://www.w3.org/2000/svg';
  const sv = (t, at, kids = []) => { const e = document.createElementNS(NS, t); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; };
  function ink(x, y, s, c) {
    let d = ''; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, r = i % 2 ? R(24, 36) : R(46, 92); d += (i ? `Q${Math.cos(a - .12) * 30} ${Math.sin(a - .12) * 30} ` : 'M') + `${Math.cos(a) * r} ${Math.sin(a) * r}`; }
    const e = el('yk-ink', fx()); e.style.left = `${x - 150}px`; e.style.top = `${y - 150}px`;
    e.append(sv('svg', { viewBox: '-100 -100 200 200' }, [sv('path', { d: `${d}Z`, fill: c }), ...Array.from({ length: 14 }, () => { const a = R(0, TAU), r = R(62, 96); return sv('circle', { cx: Math.cos(a) * r, cy: Math.sin(a) * r, r: R(1, 5), fill: c }); })]));
    gsap.fromTo(e, { scale: .1, rotation: R(-60, 60) }, { scale: s, duration: .18, ease: 'power4.out' });
    return e;
  }
  async function stamp(ch, cls = '') {
    const st = el(`yk-stamp ${cls}`, fx(), ch); gsap.fromTo(st, { scale: 4, opacity: 0 }, { scale: 1, opacity: 1, duration: .2, ease: 'power4.in' });
    await wait(.2); return st;
  }
  const vanish = (list, d = .25) => gsap.to(list, { opacity: 0, duration: d, onComplete: () => list.forEach((e) => e.remove()) });

  /* ---------- Llegada a una sección ---------- */
  function arrive(view) {
    const q = (s) => [...view.querySelectorAll(s)], main = view.closest('.main'), from = (t, a, b) => t.length && gsap.from(t, { ...a, ...b });
    const seal = main.querySelector('.seal');
    if (seal) gsap.from(seal, { scale: 3, rotation: 40, opacity: 0, duration: .26, delay: .1, ease: 'power4.in', clearProps: 'all' });
    const blocks = [...view.children].flatMap((c) => (c.classList.contains('budgets') ? [...c.children] : [c]));
    from(blocks, { x: (i) => (i % 2 ? 150 : -150), opacity: 0 }, { duration: .38, stagger: .05, delay: .06, ease: 'power4.out', clearProps: 'transform,opacity' });
    from(q('.tx-row, .rec-row').slice(0, 12), { x: 60, opacity: 0 }, { duration: .3, stagger: .03, delay: .22, ease: 'power4.out', clearProps: 'transform,opacity' });
    from(q('.meter > span, .flowbar > span'), { scaleX: 0, transformOrigin: '0% 50%' }, { duration: .6, stagger: .02, delay: .3, ease: 'expo.out' });
    from(q('.chart .bar'), { scaleY: 0, transformOrigin: '50% 100%' }, { duration: .5, stagger: .025, delay: .3, ease: 'back.out(1.6)' });
    from(q('.wk-bar > span'), { scaleY: 0, transformOrigin: '50% 100%' }, { duration: .5, stagger: .02, delay: .3, ease: 'expo.out' });
    const num = view.querySelector('.hero-num'); // la cifra cae una vez y se queda quieta
    if (num) gsap.from(num, { scale: 3, opacity: 0, transformOrigin: '0% 60%', duration: .22, delay: .3, ease: 'power4.in', clearProps: 'all', onComplete: () => { const b = num.getBoundingClientRect(); shake(.9); sparks(b.left + 130, b.top + b.height / 2, 24); } });
  }

  /* ---------- Corte de katana ---------- */
  let old = null;
  function capture(root) { // foto de la sección que se va, partida en dos mitades
    if (!on()) return;
    const app = root.querySelector('.app'); if (!app) return;
    old?.forEach((h) => h.remove());
    const src = app.querySelectorAll('canvas'), y = scrollY;
    old = [0, 1].map((i) => {
      const half = el(`yk-half yk-half-${i}`), c = app.cloneNode(true); half.inert = true;
      c.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
      c.querySelectorAll('canvas').forEach((v, k) => { if (src[k].width) v.getContext('2d').drawImage(src[k], 0, 0); });
      c.style.position = 'absolute'; c.style.top = `${-y}px`; c.style.left = '0'; c.style.width = '100%';
      const rail = c.querySelector('.rail'); if (rail && innerWidth >= 900) rail.style.transform = `translateY(${y}px)`;
      half.append(c); return half;
    });
  }
  async function cut() {
    const h = old; old = null; if (!h || !on()) return;
    fx().append(...h); const bl = el('yk-blade', fx()), W = innerWidth, H = innerHeight;
    gsap.set(bl, { rotation: -Math.atan2(H * .31, W) * 180 / Math.PI });
    gsap.fromTo(bl, { scaleX: 0 }, { scaleX: 1, duration: .1, ease: 'power4.in' });
    await wait(.11); flash('#fff', .5); sparks(W / 2, H / 2, 26); await wait(.05);
    gsap.to(bl, { opacity: 0, scaleY: 7, duration: .22, onComplete: () => bl.remove() });
    gsap.to(h[0], { x: -W * .22, y: -H * .62, rotation: -8, duration: .42, ease: 'power3.in' });
    gsap.to(h[1], { x: W * .22, y: H * .66, rotation: 7, duration: .42, ease: 'power3.in', onComplete: () => h.forEach((x) => x.remove()) });
  }

  /* ---------- Movimiento nuevo: la carta golpea y vuela a su lugar ---------- */
  async function deal(card, income) {
    if (!on()) return;
    const cx = innerWidth / 2, cy = innerHeight * .42, sh = el('yk-shade', fx());
    gsap.fromTo(sh, { opacity: 0 }, { opacity: .6, duration: .12 });
    const c = el('yk-card', fx()); c.append(card);
    gsap.fromTo(c, { y: -innerHeight * .75, x: 120, rotation: 210, scale: 1.9 }, { y: 0, x: 0, rotation: -7, scale: 1, duration: .3, ease: 'power4.in' });
    await wait(.3); shake(1.2); sparks(cx, cy, 44); const k = ink(cx, cy, 1.25, income ? '#d9b25f' : '#b3182d'); fx().insertBefore(k, c); if (income) coins();
    await wait(.36); vanish([k, sh]);
    const seen = (e) => { const b = e?.getBoundingClientRect(); return b && b.width && b.top > 0 && b.top < innerHeight - 90 ? b : null; };
    const b = seen(document.querySelector('.tx-list .avatar')) || seen(document.querySelector('.hero-num')) || document.querySelector('.tab-movimientos')?.getBoundingClientRect();
    gsap.to(c, { ...(b && { x: b.left + Math.min(b.width, 60) / 2 - cx, y: b.top + b.height / 2 - cy }), scale: .2, rotation: 0, duration: .3, ease: 'power3.in', onComplete: () => c.remove() });
    await wait(.3); const num = document.querySelector('.hero-num');
    if (num) gsap.fromTo(num, { scale: 1.14, transformOrigin: '0% 60%' }, { scale: 1, duration: .5, ease: 'elastic.out(1,.4)', clearProps: 'transform' });
  }

  /* ---------- Límite pasado: la pantalla se agrieta ---------- */
  async function broken() {
    if (!on()) return;
    const W = innerWidth, H = innerHeight, x0 = W * .7, y0 = H * .33;
    const cr = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'yk-crack' }, Array.from({ length: 14 }, () => {
      let x = x0, y = y0, a = R(0, TAU), d = `M${x} ${y}`; const u = Math.max(W, H) / 780;
      for (let i = 0; i < 8; i++) { a += R(-.5, .5); x += Math.cos(a) * R(26, 72) * u; y += Math.sin(a) * R(26, 72) * u; d += `L${x} ${y}`; }
      return sv('path', { d, fill: 'none', stroke: '#e3243f', 'stroke-width': R(1.5, 4), pathLength: 1, 'stroke-dasharray': 1 });
    }));
    fx().append(cr); gsap.fromTo(cr.children, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .22, ease: 'power2.out' });
    await wait(.2); const st = await stamp('破'); shake(1.7); flash('#e3243f', .75); sparks(W / 2, H * .42, 50); await wait(.8); vanish([st, cr]);
  }

  /* ---------- Meta cumplida: el dragón cruza y sella ---------- */
  async function goal(after) {
    if (!on()) return after?.();
    const W = innerWidth, H = innerHeight, s = Math.min(1.7, Math.max(W / 390, H / 780)), sh = el('yk-shade', fx()), cv = document.createElement('canvas'); cv.className = 'yk-parts'; fx().append(cv);
    gsap.fromTo(sh, { opacity: 0 }, { opacity: .72, duration: .2 });
    const D = dragon(cv, W, H, [[-420, 250], [-200, 330], [0, 470], [140, 520], [260, 440], [330, 320], [460, 300], [600, 420], [760, 470], [950, 380], [1200, 300], [1500, 300], [2600, 300]].map(([x, y]) => [x * s, y * H / 780]), 34 * s, .72 * s, 900 * s);
    D.fast = true; D.amp = 1.5; gsap.fromTo(D, { at: (W + 420 * s + 330 * s) / 2 }, { at: 0, duration: 2, ease: 'power1.inOut' }); gsap.to(D, { jaw: .5, duration: .3, delay: .7, yoyo: true, repeat: 1 });
    await wait(1); const st = await stamp('済', 'gold'); shake(1.3); coins(); sparks(W / 2, H * .42, 50, ['#d9b25f', '#fff']); await wait(1.1); vanish([st, cv, sh], .3); await wait(.2); after?.();
  }

  /* ---------- Entrada: el dragón se come la pantalla. Debajo, la app ya está cargando ---------- */
  async function bite(D, box, card, start) {
    if (D.is3d) {
      box.classList.add('yk-over');
      if (card) gsap.to(card, { y: 60, rotation: 5, scale: .9, opacity: 0, duration: .28, delay: .08, ease: 'power3.in' });
      const hit = D.bite(); await wait(.34); start(); await hit;
      flash('#e3243f', 1); D.destroy(); box.remove(); shake(1.5); sparks(innerWidth / 2, innerHeight * .4, 60); return;
    }
    D.fast = true; box.classList.add('yk-over');
    gsap.to(D, { jaw: .18, ox: 34, oy: 16, duration: .3, ease: 'power2.out' });
    if (card) gsap.to(card, { y: -60, rotation: -7, scale: .9, opacity: 0, duration: .28, delay: .12, ease: 'power3.in' });
    await wait(.38); start();
    const big = innerWidth >= 900;
    gsap.to(D, { jaw: .72, zoom: big ? 3.6 : 5.2, ox: innerWidth * (big ? .1 : .48), oy: -innerHeight * (big ? .02 : .24), duration: .42, ease: 'power4.in' });
    await wait(.42); flash('#e3243f', 1); D.run = false; box.remove(); shake(1.5); sparks(innerWidth / 2, innerHeight * .4, 60);
  }
  /* ---------- El formulario sale del mar, detrás del dragón ---------- */
  function drops(x, y, n, up) {
    for (let i = 0; i < n; i++) {
      const d = el('yk-drop', fx()), s = 6 + Math.random() * 13, a = (Math.random() - .5) * 2.1, v = up * (.45 + Math.random() * .75);
      Object.assign(d.style, { width: `${s}px`, height: `${s * 1.35}px` }); d.classList.toggle('gold', i % 5 === 0);
      const x0 = x + (Math.random() - .5) * Math.min(innerWidth * .8, 380), t = .75 + Math.random() * .45;
      gsap.fromTo(d, { x: x0, y, scale: .4, rotation: a * 40 }, { x: x0 + Math.sin(a) * v * .55, scale: 1, rotation: -a * 40, duration: t, ease: 'none' });
      gsap.to(d, { y: y - v, duration: t * .45, ease: 'power2.out' }); gsap.to(d, { y: innerHeight + 30, duration: t * .55, delay: t * .45, ease: 'power2.in', onComplete: () => d.remove() });
    }
  }
  function surface(card) {
    document.querySelector('.yk-sea')?.remove();
    const sea = el('yk-sea', document.body), r = card.getBoundingClientRect(), H = innerHeight, x = r.left + r.width / 2, wrap = card.parentElement;
    sea.setAttribute('aria-hidden', 'true'); el('yk-waves', sea); wrap.classList.add('yk-under');
    return gsap.timeline({ onComplete: () => { wrap.classList.remove('yk-under'); gsap.set(card, { clearProps: 'transform' }); } })
      .set(card, { y: H - r.top + 30, rotation: -5, transformOrigin: '50% 100%' })
      .fromTo(sea, { y: 0 }, { y: -46, duration: .34, ease: 'sine.inOut' }, 0)                     // el mar se hincha
      .add(() => { drops(x, H - 110, 26, 300); shake(.5); }, .30)
      .to(card, { y: -26, rotation: 1.6, duration: .72, ease: 'power3.out' }, .28)                 // sale con impulso
      .add(() => drops(x, H - 90, 14, 170), .52)
      .to(sea, { y: 14, duration: .5, ease: 'sine.inOut' }, .42)
      .to(card, { y: 5, rotation: -.5, duration: .36, ease: 'sine.inOut' }, 1.0).to(card, { y: 0, rotation: 0, duration: .34, ease: 'sine.inOut' }, 1.36) // y flota hasta quedarse quieto
      .to(sea, { y: () => sea.offsetHeight - 26, duration: .75, ease: 'sine.inOut' }, .92);       // el agua baja y queda en el borde
  }
  const calm = () => document.querySelector('.yk-sea')?.remove();
  // Con la sesión abierta, la entrada sale solo la primera vez del día.
  const today = () => new Date().toLocaleDateString('en-CA');
  const firstToday = () => on() && read('entrada') !== today();
  async function opening(start) {
    save('entrada', today()); const box = el('yk-open', document.body); box.setAttribute('aria-hidden', 'true');
    if (Dragon3D.supported()) {
      const D3 = Dragon3D.mount(box, { open: true }), ok = await Promise.race([D3.ready, wait(1.1)]);
      if (ok === true) { await wait(.55); return bite(D3, box, null, start); }
      D3.destroy(); box.classList.remove('d3-bg'); box.replaceChildren(); // aún no ha bajado: hoy sale el 2D y mañana ya estará guardado
    }
    await Promise.race([Promise.all(['atras', 'mandibula', 'arriba'].map((n) => part(n).decode?.().catch(() => {}))), wait(.8)]);
    const D = full(box); await wait(.35); return bite(D, box, null, start);
  }
  // El dragón llega nadando a la pantalla de acceso y ruge.
  async function swimIn(D) {
    if (!on()) return;
    D.fast = true; gsap.fromTo(D, { at: innerWidth >= 900 ? 900 : 430, amp: 2.2 }, { at: 0, amp: 1, duration: 1.6, ease: 'power3.out' });
    await wait(1.2); gsap.to(D, { jaw: .5, duration: .16, yoyo: true, repeat: 1, repeatDelay: .28, onComplete: () => { D.fast = false; } });
  }

  if (edo()) ['atras', 'mandibula', 'arriba'].forEach(part);
  return { on, edo, level, setLevel: (v) => save('intensidad', v), banner, full, swimIn, surface, calm, bite, opening, firstToday, markToday: () => save('entrada', today()), capture, cut, arrive, deal, broken, goal };
})();
