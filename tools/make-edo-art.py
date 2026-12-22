"""Ilustraciones del tema de temporada (public/edo/*.svg). Dibujo propio, generado por código:
dragón de tatuaje tradicional, olas seigaiha, camelias de invierno y luna.  Uso: python3 tools/make-edo-art.py"""
import math, random, pathlib, subprocess
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'edo'
INK, NIGHT, SEA, SEA2, BONE = '#07080c', '#0b0d13', '#121826', '#1b2436', '#ecdfc2'
RED, RED2, DEEP, GOLD, LEAF = '#a51c2e', '#c9384a', '#5c0c1a', '#d9b25f', '#1d3a35'
CRIM2 = '#7d1322'
f = lambda *a: ' '.join(f'{v:.1f}' for v in a)

def smooth(pts, close=False):
    """Curva Catmull-Rom → Bézier."""
    n = len(pts); g = (lambda i: pts[i % n]) if close else (lambda i: pts[max(0, min(n - 1, i))])
    d = 'M' + f(*pts[0])
    for i in range(n if close else n - 1):
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        d += 'C' + f(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, *p2)
    return d + ('Z' if close else '')

def waves(w, y0, h, r=46, amp=26):
    """Seigaiha: escamas concéntricas con la cresta ondulada y gotas de espuma."""
    o = []; rows = int(h / (r * .5)) + 3
    for j in range(rows):
        for i in range(-1, int(w / (2 * r)) + 2):
            x = i * 2 * r + (r if j % 2 else 0)
            y = y0 + j * r * .5 + amp * math.sin(x / w * math.tau * 1.25 + .6)
            deep = min(1, j / 7)
            for k, q in enumerate((1, .76, .52, .28)):
                o.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r*q:.1f}" fill="{(SEA2, SEA)[k % 2]}" stroke="{BONE}" stroke-opacity="{.62 - .4*deep:.2f}" stroke-width="{1.7 if k == 0 else 1.1}"/>')
    return ''.join(o)

def curl(x, y, s, flip=1):
    """Rizo de ola: voluta con dedos de espuma."""
    pts = [(x + flip * s * (1 - t / 15) * math.cos(-t * .62 + 2.6), y + s * (1 - t / 15) * math.sin(-t * .62 + 2.6)) for t in range(14)]
    foam = ''.join(f'<circle cx="{x + flip*s*1.0*math.cos(a):.1f}" cy="{y + s*1.0*math.sin(a):.1f}" r="{s*.17:.1f}" fill="{BONE}" stroke="{INK}" stroke-width="1.6"/>' for a in [math.pi + k * .3 for k in range(0, 9)])
    return f'{foam}<circle cx="{x}" cy="{y}" r="{s:.1f}" fill="{SEA2}" stroke="{INK}" stroke-width="2.5"/><path d="{smooth(pts)}" fill="none" stroke="{BONE}" stroke-width="2.6" stroke-linecap="round" stroke-opacity=".85"/>'

def drops(x, y, n, spread, seed):
    rnd = random.Random(seed)
    return ''.join(f'<circle cx="{x + rnd.uniform(-spread, spread):.1f}" cy="{y - rnd.uniform(0, spread*.7):.1f}" r="{rnd.uniform(1.5, 5):.1f}" fill="{BONE}" fill-opacity=".85"/>' for _ in range(n))

def leaf(x, y, L, a):
    return (f'<g transform="translate({f(x, y)}) rotate({a:.0f})"><path d="M0 0C{f(L*.25, -L*.3, L*.7, -L*.28, L, 0)}C{f(L*.7, L*.28, L*.25, L*.3, 0, 0)}Z" fill="{LEAF}" stroke="{INK}" stroke-width="2.4"/>'
            f'<path d="M{f(L*.12, 0)}L{f(L*.9, 0)}' + ''.join(f'M{f(L*t, 0)}l{f(L*.12, -L*.12)}M{f(L*t, 0)}l{f(L*.12, L*.12)}' for t in (.3, .46, .62)) + f'" stroke="{BONE}" stroke-opacity=".5" stroke-width="1.2" fill="none"/></g>')

