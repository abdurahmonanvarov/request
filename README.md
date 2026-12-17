# NavbatBot

Telegram orqali navbat qabul qiluvchi bot (Node.js + Telegraf + SQLite).

## O'rnatish

1. Node.js 22.13+ (yoki 24/26) o'rnatilgan bo'lsin (ichki `node:sqlite` ishlatiladi, kompilyatsiya kerak emas).
2. Papkani VS Code'da oching va terminalda:
   ```bash
   npm install
   ```
3. `.env` faylini ochib to'ldiring:
   - `BOT_TOKEN` — @BotFather'dan
   - `ADMIN_IDS` — sizning Telegram ID (@userinfobot'dan). Bir nechta bo'lsa vergul bilan: `111,222`
   - `CARD_NUMBER`, `CARD_HOLDER` — to'lov kartasi (ixtiyoriy)
4. Ishga tushiring:
   ```bash
   npm start
   ```
   Rivojlantirish uchun: `npm run dev`

## Foydalanish

- **Mijoz:** `/start` → telefon → Navbat olish → xizmat → usta → sana → vaqt → tasdiqlash
- **Admin:** `/admin` → Kutilayotganlar → tasdiqlash yoki rad etish
- Tasdiqlangach mijozga karta raqami (agar `CARD_NUMBER` berilgan bo'lsa) yuboriladi,
  keyin 24 soat va 2 soat oldin avtomatik eslatma boradi.

## Ma'lumotlarni o'zgartirish

Birinchi ishga tushganda 2 usta (Ali, Vali), 3 xizmat va ish vaqti (Du–Sha, 09:00–18:00) qo'shiladi.
O'zgartirish: `navbatbot.sqlite` ni SQLite brauzer bilan oching yoki `src/database.js` dagi seed qismini tahrirlang.
`working_hours.day_of_week`: 0=Yakshanba, 6=Shanba.
