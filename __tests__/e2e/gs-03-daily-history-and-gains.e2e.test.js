// GS-03 [e2e] K9 i scenariusze z wymagania: lokalny serwer TibiaData (127.0.0.1),
// historia w katalogu tymczasowym, prawdziwy src/tibiadata.js, src/history.js,
// src/snapshotService.js, src/tableJobs.js i render PNG w Chrome. Bez Discorda:
// kanał to obiekt z send().
//
// Zegar: podmieniamy tylko Date (setTimeout zostaje prawdziwy), żeby fetchedAt był
// stały: 2026-12-16 13:00:09 w Europe/Warsaw, jak na zrzucie docs/reference/.
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");

const { runTableJob } = require("../../src/tableJobs");
const { renderPng } = require("../../src/renderPng");

jest.setTimeout(120000);

const OUTPUT_DIR = path.join(__dirname, "..", "..", "test-output");
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const ALERT_ID = "123456789012345678";

// 2026-12-16 13:00:09 w Warszawie (CET, UTC+1).
const CRON_TIME = new Date("2026-12-16T12:00:09Z");
const TODAY = "2026-12-16";
const TS = "2026-12-16 13:00:09 (Europe/Warsaw)";

const REAL_TIMERS = [
  "hrtime", "nextTick", "performance", "queueMicrotask", "requestAnimationFrame",
  "cancelAnimationFrame", "requestIdleCallback", "cancelIdleCallback", "setImmediate",
  "clearImmediate", "setInterval", "clearInterval", "setTimeout", "clearTimeout",
];

// ---------- dane wzorca GS-01 (nick, lvl, wczoraj, 7 dni, 30 dni, profesja) ----------
const GOLDEN = [
  ["Vastik", 700, 504000, 6690561, 92798418, "Elite Knight"],
  ["Cher Panda", 1428, 97517901, -34756262, 338630615, "Master Sorcerer"],
  ["Delix Cane", 511, 199952, 20318397, 65049225, "Elite Knight"],
  ["Graudenz", 751, 7514036, 36448348, 204166582, "Knight"],
  ["Maryla Manson", 782, 4220231, 51195704, 121164276, "Elite Knight"],
  ["Jestem Ryba Lesna", 775, 7838309, 65313406, 281458979, "Elite Knight"],
  ["Ancia Meria", 722, 5911596, 33797266, 114162216, "Elite Knight"],
  ["Joldrikya Zarobas", 509, 5029747, 31705985, 104091500, "Elite Knight"],
  ["Deader Angel", 578, 5037048, 22676435, 90734881, "Elite Knight"],
  ["Zero Wczoraj", 400, 0, 1000, 50000, "Elite Knight"],
  // Brak w rankingu (profesja bez kategorii): exp null dziś i w historii.
  ["Bez Danych", 150, null, null, null, "None"],
];

// Dzisiejszy exp (z rankingu) – dowolna duża liczba zależna od poziomu.
const todayExp = (level) => level * 10000000 + 123;

const EXPECTED_DAILY = [
  ["Nick", "Lvl", "Exp yesterday", "Exp 7 days", "Exp 30 days"],
  ["\u{1F947} Cher Panda", "1,428", "+97,517,901", "-34,756,262", "+338,630,615"],
  ["\u{1F948} Jestem Ryba Lesna", "775", "+7,838,309", "+65,313,406", "+281,458,979"],
  ["\u{1F949} Graudenz", "751", "+7,514,036", "+36,448,348", "+204,166,582"],
  ["Ancia Meria", "722", "+5,911,596", "+33,797,266", "+114,162,216"],
  ["Deader Angel", "578", "+5,037,048", "+22,676,435", "+90,734,881"],
  ["Joldrikya Zarobas", "509", "+5,029,747", "+31,705,985", "+104,091,500"],
  ["Maryla Manson", "782", "+4,220,231", "+51,195,704", "+121,164,276"],
  ["Vastik", "700", "+504,000", "+6,690,561", "+92,798,418"],
  ["Delix Cane", "511", "+199,952", "+20,318,397", "+65,049,225"],
];

const EXPECTED_MONTHLY = [
  ["Nick", "Lvl", "Exp 30 days"],
  ["\u{1F947} Cher Panda", "1,428", "+338,630,615"],
  ["\u{1F948} Jestem Ryba Lesna", "775", "+281,458,979"],
  ["\u{1F949} Graudenz", "751", "+204,166,582"],
  ["Maryla Manson", "782", "+121,164,276"],
  ["Ancia Meria", "722", "+114,162,216"],
  ["Joldrikya Zarobas", "509", "+104,091,500"],
  ["Vastik", "700", "+92,798,418"],
  ["Deader Angel", "578", "+90,734,881"],
  ["Delix Cane", "511", "+65,049,225"],
];