def camellia(x, y, s, rot=0):
    o = [leaf(x, y, s * 1.75, rot + a) for a in (20, 150, 265)]
    def petal(a, R, W, fill):
        p = [(0, 0), (-W * .8, -R * .45), (-W * .86, -R * .82), (-W * .35, -R * 1.02), (0, -R * .93), (W * .35, -R * 1.02), (W * .86, -R * .82), (W * .8, -R * .45)]
        veins = ''.join(f'M{f(k*W*.2, -R*.42)}L{f(k*W*.36, -R*.8)}' for k in (-1, 0, 1))
        return f'<g transform="rotate({a:.0f})"><path d="{smooth(p, True)}" fill="{fill}" stroke="{INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="{veins}" stroke="{DEEP}" stroke-width="1.5" stroke-linecap="round"/></g>'
    o.append(f'<g transform="translate({f(x, y)}) rotate({rot})">')
    o += [petal(k * 72, s, s * .66, RED) for k in range(5)] + [petal(k * 90 + 30, s * .66, s * .44, RED2) for k in range(4)]
    o.append(f'<circle r="{s*.27:.1f}" fill="{DEEP}" stroke="{INK}" stroke-width="2"/>')
    for k in range(14):
        a = k * math.tau / 14; q = s * (.25 if k % 2 else .17)
        o.append(f'<path d="M0 0L{f(q*math.cos(a), q*math.sin(a))}" stroke="{BONE}" stroke-width="1.6"/><circle cx="{q*math.cos(a):.1f}" cy="{q*math.sin(a):.1f}" r="{s*.05:.1f}" fill="{GOLD}"/>')
    return ''.join(o) + '</g>'

def spline(pts, n=260):
    """Puntos a distancias iguales sobre una Catmull-Rom."""
    raw = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(60):
            t = k / 60
            raw.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    raw.append(pts[-1]); acc = [0]
    for a, b in zip(raw, raw[1:]): acc.append(acc[-1] + math.dist(a, b))
    out = []; k = 0
    for i in range(n + 1):
        L = acc[-1] * i / n
        while k < len(acc) - 2 and acc[k + 1] < L: k += 1
        q = (L - acc[k]) / max(1e-6, acc[k + 1] - acc[k]); out.append(tuple(a + (b - a) * q for a, b in zip(raw[k], raw[k + 1])))
    return out, acc[-1]

def tuft(x, y, L, ang, w, bend=.35, col=RED, line=True):
    """Llama: mechón curvo y puntiagudo (crin, barba, cejas, espinas)."""
    c, n = math.cos(ang), math.sin(ang); g = lambda u, v: (x + u * c - v * n, y + u * n + v * c)
    d = f'M{f(*g(0, -w))}C{f(*g(L*.35, -w*1.5), *g(L*.7, -w*.6 - L*bend*.5), *g(L, -L*bend))}C{f(*g(L*.72, L*.02 - L*bend*.1), *g(L*.35, w*1.5), *g(0, w))}Z'
    return f'<path d="{d}" fill="{col}" stroke="{INK}" stroke-width="2.4" stroke-linejoin="round"/>' + (f'<path d="M{f(*g(L*.08, 0))}Q{f(*g(L*.5, w*.25), *g(L*.84, -L*bend*.62))}" fill="none" stroke="{GOLD}" stroke-width="1.5" stroke-linecap="round"/>' if line else '')

