'use strict';
process.env.NODE_ENV = 'test';
const { test, describe, before } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const app = require('../src/app');

// Cliente con cookies persistentes + CSRF, como un navegador.
async function client() {
  const agent = request.agent(app);
  const r = await agent.get('/api/auth/csrf');
  let csrf = r.body.csrfToken;
  // El servidor rota el token CSRF al iniciar sesión; tomamos siempre el último que envió.
  const send = async (method, url, body) => {
    const res = await agent[method](url).set('X-CSRF-Token', csrf).send(body);
    const c = (res.headers['set-cookie'] || []).find((x) => x.startsWith('csrf_token='));
    if (c) csrf = c.split(';')[0].split('=')[1];
    return res;
  };
  return { agent, csrf, send };
}
const PASS = 'ClaveSegura123';

describe('Seguridad', () => {
  test('cabeceras de seguridad presentes', async () => {
    const r = await request(app).get('/health');
    assert.match(r.headers['content-security-policy'], /default-src 'self'/);
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.equal(r.headers['x-powered-by'], undefined);
  });

  test('sin token CSRF se rechaza', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });
    assert.equal(r.status, 403);
  });

  test('Origin ajeno se rechaza', async () => {
    const { agent, csrf } = await client();
    const r = await agent.post('/api/auth/login').set('X-CSRF-Token', csrf).set('Origin', 'https://malo.com').send({ email: 'a@b.co', password: 'x' });
    assert.equal(r.status, 403);
  });

  test('sin sesión no hay datos', async () => {
    const r = await request(app).get('/api/transactions');
    assert.equal(r.status, 401);
  });

  test('contraseña débil rechazada', async () => {
    const { send } = await client();
    const r = await send('post', '/api/auth/register', { name: 'Ana', email: 'debil@x.co', password: '123' });
    assert.equal(r.status, 400);
  });

  test('campos extra (mass assignment) rechazados', async () => {
    const { send } = await client();
    const r = await send('post', '/api/auth/register', { name: 'Ana', email: 'extra@x.co', password: PASS, isAdmin: true });
    assert.equal(r.status, 400);
  });

  test('cookies de sesión son httpOnly y SameSite=Strict', async () => {
    const { send } = await client();
    const r = await send('post', '/api/auth/register', { name: 'Ana', email: 'cookies@x.co', password: PASS });
    const access = r.headers['set-cookie'].find((c) => c.startsWith('access_token='));
    assert.match(access, /HttpOnly/);
    assert.match(access, /SameSite=Strict/);
  });

  test('bloqueo tras 5 intentos fallidos desde la misma red', async () => {
    const { send } = await client();
    await send('post', '/api/auth/register', { name: 'Bloq', email: 'bloq@x.co', password: PASS });
    const c = await client();
    for (let i = 0; i < 5; i++) await c.send('post', '/api/auth/login', { email: 'bloq@x.co', password: 'Incorrecta123' });
    const r = await c.send('post', '/api/auth/login', { email: 'bloq@x.co', password: PASS });
    assert.equal(r.status, 429);
  });

  test('un atacante desde otra red no bloquea al dueño', async () => {
    const { send } = await client();
    await send('post', '/api/auth/register', { name: 'Duenio', email: 'duenio@x.co', password: PASS });
    const atk = await client();
    for (let i = 0; i < 6; i++) {
      await atk.agent.post('/api/auth/login').set('X-Forwarded-For', '203.0.113.9').set('X-CSRF-Token', 'x').send({});
    }
    // Simula otra IP: el bloqueo se guarda por correo+IP, así que se prueba directo contra la tabla.
    const db = require('../src/db');
    db.prepare("INSERT INTO login_attempts (key, fails, window_start, locked_until) VALUES ('p:duenio@x.co|203.0.113.9', 0, unixepoch(), unixepoch() + 900)").run();
    const r = await (await client()).send('post', '/api/auth/login', { email: 'duenio@x.co', password: PASS });
    assert.equal(r.status, 200);
  });

  test('un correo inexistente responde igual que uno real (sin enumeración)', async () => {
    const c = await client();
    for (let i = 0; i < 5; i++) await c.send('post', '/api/auth/login', { email: 'fantasma@x.co', password: 'Incorrecta123' });
    const r = await c.send('post', '/api/auth/login', { email: 'fantasma@x.co', password: 'Incorrecta123' });
    assert.equal(r.status, 429);
  });

  test('contraseñas de más de 72 bytes se rechazan', async () => {
    const { send } = await client();
    const r = await send('post', '/api/auth/register', { name: 'Larga', email: 'larga@x.co', password: 'Aa1' + 'x'.repeat(80) });
    assert.equal(r.status, 400);
  });

  test('el token de acceso deja de servir al cerrar sesión', async () => {
    const { agent, send } = await client();
    const reg = await send('post', '/api/auth/register', { name: 'Out', email: 'out@x.co', password: PASS });
    const access = reg.headers['set-cookie'].find((c) => c.startsWith('access_token=')).split(';')[0];
    await send('post', '/api/auth/logout');
    const r = await request(app).get('/api/transactions').set('Cookie', [access]);
    assert.equal(r.status, 401);
    assert.ok(agent);
  });

  test('dos pestañas renovando a la vez no cierran la sesión', async () => {
    const { send } = await client();
    const reg = await send('post', '/api/auth/register', { name: 'Tabs', email: 'tabs@x.co', password: PASS });
    const ck = (n) => reg.headers['set-cookie'].find((c) => c.startsWith(n + '=')).split(';')[0];
    const tok = ck('csrf_token').split('=')[1];
    const go = () => request(app).post('/api/auth/refresh').set('Cookie', [ck('refresh_token'), ck('csrf_token')]).set('X-CSRF-Token', tok);
    const [a, b] = [await go(), await go()];
    assert.equal(a.status, 200);
    assert.equal(b.status, 409); // la segunda pestaña reintenta con las cookies nuevas, la sesión sigue viva
  });

  test('reutilizar un refresh token invalida la sesión', async () => {
    const { agent, send } = await client();
    const reg = await send('post', '/api/auth/register', { name: 'Ref', email: 'ref@x.co', password: PASS });
    const oldRefresh = reg.headers['set-cookie'].find((c) => c.startsWith('refresh_token=')).split(';')[0];
    assert.equal((await send('post', '/api/auth/refresh')).status, 200);
    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken;
    // El ladrón usa el token viejo pasado el margen de gracia de 10 s.
    require('../src/db').prepare('UPDATE refresh_tokens SET rotated_at = rotated_at - 60 WHERE rotated_at IS NOT NULL').run();
    const atacante = await request(app).post('/api/auth/refresh')
      .set('Cookie', [oldRefresh, `csrf_token=${csrf}`]).set('X-CSRF-Token', csrf);
    assert.equal(atacante.status, 401);
  });

  test('un usuario no ve ni borra datos de otro (IDOR)', async () => {
    const a = await client();
    await a.send('post', '/api/auth/register', { name: 'Ana', email: 'a@x.co', password: PASS });
    const tx = await a.send('post', '/api/transactions', { type: 'gasto', amount: 5000, category: 'Comida', date: '2026-10-01' });
    const b = await client();
    await b.send('post', '/api/auth/register', { name: 'Beto', email: 'b@x.co', password: PASS });
    assert.equal((await b.send('delete', `/api/transactions/${tx.body.transaction.id}`)).status, 404);
    assert.equal((await b.agent.get('/api/transactions?month=2026-10')).body.transactions.length, 0);
  });

  test('inyección SQL en parámetros no pasa la validación', async () => {
    const a = await client();
    await a.send('post', '/api/auth/register', { name: 'Sara', email: 'sql@x.co', password: PASS });
    const r = await a.agent.get("/api/transactions?month=2026-10' OR 1=1--");
    assert.equal(r.status, 400);
  });
});