function shiftDay(key, days) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * 86400000).toISOString().slice(0, 10);
}

// Historia z 30 dni (D-30 .. D-1); dzisiejszy dzień dopisze pobranie z serwera.
function goldenHistory() {
  const days = {};
  for (let back = 30; back >= 1; back -= 1) {
    const key = shiftDay(TODAY, -back);
    const members = GOLDEN.map(([name, level, daily, weekly, monthly, vocation]) => {
      const now = todayExp(level);
      let exp;
      if (daily === null) exp = null;
      else if (back === 1) exp = now - daily;
      else if (back === 7) exp = now - weekly;
      else if (back === 30) exp = now - monthly;
      else exp = now - monthly + (30 - back) * 1000; // wypełniacz, nieużywany w przyrostach
      // Szukanie po nicku bez rozróżniania wielkości liter: wczoraj zapisany wielkimi.
      const storedName = back === 1 && name === "Cher Panda" ? "CHER PANDA" : name;
      return { name: storedName, level, vocation, exp };
    });
    days[key] = { fetchedAt: `${key}T12:00:05.000Z`, members };
  }
  return { days };
}

// ---------- lokalny serwer TibiaData v4 ----------
let server;
let baseUrl;
let requests = [];
let route = () => ({ status: 404, body: { error: "not configured" } });

function guildBody(members) {
  return {
    guild: {
      name: "Bambiki",
      world: "Bona",
      members: members.map((m) => ({
        name: m.name, title: "", rank: "Member", vocation: m.vocation, level: m.level,
        joined: "2024-01-01", status: "offline",
      })),
    },
  };
}

function highscoresBody({ category, page, totalPages, rows }) {
  return {
    highscores: {
      world: "Bona", category: "experience", vocation: category, highscore_age: 1,
      highscore_list: rows.map((r, i) => ({
        rank: (page - 1) * 50 + i + 1, name: r.name, vocation: r.vocation, world: "Bona",
        level: r.level, value: r.value,
      })),
      highscore_page: { current_page: page, total_pages: totalPages, total_records: totalPages * 50 },
    },
  };
}

const RL_OK = { "x-ratelimit-remaining-hour": "350", "x-ratelimit-remaining-second": "0" };
const GOLDEN_MEMBERS = GOLDEN.map(([name, level, , , , vocation]) => ({ name, level, vocation }));

function rankingRows(members, keyword) {
  return members
    .filter((m) => m.vocation.toLowerCase().includes(keyword))
    .map((m) => ({ name: m.name, level: m.level, vocation: m.vocation, value: todayExp(m.level) }))
    .sort((a, b) => b.level - a.level);
}

// Serwer z poprawnymi danymi dla podanych członków (1 strona na kategorię).
function okRoute(members) {
  return (req, url) => {
    if (url === "/api/v4/guild/Bambiki") return { status: 200, body: guildBody(members) };
    const m = url.match(/^\/dev\/v4\/highscores\/Bona\/experience\/(\w+)\/1$/);
    if (m) {
      const keyword = m[1].replace(/s$/, "");
      return {
        status: 200, headers: RL_OK,
        body: highscoresBody({ category: m[1], page: 1, totalPages: 1, rows: rankingRows(members, keyword) }),
      };
    }
    return { status: 404, body: { error: "unexpected" } };
  };
}

const devRequests = () => requests.filter((r) => r.path.startsWith("/dev/"));

// ---------- pomocnicze ----------
let dataDir;
let renders;

function makeConfig() {
  return {
    dataDir,
    timezone: "Europe/Warsaw",
    alertUserId: ALERT_ID,
    pngWidth: 980,
    pngScale: 2,
    puppeteerExecutablePath: CHROME,
    tibiadataApiUrl: `${baseUrl}/api/v4`,
    tibiadataDevUrl: `${baseUrl}/dev/v4`,
    guildName: "Bambiki",
    worldName: "Bona",
  };
}

// Prawdziwy render, z zapamiętaniem argumentów (wiersze, tytuł, „Dane z”).
function recordingRender(args) {
  renders.push(args);
  return renderPng(args);
}

function makeChannel() {
  return { send: jest.fn().mockResolvedValue(undefined) };
}