def limb(x, y, S, a1, a2, a3, pearl=False):
    """Pata: muslo, antebrazo y garra de tres dedos, como los dragones japoneses."""
    e = (x + S * 1.15 * math.cos(a1), y + S * 1.15 * math.sin(a1)); h = (e[0] + S * 1.05 * math.cos(a2), e[1] + S * 1.05 * math.sin(a2))
    o = [tuft(e[0], e[1], S * (.95 - .18 * k), a1 + (.45 - .4 * k) * (1 if a2 < a1 else -1), S * .13, .25) for k in range(3)]
    if pearl: o.append(f'<circle cx="{h[0] + S*.85*math.cos(a3):.1f}" cy="{h[1] + S*.85*math.sin(a3):.1f}" r="{S*.62:.1f}" fill="{GOLD}" stroke="{INK}" stroke-width="2.6"/><circle cx="{h[0] + S*.85*math.cos(a3) - S*.18:.1f}" cy="{h[1] + S*.85*math.sin(a3) - S*.22:.1f}" r="{S*.12:.1f}" fill="{BONE}" fill-opacity=".8"/>')
    toes = []
    for k, da in enumerate((-.75, 0, .75, 2.7)):
        t = (h[0] + S * .52 * math.cos(a3 + da), h[1] + S * .52 * math.sin(a3 + da)); toes.append(f'M{f(*h)}L{f(*t)}')
        o.append(tuft(t[0], t[1], S * .52, a3 + da * .6 if k < 3 else a3 + da, S * .10, -.32 if k else .32, BONE, False))
    arm = f'M{f(x, y)}Q{f(x + S*.6*math.cos(a1), y + S*.6*math.sin(a1), *e)}L{f(*h)}'
    for wd, col in ((.62, GOLD), (.55, BODY)):
        o.append(f'<path d="{arm}" fill="none" stroke="{col}" stroke-width="{S*wd:.1f}" stroke-linecap="round" stroke-linejoin="round"/><path d="{"".join(toes)}" fill="none" stroke="{col}" stroke-width="{S*(wd-.27):.1f}" stroke-linecap="round"/>')
    for (p, q) in (((x, y), e), (e, h)):
        a = math.degrees(math.atan2(q[1] - p[1], q[0] - p[0]))
        for m in range(1, 5):
            c = (p[0] + (q[0] - p[0]) * m / 5, p[1] + (q[1] - p[1]) * m / 5)
            o.append(f'<path transform="translate({f(*c)}) rotate({a:.0f})" d="M{f(-S*.05, -S*.2)}Q{f(S*.12, -S*.1)} 0 0Q{f(S*.12, S*.1, -S*.05, S*.2)}" fill="none" stroke="{GOLD}" stroke-width="1.5"/>')
    return ''.join(o)

