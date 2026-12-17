require('dotenv').config();

module.exports = {
  BOT_TOKEN: process.env.BOT_TOKEN,
  ADMIN_IDS: (process.env.ADMIN_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map(Number),
  TZ: process.env.TZ || 'Asia/Tashkent',
  DB_PATH: process.env.DB_PATH || 'navbatbot.sqlite',
  CARD_NUMBER: process.env.CARD_NUMBER || '',
  CARD_HOLDER: process.env.CARD_HOLDER || '',
};
