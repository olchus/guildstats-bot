const fs = require("fs");
const { Client, GatewayIntentBits } = require("discord.js");
const cron = require("node-cron");

const { resolveCommand } = require("./commands");
const { config } = require("./config");
const { messageOptions } = require("./notices");
const { runTableJob } = require("./tableJobs");

// Tylko podłączenie: crony i komendy. Logika jest w tableJobs.js (GS-03).

async function runOnConfiguredChannel(trigger) {
  try {
    const channel = await client.channels.fetch(config.discordChannelId);
    await runTableJob({ channel, trigger, config });
  } catch (e) {
    console.error(`[${trigger}] CRON ERROR:`, e?.message || e);
  }
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

client.once("ready", () => {
  console.log(`Bot online jako: ${client.user.tag}`);
  console.log(`Zaplanowano wysy\u0142k\u0119: "${config.cronSchedule}" (${config.timezone})`);
  console.log(`Miesi\u0119czny raport: "${config.monthlyCronSchedule}" (${config.timezone})`);
  console.log(`Historia: ${config.dataDir}`);

  try {
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.accessSync(config.dataDir, fs.constants.W_OK);
  } catch (e) {
    console.error(`Brak dost\u0119pu do zapisu w katalogu historii ${config.dataDir}:`, e?.message || e);
  }

  cron.schedule(config.cronSchedule, () => runOnConfiguredChannel("dailyCron"), { timezone: config.timezone });
  cron.schedule(config.monthlyCronSchedule, () => runOnConfiguredChannel("monthlyCron"), {
    timezone: config.timezone,
  });
});

client.on("messageCreate", async (msg) => {
  if (msg.author.bot) return;

  const command = resolveCommand({ content: msg.content, authorId: msg.author.id, ownerId: config.alertUserId });
  if (!command) return;
  const { trigger, notice } = command;

  try {
    await msg.channel.send(messageOptions({ content: notice }));
    await runTableJob({ channel: msg.channel, trigger, config });
  } catch (e) {
    console.error(`[${trigger}] COMMAND ERROR:`, e);
  }
});

client.login(config.discordToken);