describe('Recuperación de contraseña', () => {
  test('flujo completo: código al registrarse, recuperar, código quemado', async () => {
    const a = await client();
    const reg = await a.send('post', '/api/auth/register', { name: 'Olvido', email: 'olvido@x.co', password: PASS });
    const code = reg.body.recoveryCode;
    assert.match(code, /^[2-9A-HJKMNP-Z]{5}(-[2-9A-HJKMNP-Z]{5}){3}$/);

    const b = await client();
    const rec = await b.send('post', '/api/auth/recover', { email: 'olvido@x.co', code: code.toLowerCase().replace(/-/g, ' '), password: 'NuevaClave456' });
    assert.equal(rec.status, 200);
    assert.ok(rec.body.recoveryCode && rec.body.recoveryCode !== code, 'entrega un código nuevo');

    // La sesión vieja quedó cerrada, la contraseña vieja ya no sirve y el código usado está quemado.
    assert.equal((await a.agent.get('/api/auth/me')).status, 401);
    assert.equal((await (await client()).send('post', '/api/auth/login', { email: 'olvido@x.co', password: PASS })).status, 401);
    assert.equal((await (await client()).send('post', '/api/auth/login', { email: 'olvido@x.co', password: 'NuevaClave456' })).status, 200);
    assert.equal((await (await client()).send('post', '/api/auth/recover', { email: 'olvido@x.co', code, password: 'OtraClave789' })).status, 401);
  });

  test('códigos falsos: mismo error exista o no el correo, y freno tras 5', async () => {
    const { send } = await client();
    await send('post', '/api/auth/register', { name: 'Brute', email: 'brute@x.co', password: PASS });
    const c = await client();
    const fake = { code: 'AAAAA-BBBBB-CCCCC-DDDDD', password: 'NuevaClave456' };
    assert.equal((await c.send('post', '/api/auth/recover', { email: 'noexiste@x.co', ...fake })).status, 401);
    for (let i = 0; i < 5; i++) await c.send('post', '/api/auth/recover', { email: 'brute@x.co', ...fake });
    assert.equal((await c.send('post', '/api/auth/recover', { email: 'brute@x.co', ...fake })).status, 429);
  });

  test('cuentas antiguas reciben su código al iniciar sesión, solo una vez', async () => {
    const { send } = await client();
    await send('post', '/api/auth/register', { name: 'Vieja', email: 'vieja@x.co', password: PASS });
    require('../src/db').prepare("UPDATE users SET recovery_hash = NULL WHERE email = 'vieja@x.co'").run();
    const l1 = await (await client()).send('post', '/api/auth/login', { email: 'vieja@x.co', password: PASS });
    assert.ok(l1.body.recoveryCode);
    const l2 = await (await client()).send('post', '/api/auth/login', { email: 'vieja@x.co', password: PASS });
    assert.equal(l2.body.recoveryCode, undefined);
  });
});

