"""Ilustraciones del tema de temporada (public/edo/*.svg). Dibujo propio, generado por código:
koi de tatuaje tradicional, olas seigaiha, camelias de invierno y luna.  Uso: python3 tools/make-edo-art.py"""
import math, random, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'edo'
INK, NIGHT, SEA, SEA2, BONE = '#0d0908', '#17100f', '#1a2638', '#263750', '#e6d6b4'
RED, RED2, DEEP, GOLD, LEAF = '#d2402a', '#e8674a', '#8f2217', '#d9ab55', '#27463a'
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

def koi(cx, cy, S, rot=0, flip=1):
    """Cuerpo sobre una línea central en S; escamas, aletas y cabeza se colocan en coordenadas del cuerpo."""
    N = 60
    C = lambda t: (S * (t * 3.0 - 1.5), S * .42 * math.sin(t * 4.4 - .35) * (.35 + t * .75))
    def frame(t):
        x, y = C(t); x2, y2 = C(t + .004); a = math.atan2(y2 - y, x2 - x)
        return x, y, -math.sin(a), math.cos(a)
    snout = lambda t: min(1, .30 + .70 * math.sin(min(1, t / .19) * math.pi / 2) ** .8)
    W = lambda t: S * (.40 * math.sin(math.pi * min(1, (t + .05) / 1.05) ** .62) ** .5 * (1 - .28 * t) + .035) * snout(t)
    P = lambda t, s: (lambda q: (q[0] + q[2] * W(t) * s, q[1] + q[3] * W(t) * s))(frame(t))
    st = f'stroke="{INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"'
    o = [f'<g transform="translate({f(cx, cy)}) rotate({rot}) scale({flip} 1)">']
    def fin(t, side, L, spread, lean, col=RED, n=7):
        bx, by, nx, ny = frame(t); b = P(t, side * .8); base = math.atan2(ny * side, nx * side) + lean
        tips = [(b[0] + L * (1 - .10 * abs(k - n * .35)) * math.cos(base + spread * (k / (n - 1) - .5)), b[1] + L * (1 - .10 * abs(k - n * .35)) * math.sin(base + spread * (k / (n - 1) - .5))) for k in range(n)]
        edge = []
        for k, p in enumerate(tips):
            edge.append(p)
            if k < n - 1:
                q = tips[k + 1]; m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); edge.append((m[0] + (b[0] - m[0]) * .1, m[1] + (b[1] - m[1]) * .1))
        d = smooth(edge) + 'L' + f(*b) + 'Z'
        rays = ''.join(f'M{f(*b)}L{f(b[0] + (p[0]-b[0])*.86, b[1] + (p[1]-b[1])*.86)}' for p in tips[1:-1])
        return f'<path d="{d}" fill="{col}" {st}/><path d="{rays}" stroke="{BONE}" stroke-opacity=".8" stroke-width="1.6" fill="none"/>'
    # cola: dos lóbulos
    tx, ty, nx, ny = frame(.985); a = math.atan2(-nx, ny)
    for s in (-1, 1):
        L = S * .88; e = [(tx, ty)]
        for q, w in ((.35, .12), (.72, .34), (1.0, .58), (.86, .38), (.92, .27), (.76, .17), (.78, .06), (.5, .0)):
            e.append((tx + L * q * math.cos(a) - s * L * w * math.sin(a), ty + L * q * math.sin(a) + s * L * w * math.cos(a)))
        o.append(f'<path d="{smooth(e, True)}" fill="{RED}" {st}/>')
        o.append('<path d="' + ''.join(f'M{f(tx + L*.14*math.cos(a), ty + L*.14*math.sin(a))}L{f(tx + (e[k][0]-tx)*.84, ty + (e[k][1]-ty)*.84)}' for k in (3, 5, 7)) + f'" stroke="{BONE}" stroke-opacity=".8" stroke-width="1.6" fill="none" stroke-linecap="round"/>')
    o.append(fin(.36, -1, S * .55, 1.25, .75, RED, 9)); o.append(fin(.72, 1, S * .34, .8, -.7))
    o.append(fin(.33, 1, S * .62, 1.0, -.75))
    body = [P(i / N, 1) for i in range(N + 1)] + [P(i / N, -1) for i in range(N, -1, -1)]
    o.append(f'<path d="{smooth(body, True)}" fill="{BONE}" {st}/>')
    # escamas: de la cola hacia la cabeza para que se monten bien
    rows, cols = 24, 5
    for j in range(rows, -1, -1):
        t = .235 + j * (.965 - .235) / rows
        for i in range(-cols, cols + 1):
            s = (i + (.5 if j % 2 else 0)) / (cols + .3)
            if abs(s) > .93: continue
            x, y = P(t, s); _, _, nx, ny = frame(t); ang = math.degrees(math.atan2(-nx, ny)); r = W(t) / cols * 1.12
            patch = math.sin(t * 13 + .4) + .55 * math.cos(s * 2.2 + t * 5) > .28
            col = RED if patch else ('#cdbb95' if s > .45 else BONE)
            o.append(f'<g transform="translate({f(x, y)}) rotate({ang:.0f})"><path d="M0 {-r:.1f}A{r*1.15:.1f} {r:.1f} 0 0 1 0 {r:.1f}L{-r*.7:.1f} {r*.8:.1f}V{-r*.8:.1f}Z" fill="{col}" stroke="{INK}" stroke-width="1.7"/><path d="M{-r*.1:.1f} 0H{r*.65:.1f}" stroke="{DEEP if patch else "#a8946c"}" stroke-width="1.4"/></g>')
    # cabeza
    hs = [i / 20 * .255 for i in range(21)]
    head = [P(t, 1.02) for t in hs] + [P(.285, .5), P(.30, 0), P(.285, -.5)] + [P(t, -1.02) for t in hs[::-1]]
    o.append(f'<path d="{smooth(head, True)}" fill="{RED}" {st}/>')
    o.append(f'<path d="{smooth([P(.262, .92), P(.215, .55), P(.205, .1), P(.235, -.2)])}" fill="none" stroke="{INK}" stroke-width="2.6" stroke-linecap="round"/>')
    o.append(f'<path d="{smooth([P(.004, .75), P(.04, .40), P(.075, .50)])}" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round"/>')
    ex, ey = P(.118, -.18)
    o.append(f'<circle cx="{ex:.1f}" cy="{ey:.1f}" r="{S*.085:.1f}" fill="{GOLD}" stroke="{INK}" stroke-width="2.6"/><circle cx="{ex-S*.012:.1f}" cy="{ey:.1f}" r="{S*.042:.1f}" fill="{INK}"/><circle cx="{ex-S*.03:.1f}" cy="{ey-S*.02:.1f}" r="{S*.014:.1f}" fill="#fff"/>')
    for s0, dx, dy in ((.75, -.34, .30), (.3, -.42, .12)):
        b = P(.012, s0); o.append(f'<path d="M{f(*b)}q{f(dx*S*.5, dy*S*.1, dx*S, dy*S)}" fill="none" stroke="{BONE}" stroke-width="3.4" stroke-linecap="round"/>')
    # aleta dorsal
    top = []; base = []
    for k in range(13):
        t = .34 + k * .032; b = P(t, -.98); _, _, nx, ny = frame(t); hgt = S * .30 * math.sin(math.pi * min(1, (k + 2.5) / 14)) * (1 if k % 2 == 0 else .82)
        base.append(b); top.append((b[0] - nx * hgt + S * .10, b[1] - ny * hgt))
    o.append(f'<path d="{smooth(top)}L{f(*base[-1])}{"".join("L" + f(*b) for b in base[::-1])}Z" fill="{RED}" {st}/><path d="{"".join("M" + f(*b) + "L" + f(*q) for b, q in zip(base[1:-1], top[1:-1]))}" stroke="{BONE}" stroke-opacity=".75" stroke-width="1.5"/>')
    return ''.join(o) + '</g>'

