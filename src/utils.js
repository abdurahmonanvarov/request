const config = require('./config');

function isAdmin(userId) {
  return config.ADMIN_IDS.includes(Number(userId));
}

// Telegram HTML parse_mode uchun xavfsiz matn
function esc(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getDayOfWeek(dateStr) {
  return new Date(dateStr + 'T00:00:00').getDay(); // 0=Yak ... 6=Shan
}

function generateTimeSlots(start, end, step = 30) {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let cur = sh * 60 + sm;
  const stop = eh * 60 + em;
  const slots = [];
  while (cur < stop) {
    const h = Math.floor(cur / 60);
    const m = cur % 60;
    slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    cur += step;
  }
  return slots;
}

function formatDateUz(dateStr) {
  const days = [
    'Yakshanba', 'Dushanba', 'Seshanba',
    'Chorshanba', 'Payshanba', 'Juma', 'Shanba',
  ];
  const d = new Date(dateStr + 'T00:00:00');
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${d.getFullYear()} (${days[d.getDay()]})`;
}

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function todayStr() {
  return toDateStr(new Date());
}

function nowHHMM() {
  const n = new Date();
  return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

module.exports = {
  isAdmin,
  esc,
  getDayOfWeek,
  generateTimeSlots,
  formatDateUz,
  todayStr,
  nowHHMM,
  addDays,
};