describe('Bolsillos', () => {
  test('arranca con Sostenimiento y Ahorro y reparte por defecto', async () => {
    const c = await client();
    await c.send('post', '/api/auth/register', { name: 'Bols', email: 'bols@x.co', password: PASS });
    const pockets = (await c.agent.get('/api/pockets')).body.pockets;
    assert.deepEqual(pockets.map((p) => p.name), ['Sostenimiento', 'Ahorro']);
    const [sost, ahorro] = pockets;
    const post = (b) => c.send('post', '/api/transactions', { date: '2026-10-05', ...b });
    assert.equal((await post({ type: 'ingreso', amount: 2000000, category: 'Salario' })).body.transaction.pocket_id, sost.id);
    assert.equal((await post({ type: 'ingreso', amount: 500000, category: 'Freelance' })).body.transaction.pocket_id, ahorro.id);
    assert.equal((await post({ type: 'gasto', amount: 300000, category: 'Mercado' })).body.transaction.pocket_id, sost.id);
    // se puede elegir otro bolsillo a mano
    assert.equal((await post({ type: 'gasto', amount: 50000, category: 'Salidas', pocket_id: ahorro.id })).body.transaction.pocket_id, ahorro.id);
    const g = (await c.send('post', '/api/goals', { name: 'Viaje', target: 1000000 })).body.goal;
    assert.equal((await post({ type: 'gasto', amount: 200000, category: 'x', goal_id: g.id })).body.transaction.pocket_id, ahorro.id);

    const s = (await c.agent.get('/api/summary?month=2026-10')).body;
    // lo enviado a la meta no es gasto: es ahorro
    assert.equal(s.expense, 350000);
    assert.equal(s.saved, 200000);
    assert.equal(s.balance, 2500000 - 350000 - 200000);
    assert.ok(!s.byCategory.some((x) => x.category === 'Viaje'));
    const ps = Object.fromEntries(s.pockets.map((p) => [p.name, p]));
    assert.deepEqual([ps.Sostenimiento.income, ps.Sostenimiento.expense, ps.Sostenimiento.left], [2000000, 300000, 1700000]);
    assert.deepEqual([ps.Ahorro.income, ps.Ahorro.expense, ps.Ahorro.saved, ps.Ahorro.left], [500000, 50000, 200000, 250000]);
  });

  test('crear, renombrar y borrar moviendo los movimientos', async () => {
    const c = await client();
    await c.send('post', '/api/auth/register', { name: 'Bols2', email: 'bols2@x.co', password: PASS });
    const nuevo = (await c.send('post', '/api/pockets', { name: 'inversión' })).body.pocket;
    assert.equal(nuevo.name, 'Inversión');
    assert.equal((await c.send('post', '/api/pockets', { name: 'INVERSIÓN' })).status, 409);
    assert.equal((await c.send('patch', `/api/pockets/${nuevo.id}`, { name: 'Inversiones' })).status, 200);
    await c.send('post', '/api/transactions', { type: 'ingreso', amount: 100000, category: 'Ventas', date: '2026-10-05', pocket_id: nuevo.id });
    assert.equal((await c.send('delete', `/api/pockets/${nuevo.id}`)).status, 409);
    const sost = (await c.agent.get('/api/pockets')).body.pockets[0];
    assert.equal((await c.send('delete', `/api/pockets/${nuevo.id}?move_to=${sost.id}`)).status, 204);
    const tx = (await c.agent.get('/api/transactions?month=2026-10')).body.transactions[0];
    assert.equal(tx.pocket_id, sost.id);
  });

  test('siempre queda un bolsillo y no se usan bolsillos ajenos', async () => {
    const a = await client();
    await a.send('post', '/api/auth/register', { name: 'Uno', email: 'uno@x.co', password: PASS });
    const [p1, p2] = (await a.agent.get('/api/pockets')).body.pockets;
    assert.equal((await a.send('delete', `/api/pockets/${p2.id}`)).status, 204);
    assert.equal((await a.send('delete', `/api/pockets/${p1.id}`)).status, 400);
    const b = await client();
    await b.send('post', '/api/auth/register', { name: 'Dos', email: 'dos@x.co', password: PASS });
    const r = await b.send('post', '/api/transactions', { type: 'gasto', amount: 1, category: 'X', date: '2026-10-05', pocket_id: p1.id });
    assert.equal(r.status, 404);
  });

  test('los movimientos de antes se reparten solos al estrenar bolsillos', async () => {
    const c = await client();
    await c.send('post', '/api/auth/register', { name: 'Vieja', email: 'antes@x.co', password: PASS });
    const db = require('../src/db');
    const uid = db.prepare("SELECT id FROM users WHERE email = 'antes@x.co'").get().id;
    db.prepare("INSERT INTO transactions (user_id, type, amount, category, date) VALUES (?, 'ingreso', 900000, 'Ventas', '2026-10-01')").run(uid);
    db.prepare("INSERT INTO transactions (user_id, type, amount, category, date) VALUES (?, 'ingreso', 1500000, 'Salario', '2026-10-01')").run(uid);
    const s = (await c.agent.get('/api/summary?month=2026-10')).body;
    const ps = Object.fromEntries(s.pockets.map((p) => [p.name, p.income]));
    assert.deepEqual(ps, { Sostenimiento: 1500000, Ahorro: 900000 });
  });
});