def save(name, w, h, body, bg=True):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{INK}"/><stop offset="1" stop-color="#241512"/></linearGradient></defs>' + (f'<rect width="{w}" height="{h}" fill="url(#n)"/>' if bg else '') + body + '</svg>'
    (OUT / name).write_text(s); print(name, len(s) // 1024, 'KB')

moon = lambda x, y, r: f'<circle cx="{x}" cy="{y}" r="{r}" fill="{GOLD}"/><circle cx="{x}" cy="{y}" r="{r-7}" fill="none" stroke="{NIGHT}" stroke-opacity=".28" stroke-width="1.5"/>'
if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    save('banda.svg', 900, 300, moon(742, 84, 56) + waves(900, 222, 120, 40, 16) + koi(470, 166, 112, 3) + curl(770, 232, 34) + curl(852, 250, 26) + curl(70, 246, 30, -1) + drops(760, 200, 12, 60, 3) + camellia(118, 216, 44, 10) + camellia(196, 262, 32, 50) + waves(900, 292, 20, 40, 8))
    save('noche-h.svg', 1600, 900, moon(1230, 220, 120) + waves(1600, 640, 300, 58, 38) + koi(1130, 540, 225, -4) + curl(1470, 640, 62) + curl(1385, 720, 44) + curl(150, 650, 54, -1) + drops(1440, 570, 22, 110, 5) + waves(1600, 790, 160, 58, 24) + camellia(190, 760, 92, 8) + camellia(350, 840, 66, 60) + camellia(60, 860, 60, 30) + camellia(1520, 850, 70, 100))
    save('noche-v.svg', 800, 1500, moon(600, 965, 96) + waves(800, 1090, 460, 52, 34) + koi(395, 1105, 172, -6) + curl(700, 1120, 48) + curl(80, 1130, 42, -1) + drops(690, 1060, 16, 80, 5) + waves(800, 1290, 260, 52, 22) + camellia(130, 1330, 74, 8) + camellia(260, 1420, 54, 60) + camellia(690, 1400, 62, 100))
