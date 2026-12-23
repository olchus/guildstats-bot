// Discord przyjmuje wzmiankę tylko po liczbowym ID. Nick (np. @nazwa) by nikogo nie powiadomił,
// a lista allowedMentions z nieliczbowym ID mogłaby zablokować wysyłkę komunikatu o błędzie.
function alertUserIdFromEnv() {
  const value = (process.env.ALERT_USER_ID || "").trim();
  if (!value) return "";
  if (/^\d{17,20}$/.test(value)) return value;
  console.warn("ALERT_USER_ID musi by\u0107 liczbowym ID u\u017cytkownika Discorda (17-20 cyfr). Wzmianka przy b\u0142\u0119dach wy\u0142\u0105czona.");
  return "";
}

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Brak ${name} w .env`);
  return v;
}

const config = {
  discordToken: requireEnv("DISCORD_TOKEN"),
  discordChannelId: requireEnv("DISCORD_CHANNEL_ID"),

  cronSchedule: process.env.CRON_SCHEDULE || "0 13 * * *",
  monthlyCronSchedule: process.env.CRON_SCHEDULE_MONTHLY || "0 14 1 * *",
  timezone: process.env.TZ || "Europe/Warsaw",

  // źródło danych: TibiaData (docs/data-source.md)
  tibiadataApiUrl: process.env.TIBIADATA_API_URL || "https://api.tibiadata.com/v4",
  tibiadataDevUrl: process.env.TIBIADATA_DEV_URL || "https://dev.tibiadata.com/v4",
  guildName: process.env.GUILD_NAME || "Bambiki",
  worldName: process.env.WORLD_NAME || "Bona",

  // historia dziennych stanów (history.json)
  dataDir: process.env.DATA_DIR || "./data",

  // liczbowe ID użytkownika Discorda wzmiankowanego przy błędach (opcjonalne)
  alertUserId: alertUserIdFromEnv(),

  // render PNG
  pngWidth: Number(process.env.PNG_WIDTH || 980),
  pngScale: Number(process.env.PNG_SCALE || 2),
  puppeteerExecutablePath:
    process.env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/chromium",
};

module.exports = { config };
