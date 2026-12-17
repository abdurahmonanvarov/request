require("dotenv").config();
const http = require("http");
const { Telegraf } = require("telegraf");
const config = require("./config");
const db = require("./database");
const clientHandlers = require("./handlers/client");
const adminHandlers = require("./handlers/admin");
const scheduler = require("./scheduler");
const { contactKeyboard } = require("./keyboards");

if (!config.BOT_TOKEN || config.BOT_TOKEN.includes("PUT_YOUR_TOKEN")) {
  console.error("XATO: .env faylida BOT_TOKEN ni to'ldiring!");
  console.error("   @BotFather dan token oling va .env ga yozing.");
  process.exit(1);
}

if (config.ADMIN_IDS.length === 0) {
  console.warn("OGOHLANTIRISH: ADMIN_IDS bo'sh - admin xabarlari kelmaydi!");
}

const bot = new Telegraf(config.BOT_TOKEN);

// Log
bot.use(async (ctx, next) => {
  const start = Date.now();
  await next();
  console.log(
    `[${new Date().toISOString()}] ${ctx.updateType} ${Date.now() - start}ms`,
  );
});

// Handlerlar
clientHandlers(bot);
adminHandlers(bot);

// Fallback (hech qaysi handler ushlamagan matn uchun)
bot.on("text", async (ctx) => {
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(ctx.from.id);
  if (!user || !user.phone) {
    return ctx.reply(
      "Iltimos, telefon raqamingizni tasdiqlang:",
      contactKeyboard,
    );
  }
  await ctx.reply("Iltimos, menyudan foydalaning yoki /start ni bosing.");
});

// Xatolarni ushlash (bot yiqilib qolmasligi uchun)
bot.catch((err, ctx) => {
  console.error(`Xato (${ctx.updateType}):`, err.message);
});

// Buyruqlar ro'yxati
bot.telegram
  .setMyCommands([
    { command: "start", description: "Boshlash" },
    { command: "menu", description: "Asosiy menyu" },
    { command: "admin", description: "Admin panel" },
  ])
  .catch((e) => console.error("setMyCommands:", e.message));

scheduler(bot);

// Render uchun HTTP server
const PORT = process.env.PORT || 3000;
http
  .createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("NavbatBot ishlayapti!\n");
  })
  .listen(PORT, () => {
    console.log(`✅ HTTP server ${PORT}-portda ishga tushdi`);
  });

bot
  .launch()
  .then(() => console.log("✅ Bot ishga tushdi!"))
  .catch((e) => {
    console.error("Botni ishga tushirishda xato:", e);
    process.exit(1);
  });

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
