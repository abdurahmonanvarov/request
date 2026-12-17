const { Markup } = require('telegraf');
const db = require('../database');
const config = require('../config');
const { mainMenu, contactKeyboard } = require('../keyboards');
const {
  esc,
  getDayOfWeek,
  generateTimeSlots,
  formatDateUz,
  todayStr,
  nowHHMM,
  addDays,
} = require('../utils');

async function notifyAdmins(bot, text, extra = {}) {
  for (const adminId of config.ADMIN_IDS) {
    try {
      await bot.telegram.sendMessage(adminId, text, extra);
    } catch (e) {
      console.error(`Admin ${adminId} ga yuborilmadi:`, e.message);
    }
  }
}


// ---- Bo'sh vaqt / usta hisoblash ----

// Bitta usta shu kunda ishlaydigan va band bo'lmagan vaqtlar
function masterFreeSlots(masterId, dateStr) {
  const wh = db
    .prepare(
      'SELECT * FROM working_hours WHERE master_id = ? AND day_of_week = ?'
    )
    .get(masterId, getDayOfWeek(dateStr));
  if (!wh) return [];

  let slots = generateTimeSlots(wh.start_time, wh.end_time, 30);

  if (dateStr === todayStr()) {
    const now = nowHHMM();
    slots = slots.filter((t) => t > now);
  }

  const booked = db
    .prepare(
      `SELECT time FROM appointments
       WHERE master_id = ? AND date = ? AND status IN ('pending','confirmed')`
    )
    .all(masterId, dateStr)
    .map((r) => r.time);

  return slots.filter((t) => !booked.includes(t));
}

function activeMasters() {
  return db.prepare('SELECT * FROM masters WHERE active = 1').all();
}

// Kamida bitta usta bo'sh bo'lgan barcha vaqtlar (saralangan)
function getFreeSlots(dateStr) {
  const set = new Set();
  for (const m of activeMasters()) {
    for (const t of masterFreeSlots(m.id, dateStr)) set.add(t);
  }
  return [...set].sort();
}

// Shu sana va vaqtda bo'sh ustalar
function getFreeMasters(dateStr, timeStr) {
  return activeMasters().filter((m) =>
    masterFreeSlots(m.id, dateStr).includes(timeStr)
  );
}

function isMasterFree(masterId, dateStr, timeStr) {
  return masterFreeSlots(masterId, dateStr).includes(timeStr);
}

