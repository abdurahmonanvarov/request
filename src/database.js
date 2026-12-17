const { DatabaseSync } = require('node:sqlite');
const config = require('./config');

const db = new DatabaseSync(config.DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT,
    phone TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS masters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    duration_min INTEGER DEFAULT 30,
    price INTEGER DEFAULT 0,
    active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS working_hours (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    master_id INTEGER NOT NULL,
    day_of_week INTEGER NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    FOREIGN KEY (master_id) REFERENCES masters(id)
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    master_id INTEGER,
    service_id INTEGER NOT NULL,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    reminder_24h_sent INTEGER DEFAULT 0,
    reminder_2h_sent INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (master_id) REFERENCES masters(id),
    FOREIGN KEY (service_id) REFERENCES services(id)
  );
`);

// ---- Boshlang'ich ma'lumotlar (faqat birinchi marta) ----
const mastersCount = db.prepare('SELECT COUNT(*) as c FROM masters').get().c;
if (mastersCount === 0) {
  const ins = db.prepare('INSERT INTO masters (name) VALUES (?)');
  ins.run('Ali');
  ins.run('Vali');
}

const servicesCount = db.prepare('SELECT COUNT(*) as c FROM services').get().c;
if (servicesCount === 0) {
  const ins = db.prepare(
    'INSERT INTO services (name, duration_min, price) VALUES (?, ?, ?)'
  );
  ins.run('Soch kesish', 30, 50000);
  ins.run("Bo'yash", 90, 150000);
  ins.run('Massaj', 60, 80000);
}

const whCount = db.prepare('SELECT COUNT(*) as c FROM working_hours').get().c;
if (whCount === 0) {
  const masters = db.prepare('SELECT id FROM masters').all();
  const ins = db.prepare(
    'INSERT INTO working_hours (master_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)'
  );
  for (const m of masters) {
    for (let d = 1; d <= 6; d++) {
      ins.run(m.id, d, '09:00', '18:00');
    }
  }
}

module.exports = db;
