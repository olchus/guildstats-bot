// GS-06 [e2e] K7 i przypadki brzegowe: exp 7 i 30 dni z niepełnej historii.
// Lokalny serwer TibiaData (127.0.0.1), historia w katalogu tymczasowym, prawdziwy kod
// z src/ i render PNG w Chromium z pakietu puppeteer. Bez Discorda: kanał to obiekt z send().
// Podmieniamy tylko Date, setTimeout zostaje prawdziwy.
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const puppeteer = require("puppeteer");

const { runTableJob } = require("../../src/tableJobs");
const { renderPng } = require("../../src/renderPng");

jest.setTimeout(120000);

const OUTPUT_DIR = path.join(__dirname, "..", "..", "test-output");
const ALERT_ID = "123456789012345678";
const NO_MENTIONS = { parse: [], users: [] };

// Dzień D: 1. dnia miesiąca, cron dzienny 13:00, miesięczny 14:00 (Warszawa, UTC+1).
const TODAY = "2027-01-01";
const DAILY_TIME = new Date("2027-01-01T12:00:09Z");
const MONTHLY_TIME = new Date("2027-01-01T13:00:00Z");
const DAILY_TS = "2027-01-01 13:00:09 (Europe/Warsaw)";

const REAL_TIMERS = [
  "hrtime", "nextTick", "performance", "queueMicrotask", "requestAnimationFrame",
  "cancelAnimationFrame", "requestIdleCallback", "cancelIdleCallback", "setImmediate",
  "clearImmediate", "setInterval", "clearInterval", "setTimeout", "clearTimeout",
];

const M = 1000000;
const todayExp = (level) => level * 10 * M + 123;

// past: { ile dni temu: przyrost od tamtego dnia do dziś }. null = exp nieznany,
// brak klucza = osoby nie ma w stanie z tego dnia.
const PEOPLE = [
  // Pełny tydzień i 9 dni historii.
  { name: "Ancia Meria", level: 722, past: { 9: 25 * M, 8: 24 * M, 7: 20 * M, 6: 19 * M, 5: 18 * M, 4: 17 * M, 3: 16 * M, 2: 12 * M, 1: 9 * M } },
  { name: "Yeti Lesny", level: 800, past: { 9: 40 * M, 8: 35 * M, 7: 30 * M, 6: 29 * M, 5: 28 * M, 4: 27 * M, 3: 26 * M, 2: 15 * M, 1: 5 * M } },
  { name: "Zorro Wielki Rycerz", level: 1428, past: { 9: 90 * M, 8: 50 * M, 7: 7 * M, 6: 6 * M, 5: 5 * M, 4: 4 * M, 3: 3 * M, 2: 2 * M, 1: 1 * M } },
  { name: "Brzydal Pechowy", level: 500, past: { 9: 2 * M, 8: 1 * M, 7: -1 * M, 6: 3 * M, 5: 3 * M, 4: 3 * M, 3: 3 * M, 2: 3 * M, 1: -3 * M } },
  // Niepełne 7 dni: bot zna osobę dopiero od D-3.
  { name: "Kawaiii Panda", level: 300, past: { 3: 60 * M, 2: 10 * M, 1: 2 * M } },
  // Wypadła z rankingu i wróciła: w oknie 7 dni zna ją tylko D-1, w oknie 30 dni także D-8.
  { name: "Kagar", level: 250, past: { 8: 30.5 * M, 7: null, 6: null, 1: 400000 } },
  // exp null do D-7 włącznie, znany od D-6.
  { name: "Delix Cane", level: 511, past: { 9: null, 8: null, 7: null, 6: 1234567, 5: 900000, 4: 800000, 3: 700000, 2: 600000, 1: 111111 } },
  // Poza tabelą: bez zmian od wczoraj, pierwszy raz dziś, bez miejsca w rankingu.
  { name: "Zero Wczoraj", level: 400, past: { 9: 5 * M, 7: 4 * M, 1: 0 } },
  { name: "Nowy Dzisiaj", level: 350, past: {} },
  { name: "Bez Danych", level: 150, vocation: "None", past: { 9: null, 7: null, 1: null } },
];

const DAILY_HEADER = ["Nick", "Lvl", "Exp yesterday", "Exp 7 days", "Exp 30 days"];
const MONTHLY_HEADER = ["Nick", "Lvl", "Exp 30 days"];

const EXPECTED_DAILY = [
  DAILY_HEADER,
  ["\u{1F947} Ancia Meria", "722", "+9,000,000", "+20,000,000", "+25,000,000"],
  ["\u{1F948} Yeti Lesny", "800", "+5,000,000", "+30,000,000", "+40,000,000"],
  ["\u{1F949} Kawaiii Panda", "300", "+2,000,000", "+60,000,000", "+60,000,000"],
  ["Zorro Wielki Rycerz", "1,428", "+1,000,000", "+7,000,000", "+90,000,000"],
  ["Kagar", "250", "+400,000", "+400,000", "+30,500,000"],
  ["Delix Cane", "511", "+111,111", "+1,234,567", "+1,234,567"],
  ["\u2620\uFE0F Brzydal Pechowy", "500", "-3,000,000", "-1,000,000", "+2,000,000"],
];

