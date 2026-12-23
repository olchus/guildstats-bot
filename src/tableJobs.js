const path = require("path");
const { AttachmentBuilder } = require("discord.js");

const cache = require("./cache");
const { buildRowsFromEntries } = require("./guildstats");
const { computeEntries } = require("./history");
const { formatErrorNotice, messageOptions } = require("./notices");
const { renderPng } = require("./renderPng");
const { ensureSnapshot, CooldownError } = require("./snapshotService");
const { fetchGuildSnapshot } = require("./tibiadata");

// GS-03: przygotowanie i wysyłka tabeli dla wyzwalacza, razem z obsługą błędów.
// Bez klienta Discorda: kanał to dowolny obiekt z metodą send().

// useCache: cache PNG tylko dla !tabela i !tabela force (wymaganie GS-03).
const JOBS = {
  dailyCron: { mode: "daily", errorContext: "dailyCron", useCache: false },
  monthlyCron: { mode: "monthly", errorContext: "monthlyCron", useCache: false },
  tabela: { mode: "daily", errorContext: "command", useCache: true },
  tabelaForce: { mode: "daily", errorContext: "command", useCache: true },
  monthly: { mode: "monthly", errorContext: "command", useCache: false },
  monthlyCached: { mode: "monthly", errorContext: "command", useCache: false },
};

// Jeden Chromium naraz (serwer ma mało pamięci), a ten sam obrazek renderuje się raz.
const renders = { queue: Promise.resolve(), inFlight: new Map() };

function renderOnce(key, renderFn) {
  if (!renders.inFlight.has(key)) {
    const run = renders.queue.then(renderFn);
    renders.queue = run.catch(() => {});
    renders.inFlight.set(key, run);
    run.then(
      () => renders.inFlight.delete(key),
      () => renders.inFlight.delete(key)
    );
  }
  return renders.inFlight.get(key);
}

const EMPTY_HISTORY_MESSAGE = "Brak zapisanych danych. Użyj !tabela force.";

function formatTimestamp(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")} (${timeZone})`;
}

function historyPathOf(config) {
  return path.join(config.dataDir, "history.json");
}

function defaultFetchSnapshot(config) {
  return () =>
    fetchGuildSnapshot({
      apiUrl: config.tibiadataApiUrl,
      devUrl: config.tibiadataDevUrl,
      guildName: config.guildName,
      worldName: config.worldName,
    });
}

// Zwraca { empty: true } albo { pngBuffer, fetchedAt, cached, mode }.
async function prepareTable({ trigger, config, fetchSnapshot = defaultFetchSnapshot(config), render = renderPng, now = new Date() }) {
  const { mode, useCache } = JOBS[trigger];
  const { history, dayKey } = await ensureSnapshot({
    trigger,
    historyPath: historyPathOf(config),
    fetchSnapshot,
    now,
    timeZone: config.timezone,
  });

  if (!dayKey) return { empty: true };

  const { fetchedAt } = history.days[dayKey];
  if (useCache) {
    const hit = cache.find({ fetchedAt, mode });
    if (hit) return { pngBuffer: hit.pngBuffer, fetchedAt, cached: true, mode };
  }

  const rows = buildRowsFromEntries(computeEntries(history, dayKey), mode);
  const ts = formatTimestamp(new Date(fetchedAt), config.timezone);
  const renderKey = `${mode}|${fetchedAt}|${useCache ? "cache" : trigger}`;
  const pngBuffer = await renderOnce(renderKey, () =>
    render({
      rows,
      title: mode === "monthly" ? "GuildStats - Podsumowanie miesi\u0105ca (Exp 30 days)" : "GuildStats - Bambiki",
      ts: `Dane z: ${ts}`,
      width: config.pngWidth,
      scale: config.pngScale,
      executablePath: config.puppeteerExecutablePath,
    })
  );

  cache.set(pngBuffer, { fetchedAt, mode, createdAt: now });
  return { pngBuffer, fetchedAt, cached: false, mode };
}

function tableMessage({ pngBuffer, fetchedAt, cached, mode }, config, now) {
  const ts = formatTimestamp(new Date(fetchedAt), config.timezone);
  if (mode === "monthly") {
    return {
      content: `Miesi\u0119czne podsumowanie XP - ${ts}`,
      files: [new AttachmentBuilder(pngBuffer, { name: "guildstats-monthly.png" })],
    };
  }
  const cachedNote = cached ? ` (cache ${cache.ageText(mode, now)})` : "";
  return {
    content: `GuildStats - dane z: ${ts}${cachedNote}`,
    files: [new AttachmentBuilder(pngBuffer, { name: "guildstats.png" })],
  };
}

// Pełna obsługa wyzwalacza: tabela na kanał albo komunikat o błędzie. Nigdy nie rzuca.
async function runTableJob({ channel, trigger, config, fetchSnapshot, render, now = new Date(), log = console }) {
  const job = JOBS[trigger];
  if (!job) throw new Error(`Unknown table job: ${trigger}`);
  const alertUserId = config.alertUserId;

  try {
    const table = await prepareTable({ trigger, config, fetchSnapshot, render, now });
    if (table.empty) {
      await channel.send(messageOptions({ content: EMPTY_HISTORY_MESSAGE }));
      return;
    }
    await channel.send(messageOptions({ ...tableMessage(table, config, now) }));
  } catch (error) {
    if (error instanceof CooldownError) {
      await safeSend(channel, messageOptions({ content: error.message }), log);
      return;
    }
    log.error(`[${trigger}] ERROR:`, error);
    const content = formatErrorNotice({ context: job.errorContext, error, alertUserId });
    await safeSend(channel, messageOptions({ content, alertUserId }), log);
  }
}

async function safeSend(channel, options, log) {
  try {
    await channel.send(options);
  } catch (error) {
    log.error("Nie uda\u0142o si\u0119 wys\u0142a\u0107 komunikatu na kana\u0142:", error);
  }
}

module.exports = {
  runTableJob,
  prepareTable,
  EMPTY_HISTORY_MESSAGE,
  __testing: { formatTimestamp },
};
