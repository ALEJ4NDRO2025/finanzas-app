'use strict';
// Borrado definitivo de cuentas por el dueño de la app.
// Se activa con ADMIN_DELETE_USERS="id:correo,id:correo". Se exige que id Y correo coincidan
// en todas: si una sola no cuadra, no se borra nada. Todo ocurre en una transacción.
// Los movimientos, presupuestos, metas, bolsillos y sesiones caen en cascada con la cuenta.
module.exports = function adminDeleteUsers(db) {
  const raw = process.env.ADMIN_DELETE_USERS?.trim();
  if (!raw) return;
  const wanted = raw.split(',').map((s) => {
    const m = /^(\d+):(\S+@\S+)$/.exec(s.trim());
    return m && { id: Number(m[1]), email: m[2].toLowerCase() };
  });
  if (wanted.some((w) => !w)) { console.warn('BORRADO cancelado: ADMIN_DELETE_USERS mal escrita'); return; }
  const find = db.prepare('SELECT 1 FROM users WHERE id = ? AND email = ?');
  const missing = wanted.filter((w) => !find.get(w.id, w.email));
  if (missing.length === wanted.length) return; // ya se borraron en un arranque anterior
  if (missing.length) { console.warn(`BORRADO cancelado: no coinciden ${missing.map((w) => `#${w.id}`).join(', ')}`); return; }
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const w of wanted) {
      db.prepare('DELETE FROM users WHERE id = ? AND email = ?').run(w.id, w.email);
      db.prepare('DELETE FROM audit_log WHERE user_id = ?').run(w.id);
      db.prepare('DELETE FROM login_attempts WHERE instr(key, ?) > 0').run(`:${w.email}`);
    }
    db.prepare('INSERT INTO audit_log (user_id, event) VALUES (NULL, ?)').run(`admin_delete:${wanted.map((w) => w.id).join('-')}`);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); console.error('BORRADO falló, no se borró nada:', e.message); return; }
  const left = db.prepare('SELECT id FROM users ORDER BY id').all().map((u) => `#${u.id}`).join(', ');
  console.log(`BORRADO listo: ${wanted.map((w) => `#${w.id}`).join(', ')} | quedan: ${left || 'ninguna'}`);
};
