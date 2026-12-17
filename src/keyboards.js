const { Markup } = require('telegraf');

const mainMenu = Markup.keyboard([
  ['📅 Navbat olish', '🗓 Mening navbatlarim'],
  ['❌ Navbatni bekor qilish'],
]).resize();

const adminMenu = Markup.keyboard([
  ['📋 Kutilayotganlar', '✅ Tasdiqlanganlar'],
  ['👥 Mijozlar', '📊 Statistika'],
  ['⬅️ Orqaga'],
]).resize();

const contactKeyboard = Markup.keyboard([
  [Markup.button.contactRequest('📱 Telefon raqamni yuborish')],
]).resize();

module.exports = { mainMenu, adminMenu, contactKeyboard };