describe('Presupuestos semanales', () => {
  test('"Almuerzos semana 2" se guarda como Almuerzos y la semana queda de nota', async () => {
    const c = await client();
    await c.send('post', '/api/auth/register', { name: 'Alm', email: 'alm@x.co', password: PASS });
    const r = await c.send('post', '/api/transactions', { type: 'gasto', amount: 50000, category: 'Almuerzos semana 2', date: '2026-10-07' });
    assert.equal(r.body.transaction.category, 'Almuerzos');
    assert.equal(r.body.transaction.description, 'Semana 2');
    const r2 = await c.send('post', '/api/transactions', { type: 'gasto', amount: 1, category: 'Semana santa', date: '2026-10-07' });
    assert.equal(r2.body.transaction.category, 'Semana santa');
  });

  test('semanal: cuenta cada semana por fecha, también la que cruza de mes', async () => {
    const c = await client();
    await c.send('post', '/api/auth/register', { name: 'Sem', email: 'sem@x.co', password: PASS });
    const gasto = (amount, date) => c.send('post', '/api/transactions', { type: 'gasto', amount, category: 'Almuerzos', date });
    await gasto(30000, '2026-09-29'); // semana 1 de octubre empieza el lunes 28 de sept.
    await gasto(20000, '2026-10-02');
    await gasto(50000, '2026-10-07');
    await gasto(60000, '2026-10-14');
    await c.send('put', '/api/budgets', { category: 'Almuerzos', month: '2026-10', limit_amount: 50000, period: 'semana' });
    const b = (await c.agent.get('/api/budgets?month=2026-10')).body.budgets[0];
    assert.equal(b.period, 'semana');
    assert.deepEqual(b.weeks.slice(0, 3).map((w) => w.spent), [50000, 50000, 60000]);
    assert.equal(b.weeks.length, 5);
    // se repite en los meses siguientes sin volver a crearlo
    const nov = (await c.agent.get('/api/budgets?month=2026-11')).body.budgets;
    assert.equal(nov[0].category, 'Almuerzos');
    assert.equal((await c.agent.get('/api/budgets?month=2026-09')).body.budgets.length, 0);
  });

  test('los gastos viejos con la semana en el nombre se unen solos', async () => {
    const c = await client();
    await c.send('post', '/api/auth/register', { name: 'Viejo', email: 'viejoalm@x.co', password: PASS });
    const db = require('../src/db');
    const uid = db.prepare("SELECT id FROM users WHERE email = 'viejoalm@x.co'").get().id;
    for (const n of [1, 2, 3]) db.prepare("INSERT INTO transactions (user_id, type, amount, category, date) VALUES (?, 'gasto', 50000, ?, '2026-10-0' || ?)").run(uid, `Almuerzos SEMANA ${n}`, n + 1);
    // la unión corre la primera vez que el usuario usa la API en este arranque: se simula un arranque nuevo
    require('../src/routes/finance').resetPreparedUsers();
    const txs = (await c.agent.get('/api/transactions?month=2026-10')).body.transactions;
    assert.equal(txs.length, 3);
    assert.ok(txs.every((t) => t.category === 'Almuerzos'));
    assert.deepEqual(txs.map((t) => t.description).sort(), ['Semana 1', 'Semana 2', 'Semana 3']);
  });
});