BODY, BODY2 = '#1a2233', '#26324a'
CUT = '@@'
def dragon_head(x, y, k, rot=0, parts=False):
    o = [f'<g transform="translate({f(x, y)}) rotate({rot}) scale({k})">']; T = lambda *a, **kw: o.append(tuft(*a, **kw))
    P = lambda d, fill, st=GOLD, w=2.4: o.append(f'<path d="{d}" fill="{fill}" stroke="{st}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="round"/>')
    # crin, de atrás hacia adelante
    for a, L, px, py in ((-.62, 150, 120, -44), (-.30, 178, 128, -20), (.02, 186, 130, 4), (.32, 172, 122, 30), (.62, 146, 108, 48), (.95, 116, 88, 58)): T(px, py, L, a, 17, .30)
    for a, L, px, py in ((-.45, 112, 112, -34), (-.12, 126, 116, -8), (.2, 124, 112, 18), (.52, 106, 98, 40)): T(px, py, L, a, 13, -.26, CRIM2)
    # cuernos
    for dx, dy, sc in ((22, 6, .86), (0, 0, 1)):
        h = [(84, -58), (112, -92), (150, -112), (196, -122), (238, -150)]; h2 = [(232, -132), (194, -100), (150, -88), (120, -70), (106, -46)]
        t = lambda q: (84 + (q[0] - 84) * sc + dx, -58 + (q[1] + 58) * sc + dy)
        P(smooth([t(q) for q in h]) + 'L' + f(*t(h2[0])) + smooth([t(q) for q in h2])[1:].replace(f(*t(h2[0])), '', 1) + 'Z', BONE, INK)
        P(smooth([t(q) for q in [(146, -110), (150, -138), (172, -164)]]) + smooth([t(q) for q in [(172, -164), (170, -138), (174, -116)]])[1:].replace(f(*t((172, -164))), '', 1) + 'Z', BONE, INK)
        for u in ((118, -92, 122, -72), (136, -104, 138, -82)): a = t(u[:2]); b = t(u[2:]); P('M' + f(*a) + 'L' + f(*b), 'none', '#a08a5c', 2)
    o.append(CUT + 'J')
    # barba
    for px, L, a in ((70, 66, 1.35), (44, 60, 1.5), (16, 56, 1.65), (-14, 52, 1.8), (-44, 50, 1.95), (-70, 46, 2.15)): T(px, 58, L, a, 9, -.3)
    o.append(CUT + 'M')
    # boca por dentro y lengua
    P('M52 12L-104 -16L-96 30L-20 50L52 44Z', '#4a0c16', 'none', 0)
    P('M40 30C10 14 -30 22 -62 12C-92 2 -120 6 -140 -8C-134 16 -110 24 -84 28C-50 36 -8 44 40 40Z', '#d5485a', INK)
    o.append(CUT + 'J')
    # mandíbula
    for px, py, L in ((-84, 22, 24), (-62, 32, 15), (-42, 35, 15), (-22, 36, 14), (-2, 34, 13), (16, 31, 12)): T(px, py + 3, L, -1.57 - .12, 5, .12, BONE, False)
    P(smooth([(60, 18), (30, 33), (-10, 39), (-50, 37), (-84, 25), (-98, 18), (-104, 34), (-88, 54), (-50, 64), (0, 66), (50, 70), (92, 66)]) + 'L100 20Z', BODY)
    P(smooth([(-86, 46), (-50, 54), (0, 56), (46, 58)]), 'none', GOLD, 1.5)
    o.append(CUT + 'T')
    # dientes de arriba
    for px, py, L in ((-98, -14, 30), (-74, -14, 15), (-56, -14, 15), (-38, -9, 15), (-20, -5, 14), (-2, -2, 13), (16, 1, 12)): T(px, py - 3, L, 1.57 + .1, 5.5, -.14, BONE, False)
    # cráneo y hocico
    skull = [(150, -34), (118, -56), (84, -70), (52, -72), (30, -58), (4, -42), (-26, -40), (-54, -50), (-82, -66), (-108, -60), (-124, -40), (-118, -20), (-98, -10), (-74, -14), (-50, -16), (-22, -5), (8, 0), (34, 6), (52, 18), (70, 40), (98, 60), (128, 58), (150, 40)]
    P(smooth(skull) + 'Z', BODY)
    P(smooth([(-116, -24), (-98, -17), (-74, -21), (-48, -23), (-20, -12), (10, -7), (38, -1), (58, 12)]), 'none', GOLD, 1.6)  # labio
    P(smooth([(-84, -58), (-104, -50), (-104, -34), (-90, -30), (-84, -40), (-92, -44)]), CRIM2, INK, 2.2)  # narina
    for u in (0, 1, 2): P(smooth([(-64 + u * 17, -50 + u * 5), (-58 + u * 17, -38 + u * 4), (-62 + u * 17, -28 + u * 4)]), 'none', GOLD, 1.6)  # arrugas
    for cx, cy in ((78, 6), (96, 20), (114, 34), (98, -10), (116, 6), (132, 20), (118, -26), (136, -8)): P(f'M{cx} {cy-11}Q{cx+15} {cy} {cx} {cy+11}', BODY2, GOLD, 1.5)
    # mechones que tapan la unión con el cuello, y oreja
    for px, py, L, a, b in ((132, -38, 66, -.35, .3), (140, -18, 72, -.05, .25), (142, 4, 74, .2, -.2), (138, 26, 70, .45, -.25), (124, 48, 66, .8, -.3)): T(px, py, L, a, 13, b, RED if py % 4 else CRIM2)
    P(smooth([(88, -58), (112, -84), (150, -84), (128, -62), (108, -44)]) + 'Z', BODY2)
    # ojo y ceja en llamas
    P('M4 -30C16 -50 44 -52 62 -34C46 -20 20 -18 4 -30Z', BONE, INK, 2.6)
    o.append(f'<circle cx="34" cy="-35" r="11.5" fill="{GOLD}" stroke="{INK}" stroke-width="2"/><ellipse cx="32" cy="-35" rx="3.6" ry="9.5" fill="{INK}"/><circle cx="29" cy="-39" r="2.4" fill="#fff"/>')
    for a, L in ((-.95, 60), (-.62, 74), (-.3, 78)): T(52, -44, L, a, 9, .28)
    P(smooth([(-6, -36), (12, -56), (40, -62), (72, -46), (50, -51), (22, -46)], True), CRIM2, INK, 2.4)
    T(74, 22, 58, .35, 9, -.3)
    o.append(CUT + 'W')
    # bigotes
    for d in ('M-104 -26C-150 -14 -168 -62 -214 -52C-250 -44 -262 -8 -300 -20', 'M-96 -14C-136 14 -150 66 -200 62C-232 60 -240 92 -268 96'):
        P(d, 'none', INK, 8); P(d, 'none', GOLD, 4.4)
    return ''.join(x for x in o if not x.startswith(CUT)) + '</g>' if not parts else o[1:]

