const { Markup } = require('telegraf');
const db = require('../database');
const config = require('../config');
const { adminMenu, mainMenu } = require('../keyboards');
const { isAdmin, esc, formatDateUz, todayStr } = require('../utils');

module.exports = (bot) => {
  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    await ctx.reply('🔧 Admin panel:', adminMenu);
  });

  bot.hears('📋 Kutilayotganlar', async (ctx, next) => {
    if (!isAdmin(ctx.from.id)) return next();

    const appts = db
      .prepare(
        `SELECT a.*, u.name AS user_name, u.phone AS user_phone,
                s.name AS service_name, m.name AS master_name
         FROM appointments a
         LEFT JOIN users u ON u.id = a.user_id
         LEFT JOIN services s ON s.id = a.service_id
         LEFT JOIN masters m ON m.id = a.master_id
         WHERE a.status = 'pending' AND a.date >= ?
         ORDER BY a.date, a.time`
      )
      .all(todayStr());

    if (appts.length === 0) return ctx.reply("Kutilayotgan navbatlar yo'q.");

    for (const a of appts) {
      const msg =
        `⏳ <b>Kutilayotgan navbat</b> #${a.id}\n\n` +
        `Mijoz: ${esc(a.user_name || '-')} (${esc(a.user_phone || '-')})\n` +
        `Xizmat: ${esc(a.service_name)}\n` +
        `Usta: ${esc(a.master_name) || "Farqi yo'q"}\n` +
        `Sana: ${formatDateUz(a.date)}\n` +
        `Vaqt: ${a.time}`;

      const buttons = Markup.inlineKeyboard([
        [
          Markup.button.callback('✅ Tasdiqlash', `apv:${a.id}`),
          Markup.button.callback('❌ Rad etish', `apd:${a.id}`),
        ],
      ]);

      await ctx.reply(msg, { parse_mode: 'HTML', ...buttons });
    }
  });

  bot.hears('✅ Tasdiqlanganlar', async (ctx, next) => {
    if (!isAdmin(ctx.from.id)) return next();

    const appts = db
      .prepare(
        `SELECT a.*, u.name AS user_name, u.phone AS user_phone,
                s.name AS service_name, m.name AS master_name
         FROM appointments a
         LEFT JOIN users u ON u.id = a.user_id
         LEFT JOIN services s ON s.id = a.service_id
         LEFT JOIN masters m ON m.id = a.master_id
         WHERE a.status = 'confirmed' AND a.date >= ?
         ORDER BY a.date, a.time`
      )
      .all(todayStr());

    if (appts.length === 0) return ctx.reply("Tasdiqlangan navbatlar yo'q.");

    let msg = '✅ <b>Tasdiqlangan navbatlar:</b>\n\n';
    for (const a of appts) {
      msg += `#${a.id} — ${esc(a.user_name || '-')} (${esc(a.user_phone || '-')})\n`;
      msg += `   ${esc(a.service_name)} | ${esc(a.master_name || '-')}\n`;
      msg += `   ${formatDateUz(a.date)} ${a.time}\n\n`;
    }
    await ctx.reply(msg, { parse_mode: 'HTML' });
  });

  bot.hears('👥 Mijozlar', async (ctx, next) => {
    if (!isAdmin(ctx.from.id)) return next();
    const users = db
      .prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 20')
      .all();
    if (users.length === 0) return ctx.reply("Mijozlar yo'q.");
    let msg = '👥 <b>Oxirgi 20 mijoz:</b>\n\n';
    for (const u of users) {
      msg += `• ${esc(u.name || '-')} — ${esc(u.phone || '-')}\n`;
    }
    await ctx.reply(msg, { parse_mode: 'HTML' });
  });

  bot.hears('📊 Statistika', async (ctx, next) => {
    if (!isAdmin(ctx.from.id)) return next();
    const count = (where = '') =>
      db.prepare(`SELECT COUNT(*) as c FROM appointments ${where}`).get().c;
    const total = count();
    const confirmed = count("WHERE status = 'confirmed'");
    const pending = count("WHERE status = 'pending'");
    const users = db.prepare('SELECT COUNT(*) as c FROM users').get().c;

    await ctx.reply(
      `📊 <b>Statistika:</b>\n\n` +
        `Foydalanuvchilar: ${users}\n` +
        `Jami navbatlar: ${total}\n` +
        `Tasdiqlangan: ${confirmed}\n` +
        `Kutilmoqda: ${pending}`,
      { parse_mode: 'HTML' }
    );
  });

  bot.hears('⬅️ Orqaga', async (ctx, next) => {
    if (!isAdmin(ctx.from.id)) return next();
    await ctx.reply('Asosiy menyu:', mainMenu);
  });

  // --- Tasdiqlash ---
  bot.action(/^apv:(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q");

    const apptId = Number(ctx.match[1]);
    const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(apptId);
    if (!appt) return ctx.answerCbQuery('Topilmadi');
    if (appt.status !== 'pending')
      return ctx.answerCbQuery('Allaqachon ishlangan');

    db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(
      'confirmed',
      apptId
    );

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(appt.user_id);
    const service = db
      .prepare('SELECT * FROM services WHERE id = ?')
      .get(appt.service_id);
    const master = appt.master_id
      ? db.prepare('SELECT * FROM masters WHERE id = ?').get(appt.master_id)
      : null;

    await ctx.editMessageText(
      `✅ Tasdiqlandi #${apptId}\n\n` +
        `Mijoz: ${user?.name || '-'} (${user?.phone || '-'})\n` +
        `Xizmat: ${service?.name || '-'}\n` +
        `Usta: ${master?.name || "Farqi yo'q"}\n` +
        `Vaqt: ${formatDateUz(appt.date)} ${appt.time}`
    );

    let paymentInfo = '';
    if (config.CARD_NUMBER) {
      paymentInfo =
        `\n💳 <b>To'lov uchun karta:</b>\n` +
        `<code>${esc(config.CARD_NUMBER)}</code>\n` +
        `${esc(config.CARD_HOLDER)}\n` +
        `Miqdor: <b>${service?.price || 0} so'm</b>\n\n` +
        `To'lovni amalga oshirib, adminga xabar bering.\n`;
    }

    try {
      await bot.telegram.sendMessage(
        appt.user_id,
        `✅ <b>Navbatingiz tasdiqlandi!</b>\n\n` +
          `Xizmat: ${esc(service?.name || '-')}\n` +
          `Usta: ${esc(master?.name) || "Farqi yo'q"}\n` +
          `Sana: ${formatDateUz(appt.date)}\n` +
          `Vaqt: ${appt.time}\n` +
          paymentInfo +
          `\n⏰ Eslatma yuboramiz.`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {
      console.error('Mijozga xabar yuborilmadi:', e.message);
    }

    await ctx.answerCbQuery('Tasdiqlandi');
  });

  // --- Rad etish ---
  bot.action(/^apd:(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCbQuery("Ruxsat yo'q");

    const apptId = Number(ctx.match[1]);
    const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(apptId);
    if (!appt) return ctx.answerCbQuery('Topilmadi');
    if (appt.status !== 'pending')
      return ctx.answerCbQuery('Allaqachon ishlangan');

    db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(
      'rejected',
      apptId
    );

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(appt.user_id);
    const service = db
      .prepare('SELECT * FROM services WHERE id = ?')
      .get(appt.service_id);

    await ctx.editMessageText(
      `❌ Rad etildi #${apptId}\n\n` +
        `Mijoz: ${user?.name || '-'} (${user?.phone || '-'})\n` +
        `Xizmat: ${service?.name || '-'}\n` +
        `Vaqt: ${formatDateUz(appt.date)} ${appt.time}`
    );

    try {
      await bot.telegram.sendMessage(
        appt.user_id,
        `❌ <b>Afsuski, navbatingiz rad etildi.</b>\n\n` +
          `Xizmat: ${esc(service?.name || '-')}\n` +
          `Sana: ${formatDateUz(appt.date)}\n` +
          `Vaqt: ${appt.time}\n\n` +
          `Boshqa vaqtni tanlashingiz mumkin.`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {
      console.error('Mijozga xabar yuborilmadi:', e.message);
    }

    await ctx.answerCbQuery('Rad etildi');
  });
};