describe('Versión del frontend', () => {
  test('la página trae su versión y JS/CSS con esa versión en la URL', async () => {
    const r = await request(app).get('/');
    assert.equal(r.headers['cache-control'], 'no-store');
    const v = r.text.match(/name="app-version" content="([0-9a-f]{10})"/)?.[1];
    assert.ok(v);
    assert.ok(r.text.includes(`/api.js?v=${v}`));
    assert.match((await request(app).get(`/api.js?v=${v}`)).headers['cache-control'], /immutable/);
  });

  test('un cliente viejo recibe la orden de recargar y borrar caché; uno al día no', async () => {
    const v = (await request(app).get('/')).text.match(/name="app-version" content="([0-9a-f]{10})"/)[1];
    const viejo = await request(app).get('/api/auth/csrf');
    assert.equal(viejo.headers['x-app-reload'], '1');
    assert.equal(viejo.headers['clear-site-data'], '"cache"');
    const nuevo = await request(app).get('/api/auth/csrf').set('X-App-Version', v);
    assert.equal(nuevo.headers['x-app-reload'], undefined);
    assert.equal(nuevo.headers['clear-site-data'], undefined);
  });
});

describe('Finanzas', () => {
  let c;
  before(async () => {
    c = await client();
    await c.send('post', '/api/auth/register', { name: 'Fin', email: 'fin@x.co', password: PASS });
  });

  test('flujo completo: movimientos, presupuesto, meta y resumen', async () => {
    await c.send('post', '/api/transactions', { type: 'ingreso', amount: 2000000, category: 'Salario', date: '2026-10-01' });
    await c.send('post', '/api/transactions', { type: 'gasto', amount: 300000, category: 'Comida', date: '2026-10-05' });
    await c.send('post', '/api/transactions', { type: 'gasto', amount: 100000, category: 'Transporte', date: '2026-10-06' });
    assert.equal((await c.send('put', '/api/budgets', { category: 'Comida', month: '2026-10', limit_amount: 400000 })).status, 200);

    const budgets = (await c.agent.get('/api/budgets?month=2026-10')).body.budgets;
    assert.equal(budgets[0].spent, 300000);

    const g = (await c.send('post', '/api/goals', { name: 'Moto', target: 5000000 })).body.goal;
    assert.equal((await c.send('post', `/api/goals/${g.id}/contributions`, { amount: 250000 })).body.goal.saved, 250000);
    assert.equal((await c.send('post', `/api/goals/${g.id}/contributions`, { amount: -999999 })).status, 400);

    const s = (await c.agent.get('/api/summary?month=2026-10')).body;
    assert.equal(s.income, 2000000);
    assert.equal(s.expense, 400000);
    assert.equal(s.balance, 1600000);
    assert.equal(s.trend.length, 6);
  });

  test('un gasto con una meta como categoría se suma a la meta y se resta al borrarlo', async () => {
    const g = (await c.send('post', '/api/goals', { name: 'Moto', target: 6000000 })).body.goal;
    await c.send('post', `/api/goals/${g.id}/contributions`, { amount: 100000 });
    const tx = await c.send('post', '/api/transactions', { type: 'gasto', amount: 400000, category: 'x', goal_id: g.id, date: '2026-10-07' });
    assert.equal(tx.status, 201);
    assert.equal(tx.body.transaction.category, 'Moto');
    assert.equal(tx.body.goal.saved, 500000);
    const goals = (await c.agent.get('/api/goals')).body.goals;
    assert.equal(goals.find((x) => x.id === g.id).saved, 500000);
    // no se puede retirar el dinero que entró por movimientos, y un ingreso no puede ir a una meta
    assert.equal((await c.send('post', `/api/goals/${g.id}/contributions`, { amount: -300000 })).status, 400);
    assert.equal((await c.send('post', '/api/transactions', { type: 'ingreso', amount: 1, category: 'x', goal_id: g.id, date: '2026-10-07' })).status, 400);
    await c.send('delete', `/api/transactions/${tx.body.transaction.id}`);
    assert.equal((await c.agent.get('/api/goals')).body.goals.find((x) => x.id === g.id).saved, 100000);
  });

  test('no se puede mandar dinero a la meta de otra persona', async () => {
    const o = await client();
    await o.send('post', '/api/auth/register', { name: 'Otra', email: 'otra@x.co', password: PASS });
    const og = (await o.send('post', '/api/goals', { name: 'Ajena', target: 1000 })).body.goal;
    assert.equal((await c.send('post', '/api/transactions', { type: 'gasto', amount: 1, category: 'x', goal_id: og.id, date: '2026-10-07' })).status, 404);
  });

  test('montos decimales o negativos rechazados', async () => {
    assert.equal((await c.send('post', '/api/transactions', { type: 'gasto', amount: 10.5, category: 'X', date: '2026-10-01' })).status, 400);
    assert.equal((await c.send('post', '/api/transactions', { type: 'gasto', amount: -10, category: 'X', date: '2026-10-01' })).status, 400);
  });

  test('logout cierra la sesión', async () => {
    await c.send('post', '/api/auth/logout');
    assert.equal((await c.agent.get('/api/auth/me')).status, 401);
  });
});

