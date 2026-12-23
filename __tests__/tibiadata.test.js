// GS-02: pobranie stanu exp gildii z TibiaData.
jest.mock("axios", () => ({
  get: jest.fn(),
}));

const axios = require("axios");
const { fetchGuildSnapshot, __testing } = require("../src/tibiadata");

const API_URL = "https://api.tibiadata.com/v4";
const DEV_URL = "https://dev.tibiadata.com/v4";
const OPTIONS = { apiUrl: API_URL, devUrl: DEV_URL, guildName: "Bambiki", worldName: "Bona" };

const GUILD_URL = `${API_URL}/guild/Bambiki`;
const hsUrl = (category, page) => `${DEV_URL}/highscores/Bona/experience/${category}/${page}`;

const member = (name, vocation, level) => ({ name, vocation, level, status: "offline" });
const hs = (name, level, value) => ({ rank: 1, name, vocation: "x", world: "Bona", level, value });

const guildResponse = (members) => ({
  status: 200,
  headers: {},
  data: { guild: { name: "Bambiki", members } },
});

const highscoresResponse = (list, { totalPages = 20, remainingHour = "300" } = {}) => ({
  status: 200,
  headers: { "x-ratelimit-remaining-hour": remainingHour, "x-ratelimit-remaining-second": "0" },
  data: { highscores: { highscore_list: list, highscore_page: { total_pages: totalPages } } },
});

// Podstawia odpowiedzi po adresie i zapisuje moment każdego zapytania.
function mockRoutes(routes) {
  const calls = [];
  axios.get.mockImplementation((url, options) => {
    calls.push({ url, at: Date.now(), options });
    const route = routes[url];
    if (!route) return Promise.reject(new Error(`Unexpected URL: ${url}`));
    const response = typeof route === "function" ? route() : route;
    return Promise.resolve(response);
  });
  return calls;
}

// Uruchamia pobieranie na fałszywych timerach i czeka na wynik albo błąd.
async function run(options = OPTIONS) {
  const promise = fetchGuildSnapshot(options);
  const settled = promise.then(
    (value) => ({ value }),
    (error) => ({ error })
  );
  await jest.runAllTimersAsync();
  return settled;
}