module.exports = (bot) => {
  // /start
  bot.start(async (ctx) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.from.id);
    if (!user || !user.phone) {
      return ctx.reply(
        `Assalomu alaykum, ${ctx.from.first_name}! 👋\n\n` +
          `Navbat olish uchun telefon raqamingizni tasdiqlang:`,
        contactKeyboard
      );
    }
    await ctx.reply('Asosiy menyu:', mainMenu);
  });

  // /menu
  bot.command('menu', async (ctx) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.from.id);
    if (!user || !user.phone) {
      return ctx.reply('Avval telefon raqamingizni yuboring:', contactKeyboard);
    }
    await ctx.reply('Asosiy menyu:', mainMenu);
  });

  // Contact qabul qilish
  bot.on('contact', async (ctx) => {
    const contact = ctx.message.contact;
    if (contact.user_id !== ctx.from.id) {
      return ctx.reply("Iltimos, o'zingizning raqamingizni yuboring.");
    }
    const name = [ctx.from.first_name, ctx.from.last_name]
      .filter(Boolean)
      .join(' ');
    db.prepare(
      `INSERT INTO users (id, name, phone) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, phone = excluded.phone`
    ).run(ctx.from.id, name, contact.phone_number);

    await ctx.reply('✅ Raqamingiz saqlandi!', mainMenu);
  });

  // Mening navbatlarim
  bot.hears('🗓 Mening navbatlarim', async (ctx) => {
    const appts = db
      .prepare(
        `SELECT a.*, s.name AS service_name, m.name AS master_name
         FROM appointments a
         LEFT JOIN services s ON s.id = a.service_id
         LEFT JOIN masters m ON m.id = a.master_id
         WHERE a.user_id = ? AND a.status IN ('pending','confirmed')
           AND a.date >= ?
         ORDER BY a.date, a.time`
      )
      .all(ctx.from.id, todayStr());

    if (appts.length === 0) return ctx.reply("Sizda faol navbatlar yo'q.");

    let msg = '🗓 <b>Sizning navbatlaringiz:</b>\n\n';
    for (const a of appts) {
      const emoji = a.status === 'pending' ? '⏳' : '✅';
      const status = a.status === 'pending' ? 'Kutilmoqda' : 'Tasdiqlangan';
      msg += `${emoji} <b>${esc(a.service_name)}</b>\n`;
      msg += `   Usta: ${esc(a.master_name) || "Farqi yo'q"}\n`;
      msg += `   Vaqt: ${formatDateUz(a.date)} ${a.time}\n`;
      msg += `   Holat: ${status}\n\n`;
    }
    await ctx.reply(msg, { parse_mode: 'HTML' });
  });

  // Navbat olish
  bot.hears('📅 Navbat olish', async (ctx) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.from.id);
    if (!user || !user.phone) {
      return ctx.reply('Avval telefon raqamingizni yuboring:', contactKeyboard);
    }
    const services = db.prepare('SELECT * FROM services WHERE active = 1').all();
    if (services.length === 0) return ctx.reply("Hozircha xizmatlar yo'q.");
    const buttons = services.map((s) => [
      Markup.button.callback(`${s.name} — ${s.price} so'm`, `svc:${s.id}`),
    ]);
    await ctx.reply('📅 <b>Xizmatni tanlang:</b>', {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard(buttons),
    });
  });

  // Bekor qilish ro'yxati
  bot.hears('❌ Navbatni bekor qilish', async (ctx) => {
    const appts = db
      .prepare(
        `SELECT a.*, s.name AS service_name
         FROM appointments a
         LEFT JOIN services s ON s.id = a.service_id
         WHERE a.user_id = ? AND a.status IN ('pending','confirmed')
           AND a.date >= ?
         ORDER BY a.date, a.time`
      )
      .all(ctx.from.id, todayStr());

    if (appts.length === 0) return ctx.reply("Bekor qiladigan navbatingiz yo'q.");

    const buttons = appts.map((a) => [
      Markup.button.callback(
        `${a.service_name} — ${formatDateUz(a.date)} ${a.time}`,
        `cnl:${a.id}`
      ),
    ]);
    await ctx.reply(
      "Bekor qilmoqchi bo'lgan navbatni tanlang:",
      Markup.inlineKeyboard(buttons)
    );
  });

  // --- xizmat tanlandi -> sana tanlash ---
  bot.action(/^svc:(\d+)$/, async (ctx) => {
    const serviceId = Number(ctx.match[1]);
    const service = db
      .prepare('SELECT * FROM services WHERE id = ? AND active = 1')
      .get(serviceId);
    if (!service) return ctx.answerCbQuery('Xizmat topilmadi');

    const buttons = [];
    const today = todayStr();
    for (let i = 0; i < 7; i++) {
      const dateStr = addDays(today, i);
      buttons.push([
        Markup.button.callback(
          formatDateUz(dateStr),
          `dt:${serviceId}:${dateStr}`
        ),
      ]);
    }
    buttons.push([Markup.button.callback('⬅️ Orqaga', 'back:services')]);

    await ctx.editMessageText(
      `Xizmat: <b>${esc(service.name)}</b>\n\nSanani tanlang:`,
      { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) }
    );
    await ctx.answerCbQuery();
  });

  bot.action('back:services', async (ctx) => {
    const services = db.prepare('SELECT * FROM services WHERE active = 1').all();
    const buttons = services.map((s) => [
      Markup.button.callback(`${s.name} — ${s.price} so'm`, `svc:${s.id}`),
    ]);
    await ctx.editMessageText('📅 <b>Xizmatni tanlang:</b>', {
      parse_mode: 'HTML',
      ...Markup.inlineKeyboard(buttons),
    });
    await ctx.answerCbQuery();
  });

  // --- sana tanlandi -> vaqt tanlash (hech bo'lmasa bitta usta bo'sh vaqtlar) ---
  bot.action(/^dt:(\d+):(\d{4}-\d{2}-\d{2})$/, async (ctx) => {
    const serviceId = Number(ctx.match[1]);
    const dateStr = ctx.match[2];

    const slots = getFreeSlots(dateStr);
    if (slots.length === 0)
      return ctx.answerCbQuery("Bu kunda bo'sh vaqt yo'q", { show_alert: true });

    const buttons = [];
    for (let i = 0; i < slots.length; i += 3) {
      buttons.push(
        slots
          .slice(i, i + 3)
          .map((t) =>
            Markup.button.callback(t, `tm:${serviceId}:${dateStr}:${t}`)
          )
      );
    }
    buttons.push([Markup.button.callback('⬅️ Orqaga', `svc:${serviceId}`)]);

    await ctx.editMessageText(
      `Sana: <b>${formatDateUz(dateStr)}</b>\n\nVaqtni tanlang:`,
      { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) }
    );
    await ctx.answerCbQuery();
  });

  // --- vaqt tanlandi -> shu vaqtda bo'sh ustalar ---
  bot.action(/^tm:(\d+):(\d{4}-\d{2}-\d{2}):(\d{2}:\d{2})$/, async (ctx) => {
    const serviceId = Number(ctx.match[1]);
    const dateStr = ctx.match[2];
    const timeStr = ctx.match[3];

    const masters = getFreeMasters(dateStr, timeStr);
    if (masters.length === 0) {
      await ctx.answerCbQuery(
        'Afsus, bu vaqt band bo\'lib qoldi. Boshqa vaqtni tanlang.',
        { show_alert: true }
      );
      // vaqtlar ro'yxatini yangilab ko'rsatamiz
      const slots = getFreeSlots(dateStr);
      if (slots.length === 0) {
        return ctx.editMessageText("Bu kunda bo'sh vaqt qolmadi.");
      }
      const rows = [];
      for (let i = 0; i < slots.length; i += 3) {
        rows.push(
          slots
            .slice(i, i + 3)
            .map((t) =>
              Markup.button.callback(t, `tm:${serviceId}:${dateStr}:${t}`)
            )
        );
      }
      rows.push([Markup.button.callback('⬅️ Orqaga', `svc:${serviceId}`)]);
      return ctx.editMessageText(
        `Sana: <b>${formatDateUz(dateStr)}</b>\n\nVaqtni tanlang:`,
        { parse_mode: 'HTML', ...Markup.inlineKeyboard(rows) }
      );
    }

    const buttons = masters.map((m) => [
      Markup.button.callback(
        m.name,
        `mst:${serviceId}:${dateStr}:${timeStr}:${m.id}`
      ),
    ]);
    buttons.push([
      Markup.button.callback('⬅️ Orqaga', `dt:${serviceId}:${dateStr}`),
    ]);

    await ctx.editMessageText(
      `Sana: <b>${formatDateUz(dateStr)}</b>\n` +
        `Vaqt: <b>${timeStr}</b>\n\n` +
        `Shu vaqtda bo'sh ustalar:`,
      { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) }
    );
    await ctx.answerCbQuery();
  });

  // --- usta tanlandi -> tasdiqlash so'rovi ---
  bot.action(
    /^mst:(\d+):(\d{4}-\d{2}-\d{2}):(\d{2}:\d{2}):(\d+)$/,
    async (ctx) => {
      const serviceId = Number(ctx.match[1]);
      const dateStr = ctx.match[2];
      const timeStr = ctx.match[3];
      const masterId = Number(ctx.match[4]);

      const service = db
        .prepare('SELECT * FROM services WHERE id = ?')
        .get(serviceId);
      const master = db
        .prepare('SELECT * FROM masters WHERE id = ?')
        .get(masterId);
      if (!service || !master) return ctx.answerCbQuery('Topilmadi');

      if (!isMasterFree(masterId, dateStr, timeStr)) {
        return ctx.answerCbQuery(
          "Afsus, bu usta shu vaqtda band bo'lib qoldi. Orqaga qaytib boshqasini tanlang.",
          { show_alert: true }
        );
      }

      const buttons = [
        [
          Markup.button.callback(
            '✅ Tasdiqlash',
            `cf:${serviceId}:${masterId}:${dateStr}:${timeStr}`
          ),
          Markup.button.callback('❌ Bekor qilish', 'cancel_booking'),
        ],
        [
          Markup.button.callback(
            '⬅️ Orqaga',
            `tm:${serviceId}:${dateStr}:${timeStr}`
          ),
        ],
      ];

      await ctx.editMessageText(
        `📋 <b>Tasdiqlaysizmi?</b>\n\n` +
          `Xizmat: ${esc(service.name)}\n` +
          `Usta: ${esc(master.name)}\n` +
          `Sana: ${formatDateUz(dateStr)}\n` +
          `Vaqt: ${timeStr}\n` +
          `Narx: ${service.price} so'm`,
        { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) }
      );
      await ctx.answerCbQuery();
    }
  );

  bot.action('cancel_booking', async (ctx) => {
    await ctx.editMessageText('❌ Navbat olish bekor qilindi.');
    await ctx.answerCbQuery();
  });

  // --- tasdiqlash: navbat yaratish ---
  bot.action(
    /^cf:(\d+):(\d+):(\d{4}-\d{2}-\d{2}):(\d{2}:\d{2})$/,
    async (ctx) => {
      const serviceId = Number(ctx.match[1]);
      const masterId = Number(ctx.match[2]);
      const dateStr = ctx.match[3];
      const timeStr = ctx.match[4];
      const userId = ctx.from.id;

      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
      if (!user || !user.phone)
        return ctx.answerCbQuery('Avval telefon raqamingizni tasdiqlang', {
          show_alert: true,
        });

      const existing = db
        .prepare(
          `SELECT id FROM appointments
           WHERE master_id = ? AND date = ? AND time = ?
             AND status IN ('pending','confirmed')`
        )
        .get(masterId, dateStr, timeStr);
      if (existing)
        return ctx.answerCbQuery('Afsus, bu vaqt band. Boshqa vaqt tanlang.', {
          show_alert: true,
        });

      const service = db
        .prepare('SELECT * FROM services WHERE id = ?')
        .get(serviceId);
      const master = db
        .prepare('SELECT * FROM masters WHERE id = ?')
        .get(masterId);
      if (!service || !master) return ctx.answerCbQuery('Topilmadi');

      const result = db
        .prepare(
          `INSERT INTO appointments (user_id, master_id, service_id, date, time, status)
           VALUES (?, ?, ?, ?, ?, 'pending')`
        )
        .run(userId, masterId, serviceId, dateStr, timeStr);

      const apptId = result.lastInsertRowid;

      await ctx.editMessageText(
        `✅ <b>Navbatingiz qabul qilindi!</b>\n\n` +
          `Xizmat: ${esc(service.name)}\n` +
          `Usta: ${esc(master.name)}\n` +
          `Sana: ${formatDateUz(dateStr)}\n` +
          `Vaqt: ${timeStr}\n\n` +
          `⏳ Admin tasdiqlagach sizga xabar beramiz.`,
        { parse_mode: 'HTML' }
      );
      await ctx.answerCbQuery();

      const adminButtons = Markup.inlineKeyboard([
        [
          Markup.button.callback('✅ Tasdiqlash', `apv:${apptId}`),
          Markup.button.callback('❌ Rad etish', `apd:${apptId}`),
        ],
      ]);

      await notifyAdmins(
        bot,
        `🔔 <b>Yangi navbat!</b>\n\n` +
          `Mijoz: ${esc(user.name || ctx.from.first_name)} (${esc(user.phone)})\n` +
          `Xizmat: ${esc(service.name)}\n` +
          `Usta: ${esc(master.name)}\n` +
          `Sana: ${formatDateUz(dateStr)}\n` +
          `Vaqt: ${timeStr}\n\n` +
          `Navbat ID: #${apptId}`,
        { parse_mode: 'HTML', ...adminButtons }
      );
    }
  );

  // --- mijoz navbatni bekor qiladi ---
  bot.action(/^cnl:(\d+)$/, async (ctx) => {
    const apptId = Number(ctx.match[1]);
    const appt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(apptId);
    if (!appt) return ctx.answerCbQuery('Topilmadi');
    if (appt.user_id !== ctx.from.id)
      return ctx.answerCbQuery('Bu sizning navbatingiz emas');
    if (appt.status === 'cancelled')
      return ctx.answerCbQuery('Allaqachon bekor qilingan');

    db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(
      'cancelled',
      apptId
    );

    await ctx.editMessageText('❌ Navbat bekor qilindi.');
    await ctx.answerCbQuery('Bekor qilindi');

    const service = db
      .prepare('SELECT * FROM services WHERE id = ?')
      .get(appt.service_id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ctx.from.id);

    await notifyAdmins(
      bot,
      `🚫 <b>Navbat bekor qilindi</b>\n\n` +
        `Mijoz: ${esc(user?.name || '-')} (${esc(user?.phone || '-')})\n` +
        `Xizmat: ${esc(service?.name || '-')}\n` +
        `Sana: ${formatDateUz(appt.date)} ${appt.time}\n` +
        `Navbat ID: #${apptId}`,
      { parse_mode: 'HTML' }
    );
  });
};
