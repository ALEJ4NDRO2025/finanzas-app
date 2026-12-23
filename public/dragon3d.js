/* Dragón 3D en vivo de la entrada (WebGL, sin librerías). El modelo sale de tools/blender/vivo.
   Sale del mar al abrir, sigue el dedo con la cabeza y los ojos, echa fuego al rugir y muerde al iniciar sesión.
   Si el celular no puede con él, avisa con onFail y la entrada vuelve al dragón 2D. */
'use strict';
const Dragon3D = (() => {
  const URL_ = '/edo/dragon3d-1.bin', VBYTES = 4003584, N = 891642, N0 = 673242, LIGHT = [-0.5174497365951538, -0.49969542026519775, 0.6946583986282349];
  const VS = `attribute vec4 p;attribute vec4 n;attribute vec4 c;attribute vec4 u;attribute vec2 q;
uniform mat4 VP;uniform mat3 R;uniform vec3 tr;uniform float t,jw,li,ho,am;uniform mat3 E;uniform vec3 VD;varying vec3 vN;varying vec4 vC;
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
void main(){vec3 P=p.xyz*5.5,N=n.xyz;float k=floor(p.w*32767.+.5),w=n.w;
const vec3 JP=vec3(.55,0.,-.05);const vec3 PIV=vec3(1.75,.03,.12);
if(k==1.){mat3 J=ry(-jw);P=J*(P-JP)+JP;N=J*N;}
else if(k>1.){float sd=(k==2.||k==4.)?1.:-1.;vec3 C=vec3(-.065,sd*.395,.44);mat3 M=k<4.?E:rx(-sd*1.36*li);P=M*(P-C)+C;N=M*N;}
if(w>0.){float ph=p.x*5.5*1.9+p.y*5.5*1.3;P+=vec3(.25*cos(ph-t),.8*sin(ph*1.1-t+.8),sin(ph-t)+.35*sin(ph*2.1-2.*t))*.17*am*pow(w,1.5);}
vec3 H=R*(P-PIV)+PIV+tr,HN=R*N;
if(q.x>=0.){float i=q.x*229.;float g=smoothstep(8.,95.,i),b=1.-smoothstep(0.,80.,i);
P=mix(P,H,b)+g*am*(u.xyz*.17*sin(6.2832*i/105.-t)+VD*.12*cos(6.2832*i/130.-t));N=mix(N,HN,b);}else{P=H;N=HN;}
N=normalize(N);vN=N;vC=c;vec4 o=VP*vec4(P,1.);
if(ho>0.){vec4 e=VP*vec4(P+N*.02,1.);o=e;}gl_Position=o;}`;
  const FS = `precision highp float;varying vec3 vN;varying vec4 vC;uniform vec3 L,V;uniform float ho;
void main(){if(ho>0.){gl_FragColor=vec4(.02,.024,.04,1.);return;}
vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;float d=dot(N,L)-.26+(vC.a-.62)*.75;float s=smoothstep(-.03,.03,d);
float sp=smoothstep(.955,.965,dot(reflect(-L,N),V))*s;
vec3 c=vC.rgb*mix(.56,1.04,s);c+=sp*vec3(.22,.19,.13);gl_FragColor=vec4(c,1.);}`;
  // Fuego: bocanadas planas con borde de tinta, como en un grabado.
  const FV = `attribute vec4 f;uniform mat4 VP;uniform float sz;varying float k;void main(){gl_Position=VP*vec4(f.xyz,1.);k=fract(f.w);gl_PointSize=min(320.,sz*(.07+.29*sqrt(k))*(1.-smoothstep(.45,1.,k))*(.6+.7*fract(f.x*37.))/gl_Position.w);}`;
  const FF = `precision mediump float;varying float k;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;vec3 c=k<.22?vec3(1.,.93,.70):k<.45?vec3(.96,.74,.30):k<.70?vec3(.89,.25,.22):vec3(.48,.07,.12);if(d>.43)c*=.35;gl_FragColor=vec4(c,1.);}`;
  const PV = `attribute vec4 s;uniform mat4 VP;uniform float t,dp;varying float a;varying float k;void main(){float q=fract(t*s.w+s.z);vec3 P=vec3(.1+s.x*.78+.35*sin(6.28*(q+s.z)),-s.x*.62+s.y,-5.6+q*9.6);gl_Position=VP*vec4(P,1.);a=sin(q*3.14);k=s.z;gl_PointSize=dp*(1.5+4.*fract(s.z*7.3))*a;}`;
  const PF = `precision mediump float;varying float a;varying float k;void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(fract(k*3.7)>.3?vec3(1.,.81,.38):vec3(.89,.21,.3),1.);}`;

  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin storage */ } };
  let can = null;
  // Se intenta solo si el navegador puede, no hay ahorro de datos y en este celular no falló antes.
  function supported() {
    if (can !== null) return can;
    if (read('sin-3d') || navigator.connection?.saveData || !window.DecompressionStream || !window.WebGLRenderingContext) return can = false;
    return can = true;
  }
  let data = null;
  function load() {
    return data ??= fetch(URL_).then((r) => { if (!r.ok) throw Error(`dragón ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
      .catch((e) => { data = null; throw e; });
  }

  // Matemática mínima (matrices por columnas)
  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const mul = (a, b, n) => { const o = new Float32Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) o[i * n + j] += a[k * n + j] * b[i * n + k]; return o; };
  const m3 = (a, b) => mul(a, b, 3);
  const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
  const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
  const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const step = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  // Cámara fija. Todo se acomoda moviendo y escalando su plano de imagen, así la foto de espera y el 3D calzan exacto.
  const CAM = [-6.6, -8.2, .6], F = unit(sub([.12, -.13, -.85], CAM)), R = unit(cross(F, [0, 0, 1])), U = cross(R, F);
  const VIEW = [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, -dot(R, CAM), -dot(U, CAM), dot(F, CAM), 1];
  const plane = (p) => { const q = sub(p, CAM), z = dot(q, F); return [dot(q, R) / z, dot(q, U) / z]; };
  const HEAD = plane([-.2, 0, .4]), POSTER = { x: -.62, y: .42, w: .98, h: 1.04 }; // zona del plano que cubre la foto

  /* box: contenedor fijo · open: la usa la entrada diaria (sin formulario) · onFail: volver al 2D */
  function mount(box, { onFail, open = false, intro = false } = {}) {
    const wide = innerWidth >= 900, lively = wide ? 1 : 1.55; // en teléfono todo se mueve más
    const el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; box.append(e); return e; };
    box.classList.add('d3-bg');
    const moon = el('div', 'd3-moon'), img = el('img', 'd3-foto'), cv = el('canvas', 'd3-cv'); el('div', 'yk-waves');
    img.alt = '';
    // En la entrada no hay foto: quedan la luna y el mar en calma hasta que él sale, siempre desde abajo.
    if (intro) img.remove(); else img.src = '/edo/dragon3d-foto-1.webp';
    let entered; const enter = new Promise((ok) => { entered = ok; }); const tardy = setTimeout(entered, intro ? 3500 : 0); // con internet muy lento, el formulario no lo espera más
    let w = 0, h = 0, S = 0, cx = 0, cy = 0, dpr = Math.min(2, devicePixelRatio || 1), VP = null, gl = null, dead = false, raf = 0;
    function place() {
      w = innerWidth; h = innerHeight; const wide = w >= 900, room = open ? h * .7 : Math.max(290, h - 408); // en teléfono, lo que deja libre el formulario
      S = wide ? Math.min(h * .98, w * .72) : Math.min(w * 1.85, room * 1.9);
      const hx = wide ? w * .66 : w * .44, hy = wide ? h * .36 : room * .5; // dónde queda la cabeza
      cx = hx - HEAD[0] * S; cy = hy + HEAD[1] * S;
      const css = (e, x, y, ww, hh) => Object.assign(e.style, { left: `${x}px`, top: `${y}px`, width: `${ww}px`, height: `${hh}px` });
      const r = .222 * S; css(moon, hx + r * .42 - r, hy - r * .18 - r, 2 * r, 2 * r);
      css(img, cx + POSTER.x * S, cy - POSTER.y * S, POSTER.w * S, POSTER.h * S); css(cv, 0, 0, w, h);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      const n = .5, f = 60; VP = mul([2 * S / w, 0, 0, 0, 0, 2 * S / h, 0, 0, 1 - 2 * cx / w, 2 * cy / h - 1, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0], VIEW, 4);
    }
    place();

    // ----- estado de la animación -----
    let ptr = null, lastP = -1e9, roarAt = 1e9, biteAt = 1e9, T = 0, last = 0, yaw = 0, pit = 0, ey = 0, ep = 0, jaw = -.07, blinkAt = 1e9, nextBlink = 2.5, onBite = null, rise = false, next = 7, peek = 0, shy = 0, shyTo = 0, gaze = 0, frames = 0, since = 0, slow = 0, awful = 0;
    const move = (e) => { ptr = [(e.clientX - (cx + HEAD[0] * S)) / w, ((cy - HEAD[1] * S) - e.clientY) / h]; lastP = T; };
    const down = (e) => { move(e); if (!e.target.closest('.auth, button, a')) roarAt = T; };
    // Al escribir, mira el formulario.
    const focus = (e) => { if (e.target.matches?.('.auth input')) { ptr = wide ? [-.5, -.1] : [-.05, -.34]; lastP = T; } };
    addEventListener('focusin', focus); addEventListener('input', focus);
    let lastW = innerWidth;
    const resize = () => { if (innerWidth === lastW) return; lastW = innerWidth; place(); }; // el teclado solo cambia el alto
    addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', down, { passive: true }); addEventListener('resize', resize);
    function destroy() {
      if (dead) return; dead = true; cancelAnimationFrame(raf); removeEventListener('pointermove', move); removeEventListener('pointerdown', down); removeEventListener('resize', resize); removeEventListener('focusin', focus); removeEventListener('input', focus); clearTimeout(tardy); entered();
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    }
    const fail = (forever) => { if (dead) return; if (forever) save('sin-3d', '1'); can = false; destroy(); if (onBite) { const f = onBite; onBite = null; f(); } else onFail?.(); };

    const ready = load().then((buf) => {
      if (dead) return false;
      gl = cv.getContext('webgl', { antialias: true, alpha: true, failIfMajorPerformanceCaveat: true, powerPreference: 'high-performance' });
      if (!gl?.getExtension('OES_element_index_uint')) { save('sin-3d', '1'); throw Error('sin WebGL'); }
      cv.addEventListener('webglcontextlost', () => fail(false));
      const prog = (v, f) => {
        const P = gl.createProgram(), u = {};
        for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(P, x); }
        gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P));
        for (let i = 0; i < gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); i++) { const x = gl.getActiveUniform(P, i).name; u[x] = gl.getUniformLocation(P, x); }
        return { P, u };
      };
      const A = prog(VS, FS), B = prog(PV, PF), C = prog(FV, FF), buffer = (t, d) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
      const bv = buffer(gl.ARRAY_BUFFER, new Uint8Array(buf, 0, VBYTES)), bi = buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(buf, VBYTES));
      const NS = 30, sp = new Float32Array(NS * 4); for (let i = 0; i < NS; i++) sp.set([Math.random() * 6.8 - 3.4, Math.random() * 6 - 2.5, Math.random(), .05 + .09 * Math.random()], i * 4);
      const bs = buffer(gl.ARRAY_BUFFER, sp);
      const NF = 200, fire = Array.from({ length: NF }, () => ({ k: 2 })), fa = new Float32Array(NF * 4), bf = buffer(gl.ARRAY_BUFFER, fa), af = gl.getAttribLocation(C.P, 'f'); let ember = 0;
      const layout = [['p', 4, gl.SHORT, 0], ['n', 4, gl.BYTE, 8], ['c', 4, gl.UNSIGNED_BYTE, 12], ['u', 4, gl.BYTE, 16], ['q', 2, gl.SHORT, 20]].map(([k, ...r]) => [gl.getAttribLocation(A.P, k), ...r]);
      const as = gl.getAttribLocation(B.P, 's'), light = unit(LIGHT), VD = unit([.62, .77, -.12]), back = F.map((x) => -x), toCam = unit(sub(CAM, [-.3, 0, .1]));
      gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);

      function draw(now) {
        if (dead) return; raf = requestAnimationFrame(draw); if (document.hidden) { last = 0; return; }
        const real = last ? (now - last) / 1000 : 0, dt = Math.min(.05, real); last = now; T += dt;
        // Si va lento baja la nitidez; si ni así, vuelve al dragón 2D y lo recuerda.
        frames++; since += real;
        if (since > .8) {
          const fps = frames / since; frames = 0; since = 0; slow = fps < 42 ? slow + 1 : 0; awful = fps < 20 && dpr <= 1.01 ? awful + 1 : 0;
          if (slow >= 2 && dpr > 1 && biteAt > T) { dpr = Math.max(1, dpr - .4); place(); slow = 0; }
          if (awful >= 3 && biteAt > T) return fail(true);
        }
        // Entrada: sale del mar de frente, ruge con fuego y se acomoda en su sitio.
        if (!draw.ok) { rise = intro; T = 0; if (rise) { yaw = .72; roarAt = .55; } else if (!open) roarAt = .5; }
        const up = rise ? 1 - (1 - clamp(T / .8, 0, 1)) ** 3 : 1, near = rise ? 1 - step(1.35, 2.15, T) : 0;
        if (rise && T > 1.75) entered();
        // Solo, no se queda quieto: vigila a los lados y cada tanto se acerca y ruge.
        if (T > next && biteAt > T) { roarAt = T; peek = T; next = T + 6 + Math.random() * 4; }
        const pk = T - peek, face = peek && pk < 1.9 ? step(0, .3, pk) * (1 - step(1.4, 1.9, pk)) : 0;
        let ty = .24 + .40 * lively * .65 * Math.sin(T * .75), tp = .10 * lively * Math.sin(T * 1.05), tey = .2 * Math.sin(T * .75 + .5), tep = 0;
        if (open) ty = .1; if (face) { ty += (.70 - ty) * face; tp *= 1 - face; }
        if (ptr && T - lastP < 4) { const [dx, dy] = ptr; ty = clamp(.30 + dx * 1.5, -.22, .85); next = Math.max(next, T + 3); tp = clamp(dy * 1.1, -.42, .40); tey = clamp(dx * .9, -.32, .32); tep = clamp(dy * .8, -.25, .25); }
        shy += (shyTo - shy) * (1 - Math.exp(-dt * 16));
        const rt = T - roarAt, roar = rt >= 0 && rt < 1.5 ? step(0, .18, rt) * (1 - step(.95, 1.5, rt)) : 0;
        const bt = T - biteAt, on = bt >= 0, lunge = on ? step(.26, .64, bt) ** 1.6 : 0, windup = on ? step(0, .24, bt) * (1 - step(.24, .5, bt)) : 0, open_ = on ? step(.05, .4, bt) * (1 - step(.60, .69, bt)) : 0;
        if (on || (rise && T < 1.35)) { ty = .72; tp = .02; }
        const k = 1 - Math.exp(-dt * (on ? 14 : 6)), ke = 1 - Math.exp(-dt * 14); yaw += (ty - yaw) * k; pit += (tp - pit) * k; ey += (tey - ey) * ke; ep += (tep - ep) * ke;
        jaw += (.05 * Math.sin(T * 1.5 + .6) - .10 + roar * .44 + open_ * .42 - (on && bt > .6 ? .22 : 0) - jaw) * (1 - Math.exp(-dt * 26));
        if (T > nextBlink) { blinkAt = T; nextBlink = T + 2.2 + Math.random() * 3.5; }
        const b = T - blinkAt, lid = b >= 0 && b < .24 ? Math.sin(b / .24 * Math.PI) : 0, sh = roar * Math.sin(T * 62) * .016;
        const RM = m3(rz(yaw + .05 * Math.sin(T * 1.1) + sh), m3(ry(pit + roar * .13 + open_ * .06), rx(.05 * Math.sin(T * .9 + 2) + sh)));
        // El golpe va al centro de la pantalla, esté donde esté el dragón.
        const L = Math.max(lunge, near * (wide ? .28 : .42)), go = L * 6.6 - windup * .5 + roar * .4 * lively + face * 1.1, z = 10.5 - L * 6.6, mx = L * ((w / 2 - cx) / S * (z - 1) - 1), my = L * ((cy - h * .42) / S * (z - 1) - .45) - (1 - up) * 6.5;
        const tr = [.09 * lively * Math.sin(T + .5) + toCam[0] * go + R[0] * mx + U[0] * my, .05 * lively * Math.cos(T) + toCam[1] * go + R[1] * mx + U[1] * my, .11 * lively * Math.sin(T * 1.1) + toCam[2] * go + U[2] * my + L * .55];

        gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(A.P); gl.bindBuffer(gl.ARRAY_BUFFER, bv); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi);
        for (const [i, n, t, o] of layout) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, true, 24, o); }
        const u = A.u; gl.uniformMatrix4fv(u.VP, false, VP); gl.uniformMatrix3fv(u.R, false, RM); gl.uniform3fv(u.tr, tr); gl.uniform1f(u.t, T * 1.75); gl.uniform1f(u.jw, jaw); gl.uniform1f(u.li, Math.max(lid, shy)); gl.uniform1f(u.am, lively);
        gl.uniformMatrix3fv(u.E, false, m3(rz(ey), ry(ep))); gl.uniform3fv(u.VD, VD); gl.uniform3fv(u.L, light); gl.uniform3fv(u.V, back);
        gl.disable(gl.CULL_FACE); gl.uniform1f(u.ho, 0); gl.drawElements(gl.TRIANGLES, N, gl.UNSIGNED_INT, 0);
        gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.uniform1f(u.ho, 1); gl.drawElements(gl.TRIANGLES, N0, gl.UNSIGNED_INT, 0); // contorno de tinta
        for (const [i] of layout) gl.disableVertexAttribArray(i);
        gl.disable(gl.CULL_FACE); gl.useProgram(B.P); gl.bindBuffer(gl.ARRAY_BUFFER, bs); gl.enableVertexAttribArray(as); gl.vertexAttribPointer(as, 4, gl.FLOAT, false, 16, 0);
        gl.uniformMatrix4fv(B.u.VP, false, VP); gl.uniform1f(B.u.t, T); gl.uniform1f(B.u.dp, dpr); gl.drawArrays(gl.POINTS, 0, NS); gl.disableVertexAttribArray(as);
        // Fuego: nace en la boca mientras ruge y sube al apagarse.
        const H = (p) => { const q = [p[0] - 1.75, p[1] - .03, p[2] - .12]; return [0, 1, 2].map((i) => RM[i] * q[0] + RM[3 + i] * q[1] + RM[6 + i] * q[2] + [1.75, .03, .12][i] + tr[i]); };
        if (rt > .16 && rt < 1.05 && !on) {
          ember += dt * 210; const m = H([-1.02, 0, -.20]), v = unit(sub(H([-2.1, 0, -1.15]), m));
          for (const q of fire) { if (ember < 1) break; if (q.k < 1) continue; ember--; const s = 2.6 + Math.random() * 3.2; q.k = 0; q.l = .5 + Math.random() * .35; q.p = m.map((x) => x + (Math.random() - .5) * .12); q.v = v.map((x) => x * s + (Math.random() - .5) * 1.9); }
        }
        let alive = 0;
        for (const q of fire) if (q.k < 1) { q.k += dt / q.l; if (q.k >= 1) continue; const d = Math.exp(-dt * 2.6); for (let i = 0; i < 3; i++) { q.v[i] *= d; q.p[i] += q.v[i] * dt; } q.v[2] += dt * 1.4; fa.set([...q.p, q.k], alive++ * 4); }
        if (alive) {
          gl.useProgram(C.P); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, fa, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(af); gl.vertexAttribPointer(af, 4, gl.FLOAT, false, 16, 0);
          gl.uniformMatrix4fv(C.u.VP, false, VP); gl.uniform1f(C.u.sz, 2 * S * dpr); gl.drawArrays(gl.POINTS, 0, alive); gl.disableVertexAttribArray(af);
        }
        if (!draw.ok) { draw.ok = true; if (rise) clearTimeout(tardy); else entered(); img.remove(); cv.classList.add('on'); }
        if (on && bt > .68 && onBite) { const f = onBite; onBite = null; f(); }
      }
      raf = requestAnimationFrame(draw);
      return true;
    }).catch((e) => { console.warn(e); fail(false); return false; });

    return {
      ready, destroy, is3d: true,
      enter, // se cumple cuando ya puede aparecer el formulario
      watch: () => { ptr = wide ? [-.5, -.15] : [-.04, -.36]; lastP = T - 2.4; }, // mira hacia el formulario un momento
      shy: (v) => { shyTo = v ? 1 : 0; }, // cierra los ojos mientras la contraseña está a la vista
      get live() { return !dead && !!gl && cv.classList.contains('on'); },
      // Se lanza y muerde. Se cumple justo cuando cierra la boca.
      bite: () => new Promise((ok) => { if (dead || !gl) return ok(); onBite = ok; biteAt = T; roarAt = 1e9; setTimeout(() => { if (onBite) { onBite = null; ok(); } }, 2500); }),
    };
  }
  return { supported, load, mount };
})();