def dragon(pts, W, head, legs=(), n=260, sides=1):
    """pts: línea central de la cabeza a la cola. Se pinta de cola a cabeza para que las vueltas se monten bien."""
    n = int(spline(pts, 10)[1] / (W * .235)); C, _ = spline(pts, n)
    wid = lambda t: W * (.74 + .26 * min(1, t / .22)) * (1 - max(0, (t - .38) / .62) ** 1.5 * .93)
    def fr(i):
        a, b = C[max(0, i - 1)], C[min(n, i + 1)]; L = math.dist(a, b) or 1; tx, ty = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        return C[i][0], C[i][1], tx, ty
    P = lambda i, s: (lambda q: (q[0] - q[3] * wid(i / n) * s * sides, q[1] + q[2] * wid(i / n) * s * sides))(fr(i))
    o = []; x, y, tx, ty = fr(n); a = math.atan2(ty, tx)
    o += [tuft(x, y, W * L, a + d, W * .13, b) for d, L, b in ((-.7, 1.1, .3), (.7, 1.1, -.3), (-.3, 1.5, .25), (.35, 1.5, -.25), (0, 1.8, .12))]
    at = {round(l[0] * n): l[1:] for l in legs}
    for i in range(n - 1, -1, -1):
        x, y, tx, ty = fr(i); w = wid(i / n); a = math.atan2(ty, tx); r = w * .36
        if i % 3 == 0 and i > 2: b = P(i, -.9); o.append(tuft(b[0], b[1], w * .72, a - sides * 1.0, w * .2, -.25 * sides, RED if i % 2 else CRIM2))
        q = [P(i, -1), P(min(n, i + 2), -1), P(min(n, i + 2), 1), P(i, 1)]
        o.append(f'<path d="M{f(*q[0])}L{f(*q[1])}L{f(*q[2])}L{f(*q[3])}Z" fill="{BODY}"/><path d="M{f(*q[0])}L{f(*q[1])}M{f(*q[2])}L{f(*q[3])}" stroke="{GOLD}" stroke-width="3" stroke-linecap="round"/>')
        ss = (-.78, -.36, .06, .42) if i % 2 else (-.98, -.57, -.15, .25)
        for s in ss:
            c = P(i, s); R = r * (1 if s > -.9 else .6)
            o.append(f'<path transform="translate({f(*c)}) rotate({math.degrees(a):.0f})" d="M{f(-R*.35, -R*.72)}Q{f(R*.95, -R*.62, R*1.05, 0)}Q{f(R*.95, R*.62, -R*.35, R*.72)}Z" fill="{BODY2 if s < -.1 else BODY}" stroke="{GOLD}" stroke-width="1.5"/>')
        b1, b2, b3, b4 = P(i, .5), P(min(n, i + 1), .5), P(min(n, i + 1), .97), P(i, .97); m = P(min(n, i + 2), .74)
        o.append(f'<path d="M{f(*b1)}L{f(*b2)}Q{f(*m, *b3)}L{f(*b4)}Z" fill="{BONE}" stroke="{INK}" stroke-width="1.7"/>')
        if i in at: b = P(i, at[i][0]); o.append(limb(b[0], b[1], *at[i][1:]))
    return ''.join(o) + dragon_head(*head)