describe("GS-02 tibiadata", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: new Date("2026-12-23T12:00:00Z") });
    __testing.resetThrottle();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test.each([
    ["Elite Knight", "knights"],
    ["Knight", "knights"],
    ["Royal Paladin", "paladins"],
    ["Master Sorcerer", "sorcerers"],
    ["Elder Druid", "druids"],
    ["Exalted Monk", "monks"],
    ["None", null],
  ])("GS-02: profesja %s to kategoria %s", (vocation, category) => {
    expect(__testing.vocationCategory(vocation)).toBe(category);
  });

  test("GS-02 K1: pobiera tylko potrzebne kategorie i strony, a członek bez profesji ma exp null", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([
        member("C", "Master Sorcerer", 500),
        member("A", "Elite Knight", 800),
        member("D", "None", 8),
        member("B", "Knight", 400),
      ]),
      [hsUrl("knights", 1)]: highscoresResponse([hs("Top", 1500, 9000), hs("A", 800, 1000), hs("Inny", 450, 500)]),
      [hsUrl("knights", 2)]: highscoresResponse([hs("Ktos", 420, 450), hs("B", 400, 300), hs("Nizej", 395, 290)]),
      [hsUrl("sorcerers", 1)]: highscoresResponse([hs("C", 500, 700), hs("S2", 480, 650)]),
    });

    const { value, error } = await run();

    expect(error).toBeUndefined();
    expect(value.fetchedAt).toBeInstanceOf(Date);
    expect(value.members).toEqual([
      { name: "C", level: 500, vocation: "Master Sorcerer", exp: 700 },
      { name: "A", level: 800, vocation: "Elite Knight", exp: 1000 },
      { name: "D", level: 8, vocation: "None", exp: null },
      { name: "B", level: 400, vocation: "Knight", exp: 300 },
    ]);
    expect(calls.map((call) => call.url).sort()).toEqual(
      [GUILD_URL, hsUrl("knights", 1), hsUrl("knights", 2), hsUrl("sorcerers", 1)].sort()
    );
    for (const call of calls) {
      expect(call.options.timeout).toBe(25000);
      expect(call.options.headers["User-Agent"]).toMatch(/guildstats-bot/);
    }
  });

  test("GS-02 K2: gdy wszyscy członkowie kategorii są na stronie 1, nie pobiera strony 2", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("A", "Elder Druid", 600), member("B", "Elder Druid", 500)]),
      [hsUrl("druids", 1)]: highscoresResponse([hs("A", 600, 2000), hs("B", 500, 1000), hs("Z", 500, 900)]),
    });

    const { value, error } = await run();

    expect(error).toBeUndefined();
    expect(value.members.map((m) => m.exp)).toEqual([2000, 1000]);
    expect(calls.map((call) => call.url)).toEqual([GUILD_URL, hsUrl("druids", 1)]);
  });

  test("GS-02 K3: kończy kategorię, gdy najniższy poziom na stronie jest niższy niż członka", async () => {
    const calls = mockRoutes({
      // D (lvl 8) i druid (lvl 100) nie mogą obniżyć progu dla knights.
      [GUILD_URL]: guildResponse([
        member("Niski", "Elite Knight", 300),
        member("D", "None", 8),
        member("Dru", "Elder Druid", 100),
      ]),
      [hsUrl("knights", 1)]: highscoresResponse([hs("K1", 900, 9), hs("K2", 500, 8)]),
      [hsUrl("knights", 2)]: highscoresResponse([hs("K3", 450, 7), hs("K4", 300, 6)]),
      [hsUrl("knights", 3)]: highscoresResponse([hs("K5", 299, 5), hs("K6", 290, 4)]),
      [hsUrl("druids", 1)]: highscoresResponse([hs("D1", 250, 3)], { totalPages: 1 }),
    });

    const { value, error } = await run();

    expect(error).toBeUndefined();
    expect(value.members[0]).toEqual({ name: "Niski", level: 300, vocation: "Elite Knight", exp: null });
    expect(calls.map((call) => call.url).sort()).toEqual(
      [GUILD_URL, hsUrl("knights", 1), hsUrl("knights", 2), hsUrl("knights", 3), hsUrl("druids", 1)].sort()
    );
  });

  test("GS-02: margines 1 poziomu – strona z najniższym lvl 299 nie kończy szukania członka z lvl 300", async () => {
    // Lista gildii (cache 2 min) może pokazać już lvl 300, a ranking (cache 15 min) jeszcze 299.
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("Awans", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: highscoresResponse([hs("K1", 500, 9), hs("K2", 299, 8)]),
      [hsUrl("knights", 2)]: highscoresResponse([hs("Awans", 299, 7), hs("K3", 298, 6)]),
    });

    const { value, error } = await run();

    expect(error).toBeUndefined();
    expect(value.members[0].exp).toBe(7);
    expect(calls).toHaveLength(3);
  });

  test("GS-02: kończy kategorię po ostatniej stronie rankingu", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("Brak", "Royal Paladin", 100)]),
      [hsUrl("paladins", 1)]: highscoresResponse([hs("P1", 400, 9)], { totalPages: 2 }),
      [hsUrl("paladins", 2)]: highscoresResponse([hs("P2", 350, 8)], { totalPages: 2 }),
    });

    const { value, error } = await run();

    expect(error).toBeUndefined();
    expect(value.members[0].exp).toBeNull();
    expect(calls).toHaveLength(3);
  });

  test("GS-02 K4: nick z rankingu pasuje bez rozróżniania wielkości liter", async () => {
    mockRoutes({
      [GUILD_URL]: guildResponse([member("Cher Panda", "Elite Knight", 1429)]),
      [hsUrl("knights", 1)]: highscoresResponse([hs("cher panda", 1429, 218479174687)]),
    });

    const { value, error } = await run();

    expect(error).toBeUndefined();
    expect(value.members[0]).toEqual({
      name: "Cher Panda",
      level: 1429,
      vocation: "Elite Knight",
      exp: 218479174687,
    });
  });

  test("GS-02 K5: kolejne zapytania o highscores dzieli co najmniej 1100 ms", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300), member("S", "Master Sorcerer", 300)]),
      [hsUrl("knights", 1)]: highscoresResponse([hs("A", 900, 9), hs("B", 310, 8)]),
      [hsUrl("knights", 2)]: highscoresResponse([hs("K", 300, 7)]),
      [hsUrl("sorcerers", 1)]: highscoresResponse([hs("S", 300, 6)]),
    });

    const { error } = await run();

    expect(error).toBeUndefined();
    const devCalls = calls.filter((call) => call.url.startsWith(DEV_URL));
    expect(devCalls).toHaveLength(3);
    for (let i = 1; i < devCalls.length; i += 1) {
      expect(devCalls[i].at - devCalls[i - 1].at).toBeGreaterThanOrEqual(1100);
    }
  });

  test("GS-02 K6: przy wyczerpanym limicie godzinowym przerywa z błędem i nie wysyła kolejnych zapytań", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: highscoresResponse([hs("A", 900, 9), hs("B", 400, 8)], { remainingHour: "0" }),
      [hsUrl("knights", 2)]: highscoresResponse([hs("K", 300, 7)]),
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/limit/i);
    expect(calls.map((call) => call.url)).toEqual([GUILD_URL, hsUrl("knights", 1)]);
  });

  test("GS-03 K12: po wyczerpaniu limitu kolejne pobranie przez 60 min nie pyta dev.tibiadata.com", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: highscoresResponse([hs("A", 900, 9), hs("B", 400, 8)], { remainingHour: "0" }),
      [hsUrl("knights", 2)]: highscoresResponse([hs("K", 300, 7)]),
    });

    expect((await run()).error.message).toMatch(/limit/i);
    const devCallsAfterFirst = calls.filter((call) => call.url.startsWith(DEV_URL)).length;
    const callsAfterFirst = calls.length;

    jest.setSystemTime(new Date("2026-12-23T12:59:00Z"));
    const second = await run();
    expect(second.error.message).toMatch(/limit/i);
    // w czasie blokady nie ma nawet zapytania o gildię
    expect(calls).toHaveLength(callsAfterFirst);

    jest.setSystemTime(new Date("2026-12-23T13:01:00Z"));
    const third = await run();
    expect(calls.filter((call) => call.url.startsWith(DEV_URL)).length).toBeGreaterThan(devCallsAfterFirst);
    expect(third.error.message).toMatch(/limit/i); // ta sama odpowiedź z remaining-hour 0
  });

  test("GS-03 K12: odstęp 1100 ms obowiązuje także między dwoma pobraniami", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: highscoresResponse([hs("K", 300, 7)]),
    });

    await run();
    await run();

    const devCalls = calls.filter((call) => call.url.startsWith(DEV_URL));
    expect(devCalls).toHaveLength(2);
    expect(devCalls[1].at - devCalls[0].at).toBeGreaterThanOrEqual(1100);
  });

  test("GS-02 K7: po trzech odpowiedziach HTTP 500 błąd ma etykietę, kategorię, stronę i kod", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: { status: 500, headers: {}, data: "Internal Server Error" },
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/\[tibiadata\]/);
    expect(error.message).toMatch(/knights/);
    expect(error.message).toMatch(/page 1/);
    expect(error.message).toMatch(/HTTP 500/);
    const attempts = calls.filter((call) => call.url === hsUrl("knights", 1));
    expect(attempts).toHaveLength(3);
    // Z prawdziwym axios bez validateStatus kod 500 dałby wyjątek bez etykiety.
    expect(attempts[0].options.validateStatus(500)).toBe(true);
    // Ponowienia też są zapytaniami do dev.tibiadata.com.
    expect(attempts[1].at - attempts[0].at).toBeGreaterThanOrEqual(1100);
    expect(attempts[2].at - attempts[1].at).toBeGreaterThanOrEqual(1100);
  });

  test("GS-02 K8: odpowiedź gildii bez guild.members daje błąd mówiący, czego brakuje", async () => {
    mockRoutes({
      [GUILD_URL]: { status: 200, headers: {}, data: { guild: { name: "Bambiki" } } },
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/guild\.members/);
  });

  test("GS-02: odpowiedź rankingu bez highscore_list daje błąd zamiast pustego wyniku", async () => {
    mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: { status: 200, headers: {}, data: { highscores: {} } },
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/highscore_list/);
  });

  test("GS-02: nie pobiera więcej niż 20 stron, nawet gdy API podaje więcej", async () => {
    const routes = { [GUILD_URL]: guildResponse([member("Brak", "Elite Knight", 100)]) };
    for (let page = 1; page <= 25; page += 1) {
      routes[hsUrl("knights", page)] = highscoresResponse([hs(`K${page}`, 900, 9)], { totalPages: 9999 });
    }
    const calls = mockRoutes(routes);

    const { value, error } = await run();

    expect(error).toBeUndefined();
    expect(value.members[0].exp).toBeNull();
    expect(calls.filter((call) => call.url.startsWith(DEV_URL))).toHaveLength(20);
  });

  test("GS-02: HTTP 429 nie jest ponawiane i kończy pobieranie błędem o limicie", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300), member("S", "Master Sorcerer", 300)]),
      [hsUrl("knights", 1)]: { status: 429, headers: {}, data: "Too Many Requests" },
      [hsUrl("sorcerers", 1)]: highscoresResponse([hs("S", 300, 6)]),
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/HTTP 429/);
    expect(error.message).toMatch(/limit/i);
    expect(calls.map((call) => call.url)).toEqual([GUILD_URL, hsUrl("knights", 1)]);
  });

  test("GS-02: poziom w rankingu, który nie jest liczbą, daje błąd z etykietą strony", async () => {
    mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: highscoresResponse([{ name: "X", level: "dużo", value: 5 }]),
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/knights page 1/);
    expect(error.message).toMatch(/level/);
  });

  test("GS-02: członek gildii bez nicku albo bez liczbowego poziomu daje czytelny błąd", async () => {
    mockRoutes({
      [GUILD_URL]: guildResponse([{ vocation: "Elite Knight", level: 300 }]),
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/\[tibiadata\]/);
    expect(error.message).toMatch(/name|level/);
  });

  test("GS-02: pusta lista członków gildii daje błąd zamiast pustego wyniku", async () => {
    mockRoutes({ [GUILD_URL]: guildResponse([]) });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/no members/i);
  });

  test("GS-02: ranking bez highscore_page daje błąd zamiast cichego końca po stronie 1", async () => {
    mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: {
        status: 200,
        headers: {},
        data: { highscores: { highscore_list: [hs("A", 900, 9)] } },
      },
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/total_pages/);
  });

  test("GS-02: wiersz rankingu bez liczbowego value daje błąd z etykietą strony", async () => {
    mockRoutes({
      [GUILD_URL]: guildResponse([member("K", "Elite Knight", 300)]),
      [hsUrl("knights", 1)]: highscoresResponse([{ name: "K", level: 300, experience: 123 }]),
    });

    const { error } = await run();

    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/knights page 1/);
    expect(error.message).toMatch(/value/);
  });

  test("GS-02: zapytania mają timeout i User-Agent bota, nie przeglądarki", async () => {
    const calls = mockRoutes({
      [GUILD_URL]: guildResponse([member("D", "None", 8)]),
    });

    const { error } = await run();

    expect(error).toBeUndefined();
    expect(calls[0].options.timeout).toBe(25000);
    expect(calls[0].options.headers["User-Agent"]).toMatch(/guildstats-bot/);
    expect(calls[0].options.headers["User-Agent"]).not.toMatch(/Mozilla/);
  });
});