const EXPECTED_MONTHLY = [
  MONTHLY_HEADER,
  ["\u{1F947} Zorro Wielki Rycerz", "1,428", "+90,000,000"],
  ["\u{1F948} Kawaiii Panda", "300", "+60,000,000"],
  ["\u{1F949} Yeti Lesny", "800", "+40,000,000"],
  ["Kagar", "250", "+30,500,000"],
  ["Ancia Meria", "722", "+25,000,000"],
  ["Brzydal Pechowy", "500", "+2,000,000"],
  ["Delix Cane", "511", "+1,234,567"],
];

function shiftDay(key, days) {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

function historyOf(people) {
  const backs = [...new Set(people.flatMap((p) => Object.keys(p.past).map(Number)))].sort((a, b) => b - a);
  const days = {};
  for (const back of backs) {
    const key = shiftDay(TODAY, -back);
    days[key] = {
      fetchedAt: `${key}T12:00:05.000Z`,
      members: people
        .filter((p) => back in p.past)
        .map((p) => ({
          name: p.name,
          level: p.level,
          vocation: p.vocation ?? "Elite Knight",
          exp: p.past[back] === null ? null : todayExp(p.level) - p.past[back],
        })),
    };
  }
  return { days };
}

// ---------- lokalny serwer TibiaData v4 ----------
let server;
let baseUrl;
let requests = [];
let route;

function okRoute(people) {
  return (url) => {
    if (url === "/api/v4/guild/Bambiki") {
      const members = people.map((p) => ({ name: p.name, level: p.level, vocation: p.vocation ?? "Elite Knight" }));
      return { status: 200, body: { guild: { name: "Bambiki", world: "Bona", members } } };
    }
    if (url === "/dev/v4/highscores/Bona/experience/knights/1") {
      const list = people
        .filter((p) => !p.vocation)
        .map((p) => ({ name: p.name, level: p.level, vocation: "Elite Knight", value: todayExp(p.level) }))
        .sort((a, b) => b.value - a.value);
      return {
        status: 200,
        body: { highscores: { highscore_list: list, highscore_page: { current_page: 1, total_pages: 1 } } },
      };
    }
    return { status: 404, body: {} };
  };
}
const downRoute = () => ({ status: 503, body: { error: "maintenance" } });

let dataDir;
let renders;
const historyPath = () => path.join(dataDir, "history.json");
const readHistory = () => fs.readFileSync(historyPath(), "utf8");
const writeHistory = (history) => fs.writeFileSync(historyPath(), JSON.stringify(history));

function resetModules() {
  require("../../src/snapshotService").__testing.resetState();
  require("../../src/tibiadata").__testing.resetThrottle();
  require("../../src/cache").clear();
}

async function run(trigger) {
  const channel = { send: jest.fn().mockResolvedValue(undefined) };
  const log = { error: jest.fn(), warn: jest.fn(), log: jest.fn() };
  const config = {
    dataDir,
    timezone: "Europe/Warsaw",
    alertUserId: ALERT_ID,
    pngWidth: 980,
    pngScale: 2,
    puppeteerExecutablePath: await puppeteer.executablePath(),
    tibiadataApiUrl: `${baseUrl}/api/v4`,
    tibiadataDevUrl: `${baseUrl}/dev/v4`,
    guildName: "Bambiki",
    worldName: "Bona",
  };
  const render = (args) => {
    renders.push(args);
    return renderPng(args);
  };
  await runTableJob({ channel, trigger, config, render, log });
  expect(channel.send).toHaveBeenCalledTimes(1);
  return { message: channel.send.mock.calls[0][0], log };
}

function savePng(message, fileName) {
  const png = message.files[0].attachment;
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  fs.writeFileSync(path.join(OUTPUT_DIR, fileName), png);
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    requests.push(req.url);
    const { status, body } = route(req.url);
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
});

afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: REAL_TIMERS, now: DAILY_TIME });
  requests = [];
  renders = [];
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "gs06-e2e-"));
  resetModules();
});