function makeLog() {
  return { error: jest.fn(), warn: jest.fn(), log: jest.fn() };
}

async function run(trigger, channel, log = makeLog()) {
  await runTableJob({ channel, trigger, config: makeConfig(), render: recordingRender, log });
  return log;
}

function savePng(message, fileName) {
  const buf = message.files[0].attachment;
  expect(Buffer.isBuffer(buf)).toBe(true);
  // Sygnatura PNG.
  expect(buf.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  fs.writeFileSync(path.join(OUTPUT_DIR, fileName), buf);
  return buf;
}

function historyPath() {
  return path.join(dataDir, "history.json");
}

function resetModules() {
  require("../../src/snapshotService").__testing.resetState();
  require("../../src/tibiadata").__testing.resetThrottle();
  require("../../src/cache").clear();
}

const NO_MENTIONS = { parse: [], users: [] };

beforeAll(async () => {
  server = http.createServer((req, res) => {
    requests.push({ path: req.url, at: performance.now() });
    let result;
    try {
      result = route(req, req.url) || { status: 404, body: { error: "no route" } };
    } catch (e) {
      result = { status: 599, body: { error: e.message } };
    }
    const raw = typeof result.body === "string" ? result.body : JSON.stringify(result.body);
    res.writeHead(result.status, { "Content-Type": "application/json", ...(result.headers || {}) });
    res.end(raw);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
});

afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: REAL_TIMERS, now: CRON_TIME });
  requests = [];
  renders = [];
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "gs03-e2e-"));
  resetModules();
});