describe('Administración', () => {
  const db = require('../src/db');
  const del = require('../src/admin-delete');
  const add = (mail) => {
    const id = Number(db.prepare("INSERT INTO users (email, name, password_hash) VALUES (?, 'T', 'h')").run(mail).lastInsertRowid);
    db.prepare("INSERT INTO transactions (user_id, type, amount, category, date) VALUES (?, 'gasto', 1, 'c', '2026-01-01')").run(id);
    return id;
  };
  const txs = (id) => db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?').get(id).n;
  const run = (v) => { process.env.ADMIN_DELETE_USERS = v; try { del(db); } finally { delete process.env.ADMIN_DELETE_USERS; } };

  test('borra solo las cuentas pedidas, con sus datos', () => {
    const [a, b, keep] = [add('d1@x.co'), add('d2@x.co'), add('queda@x.co')];
    const before = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
    run(`${a}:d1@x.co,${b}:otro@x.co`); // un correo no cuadra → no se borra nada
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, before);
    run(`${a}:d1@x.co,${b}:d2@x.co`);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, before - 2);
    assert.deepEqual([txs(a), txs(b), txs(keep)], [0, 0, 1]);
  });

  test('registro cerrado rechaza cuentas nuevas', async () => {
    process.env.REGISTRATION_CLOSED = '1';
    try {
      const c = await client();
      const r = await c.send('post', '/api/auth/register', { name: 'Nueva', email: 'nueva@x.co', password: PASS });
      assert.equal(r.status, 403);
    } finally { delete process.env.REGISTRATION_CLOSED; }
  });
});