afterEach(() => {
  jest.useRealTimers();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("GS-06: przyrosty z niepełnego okna", () => {
  test("K7: 9 dni historii, cron dzienny 13:00 i miesięczny 14:00", async () => {
    const history = historyOf(PEOPLE);
    expect(Object.keys(history.days)).toHaveLength(9);
    writeHistory(history);
    route = okRoute(PEOPLE);

    const daily = await run("dailyCron");
    expect(daily.log.error).not.toHaveBeenCalled();
    expect(renders[0].rows).toEqual(EXPECTED_DAILY);
    expect(daily.message.content).toBe(`XPy Bambików - dane z: ${DAILY_TS}`);
    savePng(daily.message, "gs-06-daily-partial-week.png");

    requests = [];
    jest.setSystemTime(MONTHLY_TIME);
    const monthly = await run("monthlyCron");
    expect(monthly.log.error).not.toHaveBeenCalled();
    expect(requests).toEqual([]); // dzisiejszy stan zapisał już cron dzienny
    expect(renders[1].rows).toEqual(EXPECTED_MONTHLY);
    expect(renders[1].title).toBe("Bambiki - Podsumowanie miesi\u0105ca (Exp 30 days)");
    expect(monthly.message.content).toBe(`Miesi\u0119czne podsumowanie XP - ${DAILY_TS}`);
    expect(monthly.message.files[0].name).toBe("guildstats-monthly.png");
    expect(monthly.message.allowedMentions).toEqual(NO_MENTIONS);
    savePng(monthly.message, "gs-06-monthly-9-days.png");

    // Komendy po restarcie procesu dają te same liczby z pliku, bez pobrania.
    resetModules();
    await run("tabela");
    await run("monthlyCached");
    expect(requests).toEqual([]);
    expect(renders[2].rows).toEqual(EXPECTED_DAILY);
    expect(renders[3].rows).toEqual(EXPECTED_MONTHLY);
  });

  test("granice okien: D-7 i D-30 wchodzą, D-8 i D-31 nie", async () => {
    const people = [
      { name: "Na Granicy", level: 500, past: { 31: 900 * M, 30: 300 * M, 8: 80 * M, 7: 70 * M, 1: 3 * M } },
      { name: "Za Granica", level: 400, past: { 31: 800 * M, 8: 88 * M, 1: 2 * M } },
      { name: "Tylko Stary", level: 300, past: { 31: 700 * M, 1: 1 * M } },
    ];
    writeHistory(historyOf(people));
    route = okRoute(people);
    await run("dailyCron");
    expect(renders[0].rows).toEqual([
      DAILY_HEADER,
      ["\u{1F947} Na Granicy", "500", "+3,000,000", "+70,000,000", "+300,000,000"],
      ["\u{1F948} Za Granica", "400", "+2,000,000", "+2,000,000", "+88,000,000"],
      ["\u{1F949} Tylko Stary", "300", "+1,000,000", "+1,000,000", "+1,000,000"],
    ]);
  });

  test("źródło niedostępne: komunikat, historia bez zmian, !tabela z wczoraj, potem cron miesięczny sam pobiera", async () => {
    writeHistory(historyOf(PEOPLE));
    const before = readHistory();
    route = downRoute;

    const failed = await run("monthlyCron");
    expect(failed.message).toEqual({
      content: `<@${ALERT_ID}> Nie uda\u0142o si\u0119 wys\u0142a\u0107 podsumowania miesi\u0105ca: brak danych z TibiaData (HTTP 503). Szczeg\u00f3\u0142y w logu.`,
      allowedMentions: { parse: [], users: [ALERT_ID] },
    });
    expect(renders).toEqual([]);
    expect(readHistory()).toBe(before);

    // Dzień odniesienia to teraz 2026-12-31 (dane z wczoraj).
    // Kagar i Zero Wczoraj nie mają stanu z 12-30, więc filtr ich ukrywa.
    const stale = await run("tabela");
    expect(stale.message.content).toBe("XPy Bambików - dane z: 2026-12-31 13:00:05 (Europe/Warsaw)");
    expect(renders[0].rows).toEqual([
      DAILY_HEADER,
      ["\u{1F947} Yeti Lesny", "800", "+10,000,000", "+30,000,000", "+35,000,000"],
      ["\u{1F948} Kawaiii Panda", "300", "+8,000,000", "+58,000,000", "+58,000,000"],
      ["\u{1F949} Brzydal Pechowy", "500", "+6,000,000", "+4,000,000", "+5,000,000"],
      ["Ancia Meria", "722", "+3,000,000", "+15,000,000", "+16,000,000"],
      ["Zorro Wielki Rycerz", "1,428", "+1,000,000", "+49,000,000", "+89,000,000"],
      ["Delix Cane", "511", "+488,889", "+1,123,456", "+1,123,456"],
    ]);

    requests = [];
    route = okRoute(PEOPLE);
    jest.setSystemTime(MONTHLY_TIME);
    const ok = await run("monthlyCron");
    expect(requests).toEqual(["/api/v4/guild/Bambiki", "/dev/v4/highscores/Bona/experience/knights/1"]);
    expect(ok.message.content).toBe("Miesi\u0119czne podsumowanie XP - 2027-01-01 14:00:00 (Europe/Warsaw)");
    expect(renders[1].rows).toEqual(EXPECTED_MONTHLY);
  });
});