def cloud(x, y, s, flip=1):
    return ''.join(curl(x + flip * dx * s, y + dy * s, r * s, flip) for dx, dy, r in ((1.5, .3, .62), (-1.1, .35, .6), (.35, -.1, 1)))

def save(name, w, h, body, bg=True):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{INK}"/><stop offset="1" stop-color="#161b28"/></linearGradient></defs>' + (f'<rect width="{w}" height="{h}" fill="url(#n)"/>' if bg else '') + body + '</svg>'
    (OUT / name).write_text(s); print(name, len(s) // 1024, 'KB')

moon = lambda x, y, r: f'<circle cx="{x}" cy="{y}" r="{r}" fill="{GOLD}"/><circle cx="{x}" cy="{y}" r="{r-7}" fill="none" stroke="{NIGHT}" stroke-opacity=".28" stroke-width="1.5"/>'
if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    # Fondos sin dragón: el dragón lo dibuja y lo mueve public/yakuza.js
    save('fondo-banda.svg', 900, 400, moon(640, 120, 62) + waves(900, 316, 130, 40, 12))
    save('fondo-h.svg', 1600, 900, moon(1235, 250, 150) + cloud(1500, 130, 46) + cloud(760, 120, 34, -1) + waves(1600, 740, 220, 58, 30))
    save('fondo-v.svg', 800, 1500, moon(560, 1010, 130) + waves(800, 1290, 260, 52, 26))
    save('olas.svg', 900, 240, waves(900, 56, 200, 44, 12) + camellia(70, 170, 50, 10) + camellia(840, 176, 46, 60), bg=False)
    # Cabeza en piezas: la mandíbula se mueve aparte
    P = {'B': '', 'J': '', 'M': '', 'T': '', 'W': ''}; at = 'B'
    for x in dragon_head(0, 0, 1, parts=True):
        if x.startswith(CUT): at = x[2:]
        else: P[at] += x
    head = lambda body: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-320 -200 680 440" width="1360" height="880">{body}</svg>'
    for name, body in (('atras', P['B'] + P['M']), ('mandibula', P['J']), ('arriba', P['T'] + P['W'])): (OUT / f'cabeza-{name}.svg').write_text(head(body))
    # Ícono de la app: la cara de cerca, con la crin saliéndose del borde. view = lado visible en unidades del dibujo
    face = P['B'] + P['M'] + P['J'] + P['T']
    def icon(path, size, view, rx=0):
        x, y = 14 - view / 2, -4 - view / 2
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {view} {view}"><defs><clipPath id="c"><rect x="{x}" y="{y}" width="{view}" height="{view}" rx="{view*rx}"/></clipPath></defs><g clip-path="url(#c)">'
               f'<rect x="{x}" y="{y}" width="{view}" height="{view}" fill="#6f0f1f"/><circle cx="24" cy="-20" r="150" fill="{GOLD}"/>{face}</g></svg>')
        subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size), '-o', str(ROOT / path)], input=svg.encode(), check=True)
    icon('public/icons/dragon-192.png', 192, 330, .21); icon('public/icons/dragon-512.png', 512, 330, .21)
    icon('public/icons/dragon-maskable-512.png', 512, 400); icon('public/icons/dragon-apple-180.png', 180, 340)
    (ROOT / 'android/app/src/main/res/drawable-nodpi').mkdir(exist_ok=True)
    icon('android/app/src/main/res/drawable-nodpi/ic_dragon.png', 432, 490)