afterEach(() => {
  jest.useRealTimers();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

// ======================================================================
describe("GS-03 K9: cała ścieżka z historią 31 dni daje tabelę wzorca GS-01", () => {
  test("cron dzienny → !tabela (cache) → !monthly → restart → !tabela z pliku", async () => {
    fs.writeFileSync(historyPath(), JSON.stringify(goldenHistory()));
    route = okRoute(GOLDEN_MEMBERS);

    // --- 1. cron dzienny ---
    const ch1 = makeChannel();
    const log1 = await run("dailyCron", ch1);
    expect(log1.error).not.toHaveBeenCalled();
    expect(ch1.send).toHaveBeenCalledTimes(1);
    const msg1 = ch1.send.mock.calls[0][0];
    expect(msg1.content).toBe(`XPy Bambików - dane z: ${TS}`);
    expect(msg1.allowedMentions).toEqual(NO_MENTIONS);
    expect(msg1.files).toHaveLength(1);
    expect(msg1.files[0].name).toBe("guildstats.png");
    savePng(msg1, "gs-03-k9-daily.png");

    expect(renders).toHaveLength(1);
    expect(renders[0].rows).toEqual(EXPECTED_DAILY);
    expect(renders[0].title).toBe("Bambiki");
    expect(renders[0].ts).toBe(`Dane z: ${TS}`);
    expect(renders[0].width).toBe(980);
    expect(renders[0].scale).toBe(2);

    // Zapytania: lista gildii + 1 strona knights + 1 strona sorcerers, odstęp ≥ 1100 ms.
    expect(requests.map((r) => r.path)).toEqual([
      "/api/v4/guild/Bambiki",
      "/dev/v4/highscores/Bona/experience/knights/1",
      "/dev/v4/highscores/Bona/experience/sorcerers/1",
    ]);
    // Date jest zamrożony, więc odstęp mierzymy zegarem performance (prawdziwym).
    const dev = devRequests();
    expect(dev[1].at - dev[0].at).toBeGreaterThanOrEqual(1090);

    // Historia: 31 dni, dzisiejszy snapshot z fetchedAt = chwila pobrania.
    const saved = JSON.parse(fs.readFileSync(historyPath(), "utf8"));
    const keys = Object.keys(saved.days).sort();
    expect(keys).toHaveLength(31);
    expect(keys[0]).toBe("2026-11-16");
    expect(keys[30]).toBe(TODAY);
    expect(saved.days[TODAY].fetchedAt).toBe(CRON_TIME.toISOString());
    expect(saved.days[TODAY].members).toHaveLength(11);
    expect(saved.days[TODAY].members.find((m) => m.name === "Bez Danych").exp).toBeNull();
    expect(saved.days[TODAY].members.find((m) => m.name === "Cher Panda").exp).toBe(todayExp(1428));
    expect(fs.existsSync(`${historyPath()}.tmp`)).toBe(false);

    // --- 2. !tabela: bez pobrania, PNG z cache tego samego snapshotu ---
    requests = [];
    const ch2 = makeChannel();
    await run("tabela", ch2);
    expect(requests).toHaveLength(0);
    expect(renders).toHaveLength(1); // bez nowego renderu
    const msg2 = ch2.send.mock.calls[0][0];
    expect(msg2.content).toBe(`XPy Bambików - dane z: ${TS} (cache 0s)`);
    expect(msg2.files[0].attachment.equals(msg1.files[0].attachment)).toBe(true);

    // --- 3. !tabela force: dzisiejszy snapshot jest, więc bez pobrania ---
    const ch3 = makeChannel();
    await run("tabelaForce", ch3);
    expect(requests).toHaveLength(0);
    expect(ch3.send.mock.calls[0][0].content).toBe(`XPy Bambików - dane z: ${TS} (cache 0s)`);

    // --- 4. !monthly: dzisiejszy snapshot jest, tabela miesięczna ---
    const ch4 = makeChannel();
    await run("monthly", ch4);
    expect(requests).toHaveLength(0);
    const msg4 = ch4.send.mock.calls[0][0];
    expect(msg4.content).toBe(`Miesi\u0119czne podsumowanie XP - ${TS}`);
    expect(msg4.files[0].name).toBe("guildstats-monthly.png");
    expect(msg4.allowedMentions).toEqual(NO_MENTIONS);
    savePng(msg4, "gs-03-k9-monthly.png");
    expect(renders).toHaveLength(2);
    expect(renders[1].rows).toEqual(EXPECTED_MONTHLY);
    expect(renders[1].title).toBe("Bambiki - Podsumowanie miesi\u0105ca (Exp 30 days)");
    expect(renders[1].ts).toBe(`Dane z: ${TS}`);

    // --- 5. „restart procesu”: czysty stan modułów, historia tylko z pliku ---
    resetModules();
    jest.setSystemTime(new Date("2026-12-16T15:30:00Z")); // później tego samego dnia
    const ch5 = makeChannel();
    await run("tabela", ch5);
    expect(requests).toHaveLength(0);
    const msg5 = ch5.send.mock.calls[0][0];
    // „Dane z” to fetchedAt snapshotu, nie chwila renderu; bez dopisku cache.
    expect(msg5.content).toBe(`XPy Bambików - dane z: ${TS}`);
    expect(renders).toHaveLength(3);
    expect(renders[2].rows).toEqual(EXPECTED_DAILY);
    expect(renders[2].ts).toBe(`Dane z: ${TS}`);
  });

  test("bot nie działał wczoraj: Exp yesterday „-”, więc filtr ukrywa wszystkich (sam nagłówek)", async () => {
    const h = goldenHistory();
    delete h.days[shiftDay(TODAY, -1)];
    fs.writeFileSync(historyPath(), JSON.stringify(h));
    route = okRoute(GOLDEN_MEMBERS);

    const ch = makeChannel();
    const log = await run("monthlyCron", ch);
    expect(log.error).not.toHaveBeenCalled();
    // Tabela miesięczna też filtruje po Exp yesterday (GS-01): pusta.
    expect(renders[0].rows).toEqual([["Nick", "Lvl", "Exp 30 days"]]);
    expect(ch.send.mock.calls[0][0].content).toBe(`Miesi\u0119czne podsumowanie XP - ${TS}`);
  });
});

// ======================================================================
describe("GS-03: pierwszy dzień i pusta historia", () => {
  test("!tabela przy pustej historii: komunikat, bez pobrania i bez obrazka", async () => {
    route = okRoute(GOLDEN_MEMBERS);
    const ch = makeChannel();
    await run("tabela", ch);
    expect(requests).toHaveLength(0);
    expect(renders).toHaveLength(0);
    expect(ch.send).toHaveBeenCalledTimes(1);
    expect(ch.send.mock.calls[0][0]).toEqual({
      content: "Brak zapisanych danych. U\u017cyj !tabela force.",
      allowedMentions: NO_MENTIONS,
    });
    expect(fs.existsSync(historyPath())).toBe(false);
  });

  test("pierwszy dzień: !tabela force pobiera, zapisuje historię i wysyła tabelę z samym nagłówkiem", async () => {
    route = okRoute(GOLDEN_MEMBERS);
    const ch = makeChannel();
    const log = await run("tabelaForce", ch);
    expect(log.error).not.toHaveBeenCalled();
    expect(devRequests()).toHaveLength(2);
    const msg = ch.send.mock.calls[0][0];
    expect(msg.content).toBe(`XPy Bambików - dane z: ${TS}`);
    savePng(msg, "gs-03-first-day.png");
    expect(renders[0].rows).toEqual([["Nick", "Lvl", "Exp yesterday", "Exp 7 days", "Exp 30 days"]]);

    const saved = JSON.parse(fs.readFileSync(historyPath(), "utf8"));
    expect(Object.keys(saved.days)).toEqual([TODAY]);

    // Następnego dnia o 13:00 cron: wypełnione Exp yesterday, a 7 i 30 dni od jedynego znanego dnia (GS-06).
    resetModules();
    jest.setSystemTime(new Date("2026-12-17T12:00:09Z"));
    const grown = GOLDEN_MEMBERS.map((m) => ({ ...m }));
    route = (req, url) => {
      const base = okRoute(grown)(req, url);
      if (base.body?.highscores) {
        for (const row of base.body.highscores.highscore_list) {
          if (row.name === "Vastik") row.value += 1500;
          if (row.name === "Graudenz") row.value += 2500000;
        }
      }
      return base;
    };
    const ch2 = makeChannel();
    await run("dailyCron", ch2);
    const msg2 = ch2.send.mock.calls[0][0];
    expect(msg2.content).toBe("XPy Bambików - dane z: 2026-12-17 13:00:09 (Europe/Warsaw)");
    savePng(msg2, "gs-03-second-day.png");
    expect(renders[1].rows).toEqual([
      ["Nick", "Lvl", "Exp yesterday", "Exp 7 days", "Exp 30 days"],
      ["\u{1F947} Graudenz", "751", "+2,500,000", "+2,500,000", "+2,500,000"],
      ["\u{1F948} Vastik", "700", "+1,500", "+1,500", "+1,500"],
    ]);
  });
});

// ======================================================================
describe("GS-03: niedostępne TibiaData", () => {
  test("cron dzienny przy HTTP 503 listy gildii: komunikat z wzmianką, bez URL, pełny błąd w logu", async () => {
    fs.writeFileSync(historyPath(), JSON.stringify(goldenHistory()));
    const before = fs.readFileSync(historyPath(), "utf8");
    route = () => ({ status: 503, body: { error: "maintenance" } });

    const ch = makeChannel();
    const log = await run("dailyCron", ch);
    expect(requests).toHaveLength(3); // 3 próby
    expect(renders).toHaveLength(0);
    expect(ch.send).toHaveBeenCalledTimes(1);
    const msg = ch.send.mock.calls[0][0];
    expect(msg).toEqual({
      content: `<@${ALERT_ID}> Nie uda\u0142o si\u0119 wys\u0142a\u0107 dziennej tabeli: brak danych z TibiaData (HTTP 503). Szczeg\u00f3\u0142y w logu.`,
      allowedMentions: { parse: [], users: [ALERT_ID] },
    });
    expect(msg.content).not.toMatch(/https?:|127\.0\.0\.1|\/api\//);
    // Pełny błąd z adresem tylko w logu.
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(String(log.error.mock.calls[0][1].message)).toContain(`${baseUrl}/api/v4/guild/Bambiki`);
    // Historia nietknięta.
    expect(fs.readFileSync(historyPath(), "utf8")).toBe(before);
  });

  test("cron miesięczny przy HTTP 429 rankingu: limit, potem 60 min blokady bez zapytań", async () => {
    route = (req, url) => {
      if (url === "/api/v4/guild/Bambiki") return { status: 200, body: guildBody(GOLDEN_MEMBERS) };
      return { status: 429, headers: { "x-ratelimit-remaining-hour": "0" }, body: { error: "too many" } };
    };
    const ch = makeChannel();
    await run("monthlyCron", ch);
    expect(devRequests()).toHaveLength(1);
    expect(ch.send.mock.calls[0][0].content).toBe(
      `<@${ALERT_ID}> Nie uda\u0142o si\u0119 wys\u0142a\u0107 podsumowania miesi\u0105ca: wyczerpany limit zapyta\u0144 TibiaData. Szczeg\u00f3\u0142y w logu.`
    );

    // 20 min później (po przerwie 15 min dla komend) – blokada godzinowa wciąż trwa.
    requests = [];
    jest.setSystemTime(new Date(CRON_TIME.getTime() + 20 * 60000));
    route = okRoute(GOLDEN_MEMBERS);
    const ch2 = makeChannel();
    await run("tabelaForce", ch2);
    expect(requests).toHaveLength(0); // nawet lista gildii
    expect(ch2.send.mock.calls[0][0].content).toBe(
      `<@${ALERT_ID}> Nie uda\u0142o si\u0119 przygotowa\u0107 tabeli: wyczerpany limit zapyta\u0144 TibiaData. Szczeg\u00f3\u0142y w logu.`
    );

    // Po 61 min od blokady zapytania znów idą (cron nie czeka na przerwę).
    jest.setSystemTime(new Date(CRON_TIME.getTime() + 61 * 60000));
    const ch3 = makeChannel();
    await run("dailyCron", ch3);
    expect(devRequests()).toHaveLength(2);
    expect(ch3.send.mock.calls[0][0].content).toBe("XPy Bambików - dane z: 2026-12-16 14:01:09 (Europe/Warsaw)");
  });

  test("przerwa 15 min po błędzie dla komend; cron jej nie przestrzega", async () => {
    route = () => ({ status: 503, body: {} });

    const ch1 = makeChannel();
    await run("tabelaForce", ch1);
    expect(requests).toHaveLength(3);
    expect(ch1.send.mock.calls[0][0].content).toBe(
      `<@${ALERT_ID}> Nie uda\u0142o si\u0119 przygotowa\u0107 tabeli: brak danych z TibiaData (HTTP 503). Szczeg\u00f3\u0142y w logu.`
    );

    // Od razu !monthly: bez zapytań, komunikat z 15 min.
    requests = [];
    route = okRoute(GOLDEN_MEMBERS);
    const ch2 = makeChannel();
    const log2 = await run("monthly", ch2);
    expect(requests).toHaveLength(0);
    expect(ch2.send.mock.calls[0][0]).toEqual({
      content: "Pobieranie danych z TibiaData nie uda\u0142o si\u0119. Spr\u00f3buj ponownie za 15 min.",
      allowedMentions: NO_MENTIONS,
    });
    expect(log2.error).not.toHaveBeenCalled();

    // 5 min później: 10 min do końca.
    jest.setSystemTime(new Date(CRON_TIME.getTime() + 5 * 60000));
    const ch3 = makeChannel();
    await run("tabelaForce", ch3);
    expect(requests).toHaveLength(0);
    expect(ch3.send.mock.calls[0][0].content).toBe(
      "Pobieranie danych z TibiaData nie uda\u0142o si\u0119. Spr\u00f3buj ponownie za 10 min."
    );

    // !tabela nigdy nie pobiera: przy pustej historii zwykły komunikat, nie przerwa.
    const ch4 = makeChannel();
    await run("tabela", ch4);
    expect(ch4.send.mock.calls[0][0].content).toBe("Brak zapisanych danych. U\u017cyj !tabela force.");

    // Cron w czasie przerwy pobiera i wysyła tabelę.
    const ch5 = makeChannel();
    const log5 = await run("dailyCron", ch5);
    expect(log5.error).not.toHaveBeenCalled();
    expect(devRequests()).toHaveLength(2);
    expect(ch5.send.mock.calls[0][0].content).toBe("XPy Bambików - dane z: 2026-12-16 13:05:09 (Europe/Warsaw)");
  });

  test("16 min po błędzie komenda znów pobiera", async () => {
    route = () => ({ status: 503, body: {} });
    await run("monthly", makeChannel());
    requests = [];
    route = okRoute(GOLDEN_MEMBERS);
    jest.setSystemTime(new Date(CRON_TIME.getTime() + 16 * 60000));
    const ch = makeChannel();
    await run("monthly", ch);
    expect(requests.map((r) => r.path)[0]).toBe("/api/v4/guild/Bambiki");
    expect(ch.send.mock.calls[0][0].content).toBe("Miesi\u0119czne podsumowanie XP - 2026-12-16 13:16:09 (Europe/Warsaw)");
  });

  test("uszkodzony history.json: komunikat „błąd pliku historii”, plik nietknięty", async () => {
    fs.writeFileSync(historyPath(), "{ to nie jest json");
    route = okRoute(GOLDEN_MEMBERS);
    const ch = makeChannel();
    const log = await run("dailyCron", ch);
    expect(ch.send.mock.calls[0][0].content).toBe(
      `<@${ALERT_ID}> Nie uda\u0142o si\u0119 wys\u0142a\u0107 dziennej tabeli: b\u0142\u0105d pliku historii. Szczeg\u00f3\u0142y w logu.`
    );
    expect(String(log.error.mock.calls[0][1].message)).toContain(historyPath());
    expect(fs.readFileSync(historyPath(), "utf8")).toBe("{ to nie jest json");
  });
});