describe('Movimientos que se repiten', () => {
  const db = require('../src/db');
  const { dateIn, upcomingMonth, runDue } = require('../src/utils/recurring');
  let c; let uid;
  const day1 = `${new Date().getUTCFullYear() + 1}-01-31`; // fecha futura: nada se genera durante la prueba de la API
  const year = Number(day1.slice(0, 4));
  const list = async () => (await c.agent.get('/api/recurring')).body.recurring;
  const dates = (id) => db.prepare('SELECT date FROM transactions WHERE recurring_id = ? ORDER BY date').all(id).map((r) => r.date);
  const run = (today) => runDue(uid, () => null, today);
  before(async () => {
    c = await client();
    uid = (await c.send('post', '/api/auth/register', { name: 'Repite', email: 'repite@x.co', password: PASS })).body.user.id;
  });

  test('fechas: meses cortos y sin rellenar el pasado', () => {
    assert.equal(dateIn('2027-02', 31), '2027-02-28');
    assert.equal(dateIn('2028-02', 30), '2028-02-29');
    assert.equal(upcomingMonth('2026-10', 5, '2026-12-22'), '2027-01');
    assert.equal(upcomingMonth('2026-10', 22, '2026-12-22'), '2026-12');
  });

  test('se anota solo, se pone al día y nunca se duplica', async () => {
    const r = await c.send('post', '/api/transactions', { type: 'gasto', amount: 50000, category: 'Plan celular', date: day1, repeat: true });
    assert.equal(r.status, 201);
    const id = r.body.transaction.recurring_id;
    assert.deepEqual(dates(id), [day1]);
    assert.equal((await list())[0].next_date.slice(0, 7), `${year}-02`);
    assert.equal(run(`${year}-02-15`), 0); // aún no toca
    assert.equal(run(`${year}-04-30`), 3); // tres meses sin abrir la app: feb, mar y abr
    assert.equal(run(`${year}-04-30`), 0);
    assert.equal(dates(id).length, 4);
    assert.ok(dates(id).includes(`${year}-04-30`));
    // borrar uno anotado no lo vuelve a crear
    db.prepare('DELETE FROM transactions WHERE recurring_id = ? AND date = ?').run(id, `${year}-03-31`);
    assert.equal(run(`${year}-04-30`), 0);
  });

  test('editar, pausar y borrar sin tocar lo anotado', async () => {
    const [r] = await list();
    assert.equal((await c.send('patch', `/api/recurring/${r.id}`, { amount: 60000, day: 5 })).body.recurring.amount, 60000);
    assert.equal((await c.send('patch', `/api/recurring/${r.id}`, { day: 32 })).status, 400);
    await c.send('patch', `/api/recurring/${r.id}`, { active: false });
    assert.equal(run(`${year}-08-10`), 0);
    const n = db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?').get(uid).n;
    assert.equal((await c.send('delete', `/api/recurring/${r.id}`)).status, 204);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?').get(uid).n, n);
  });

  test('nadie toca los de otra persona', async () => {
    const id = (await c.send('post', '/api/transactions', { type: 'ingreso', amount: 1, category: 'Salario', date: day1, repeat: true })).body.transaction.recurring_id;
    const o = await client();
    await o.send('post', '/api/auth/register', { name: 'Ajeno', email: 'ajeno@x.co', password: PASS });
    assert.equal((await o.send('patch', `/api/recurring/${id}`, { amount: 5 })).status, 404);
    assert.equal((await o.send('delete', `/api/recurring/${id}`)).status, 404);
    assert.equal((await o.agent.get('/api/recurring')).body.recurring.length, 0);
  });

  test('borrar la meta también quita su repetición', async () => {
    const g = (await c.send('post', '/api/goals', { name: 'Moto', target: 100 })).body.goal;
    await c.send('post', '/api/transactions', { type: 'gasto', amount: 10, category: 'x', goal_id: g.id, date: day1, repeat: true });
    const n = (await list()).length;
    await c.send('delete', `/api/goals/${g.id}`);
    assert.equal((await list()).length, n - 1);
  });
});

describe('App instalable', () => {
  test('manifest, íconos y service worker', async () => {
    const m = await request(app).get('/manifest.webmanifest');
    assert.match(m.headers['content-type'], /manifest\+json/);
    for (const i of JSON.parse(m.text ?? m.body).icons) assert.equal((await request(app).get(i.src)).status, 200);
    assert.equal((await request(app).get('/sw.js')).headers['cache-control'], 'no-cache');
  });
});
