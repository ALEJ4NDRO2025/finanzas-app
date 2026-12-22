'use strict';
// Movimientos que se repiten cada mes. No hay tarea programada: cuando la persona abre la app se anotan
// los que ya tocaban. Así da igual si el servidor estuvo apagado ese día: se pone al día solo.
const db = require('../db');
const { todayCO } = require('./periods');

const nextMonth = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7); };
// Día 31 en un mes corto → el último día de ese mes.
function dateIn(month, day) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
}
// Primer mes, desde `from`, cuya fecha todavía no ha pasado.
function upcomingMonth(from, day, today = todayCO()) {
  let m = from;
  while (dateIn(m, day) < today) m = nextMonth(m);
  return m;
}

const due = db.prepare('SELECT * FROM recurring WHERE user_id = ? AND active = 1 AND next_month <= ?');
const insert = db.prepare(`INSERT OR IGNORE INTO transactions
  (user_id, type, amount, category, description, date, goal_id, pocket_id, recurring_id, recurring_month) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const advance = db.prepare('UPDATE recurring SET next_month = ? WHERE id = ?');

// pocketFor(r): bolsillo por defecto si el suyo ya no existe.
// Dos seguros contra duplicados: next_month avanza en la misma transacción, y (recurring_id, recurring_month) es único.
function runDue(userId, pocketFor, today = todayCO()) {
  const rows = due.all(userId, today.slice(0, 7)).filter((r) => dateIn(r.next_month, r.day) <= today);
  if (!rows.length) return 0;
  let n = 0;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const r of rows) {
      let m = r.next_month;
      for (; dateIn(m, r.day) <= today; m = nextMonth(m)) {
        n += Number(insert.run(userId, r.type, r.amount, r.category, r.description, dateIn(m, r.day), r.goal_id, r.pocket_id ?? pocketFor(r), r.id, m).changes);
      }
      advance.run(m, r.id);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return n;
}

module.exports = { nextMonth, dateIn, upcomingMonth, runDue };
