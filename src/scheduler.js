const cron = require('node-cron');
const db = require('./database');
const config = require('./config');
const { esc, formatDateUz, todayStr, addDays } = require('./utils');

module.exports = (bot) => {
  // Har 15 daqiqada eslatmalarni tekshiradi
  cron.schedule(
    '*/15 * * * *',
    async () => {
      try {
        const now = new Date();
        const today = todayStr();
        const tomorrow = addDays(today, 1);

        const appts = db
          .prepare(
            `SELECT * FROM appointments
             WHERE status = 'confirmed'
               AND date IN (?, ?)
               AND (reminder_24h_sent = 0 OR reminder_2h_sent = 0)`
          )
          .all(today, tomorrow);

        for (const a of appts) {
          const [h, m] = a.time.split(':').map(Number);
          const apptDate = new Date(`${a.date}T00:00:00`);
          apptDate.setHours(h, m, 0, 0);
          const diffH = (apptDate - now) / (1000 * 60 * 60);

          const service = db
            .prepare('SELECT * FROM services WHERE id = ?')
            .get(a.service_id);
          const master = a.master_id
            ? db.prepare('SELECT * FROM masters WHERE id = ?').get(a.master_id)
            : null;

          // 24 soat oldin
          if (!a.reminder_24h_sent && diffH <= 24 && diffH > 2) {
            try {
              await bot.telegram.sendMessage(
                a.user_id,
                `⏰ <b>Eslatma!</b>\n\nNavbatingiz yaqinlashib kelmoqda:\n` +
                  `Xizmat: ${esc(service?.name || '-')}\n` +
                  `Usta: ${esc(master?.name) || "Farqi yo'q"}\n` +
                  `Sana: ${formatDateUz(a.date)}\n` +
                  `Vaqt: ${a.time}`,
                { parse_mode: 'HTML' }
              );
              db.prepare(
                'UPDATE appointments SET reminder_24h_sent = 1 WHERE id = ?'
              ).run(a.id);
            } catch (e) {
              console.error('24h eslatma xatosi:', e.message);
            }
          }

          // 2 soat oldin
          if (!a.reminder_2h_sent && diffH <= 2 && diffH > 0) {
            try {
              await bot.telegram.sendMessage(
                a.user_id,
                `⏰ <b>Eslatma!</b>\n\n2 soatdan keyin navbatingiz boshlanadi:\n` +
                  `Xizmat: ${esc(service?.name || '-')}\n` +
                  `Usta: ${esc(master?.name) || "Farqi yo'q"}\n` +
                  `Vaqt: ${a.time}`,
                { parse_mode: 'HTML' }
              );
              db.prepare(
                'UPDATE appointments SET reminder_2h_sent = 1, reminder_24h_sent = 1 WHERE id = ?'
              ).run(a.id);
            } catch (e) {
              console.error('2h eslatma xatosi:', e.message);
            }
          }
        }
      } catch (e) {
        console.error('Scheduler xatosi:', e);
      }
    },
    { timezone: config.TZ }
  );

  console.log('⏰ Scheduler ishga tushdi (har 15 daqiqada eslatmalar)');
};
