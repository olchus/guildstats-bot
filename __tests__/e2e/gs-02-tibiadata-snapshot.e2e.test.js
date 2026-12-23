// GS-02 [e2e] K9 i przypadki brzegowe: prawdziwy src/tibiadata.js przeciw lokalnemu
// serwerowi HTTP w formacie TibiaData v4. Bez sieci, tylko 127.0.0.1.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { fetchGuildSnapshot, __testing } = require("../../src/tibiadata");

jest.setTimeout(60000);

const OUTPUT_DIR = path.join(__dirname, "..", "..", "test-output");

let server;
let baseUrl;
let requests = [];
// Funkcja (req, url) => { status, body, headers } ustawiana w każdym scenariuszu.
let route = () => ({ status: 404, body: { error: "not configured" } });

function guildBody(members) {
  return {
    guild: {
      name: "Bambiki",
      world: "Bona",
      members: members.map((m) => ({
        name: m.name,
        title: "",
        rank: "Member",
        vocation: m.vocation,
        level: m.level,
        joined: "2024-01-01",
        status: "offline",
      })),
    },
  };
}

function highscoresBody({ category, page, totalPages, rows }) {
  return {
    highscores: {
      world: "Bona",
      category: "experience",
      vocation: category,
      highscore_age: 1,
      highscore_list: rows.map((r, i) => ({
        rank: (page - 1) * 50 + i + 1,
        name: r.name,
        vocation: r.vocation || "Elite Knight",
        world: "Bona",
        level: r.level,
        value: r.value,
      })),
      highscore_page: { current_page: page, total_pages: totalPages, total_records: totalPages * 50 },
    },
  };
}

const RL_OK = { "x-ratelimit-remaining-hour": "350", "x-ratelimit-remaining-second": "0" };

function opts() {
  return {
    apiUrl: `${baseUrl}/api/v4`,
    devUrl: `${baseUrl}/dev/v4`,
    guildName: "Bambiki",
    worldName: "Bona",
  };
}

const devRequests = () => requests.filter((r) => r.path.startsWith("/dev/"));
const paths = () => requests.map((r) => r.path);

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const entry = { path: req.url, method: req.method, headers: req.headers, at: Date.now() };
    requests.push(entry);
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
  requests = [];
  // GS-03: ogranicznik jest wspólny dla procesu, a scenariusze są niezależne.
  __testing.resetThrottle();
});

const MAIN_MEMBERS = [
  { name: "A", vocation: "Elite Knight", level: 800 },
  { name: "B", vocation: "Knight", level: 400 },
  { name: "Cher Panda", vocation: "Master Sorcerer", level: 500 },
  { name: "D", vocation: "None", level: 8 },
];

describe("GS-02 K9: snapshot z lokalnego serwera TibiaData", () => {
  test("scenariusz główny: exp z kilku stron i kategorii, D bez exp, bez zbędnych zapytań", async () => {
    route = (req, url) => {
      if (url === "/api/v4/guild/Bambiki") return { status: 200, body: guildBody(MAIN_MEMBERS) };
      if (url === "/dev/v4/highscores/Bona/experience/knights/1")
        return {
          status: 200,
          headers: RL_OK,
          body: highscoresBody({
            category: "knights", page: 1, totalPages: 20,
            rows: [{ name: "Top Knight", level: 1200, value: 30000000000 }, { name: "A", level: 800, value: 8500000000 }, { name: "Mid", level: 700, value: 5000000000 }],
          }),
        };
      if (url === "/dev/v4/highscores/Bona/experience/knights/2")
        return {
          status: 200,
          headers: RL_OK,
          body: highscoresBody({
            category: "knights", page: 2, totalPages: 20,
            rows: [{ name: "X", level: 450, value: 1500000000 }, { name: "B", level: 400, value: 1050000000 }, { name: "Y", level: 390, value: 980000000 }],
          }),
        };
      if (url === "/dev/v4/highscores/Bona/experience/sorcerers/1")
        return {
          status: 200,
          headers: RL_OK,
          body: highscoresBody({
            category: "sorcerers", page: 1, totalPages: 20,
            rows: [{ name: "cher panda", vocation: "Master Sorcerer", level: 500, value: 2050000000 }, { name: "Z", level: 480, value: 1800000000 }],
          }),
        };
      return { status: 404, body: { error: "unexpected" } };
    };

    const before = Date.now();
    const snapshot = await fetchGuildSnapshot(opts());
    const after = Date.now();

    fs.writeFileSync(path.join(OUTPUT_DIR, "gs-02-snapshot.json"), JSON.stringify(snapshot, null, 2));

    expect(snapshot.fetchedAt).toBeInstanceOf(Date);
    expect(snapshot.fetchedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(snapshot.fetchedAt.getTime()).toBeLessThanOrEqual(after);
    expect(snapshot.members).toEqual([
      { name: "A", level: 800, vocation: "Elite Knight", exp: 8500000000 },
      { name: "B", level: 400, vocation: "Knight", exp: 1050000000 },
      { name: "Cher Panda", level: 500, vocation: "Master Sorcerer", exp: 2050000000 },
      { name: "D", level: 8, vocation: "None", exp: null },
    ]);

    expect(paths()).toEqual([
      "/api/v4/guild/Bambiki",
      "/dev/v4/highscores/Bona/experience/knights/1",
      "/dev/v4/highscores/Bona/experience/knights/2",
      "/dev/v4/highscores/Bona/experience/sorcerers/1",
    ]);

    // Odstęp >= 1100 ms między zapytaniami do dev (mierzony po stronie serwera, z małym marginesem na zegar).
    const dev = devRequests();
    for (let i = 1; i < dev.length; i += 1) {
      expect(dev[i].at - dev[i - 1].at).toBeGreaterThanOrEqual(1090);
    }

    // User-Agent bota, nie przeglądarki.
    for (const r of requests) {
      expect(r.headers["user-agent"]).toBe("guildstats-bot (+https://github.com/olchus/guildstats-bot)");
      expect(r.method).toBe("GET");
    }
  });

  test("koniec kategorii, gdy najniższy poziom strony jest niższy niż członka: brak strony 2, exp null", async () => {
    route = (req, url) => {
      if (url === "/api/v4/guild/Bambiki")
        return { status: 200, body: guildBody([{ name: "Low Knight", vocation: "Elite Knight", level: 300 }]) };
      if (url === "/dev/v4/highscores/Bona/experience/knights/1")
        return {
          status: 200, headers: RL_OK,
          body: highscoresBody({ category: "knights", page: 1, totalPages: 20, rows: [{ name: "Q", level: 310, value: 1 }, { name: "R", level: 290, value: 1 }] }),
        };
      return { status: 404, body: {} };
    };
    const snapshot = await fetchGuildSnapshot(opts());
    expect(snapshot.members).toEqual([{ name: "Low Knight", level: 300, vocation: "Elite Knight", exp: null }]);
    expect(paths()).toEqual(["/api/v4/guild/Bambiki", "/dev/v4/highscores/Bona/experience/knights/1"]);
  });

  test("remis poziomów na granicy strony: najniższy == poziom członka, więc pobiera kolejną stronę", async () => {
    route = (req, url) => {
      if (url === "/api/v4/guild/Bambiki")
        return { status: 200, body: guildBody([{ name: "Tie", vocation: "Royal Paladin", level: 300 }]) };
      if (url === "/dev/v4/highscores/Bona/experience/paladins/1")
        return {
          status: 200, headers: RL_OK,
          body: highscoresBody({ category: "paladins", page: 1, totalPages: 20, rows: [{ name: "Q", level: 320, value: 1 }, { name: "R", level: 300, value: 2 }] }),
        };
      if (url === "/dev/v4/highscores/Bona/experience/paladins/2")
        return {
          status: 200, headers: RL_OK,
          body: highscoresBody({ category: "paladins", page: 2, totalPages: 20, rows: [{ name: "TIE", level: 300, value: 777 }] }),
        };
      return { status: 404, body: {} };
    };
    const snapshot = await fetchGuildSnapshot(opts());
    expect(snapshot.members[0].exp).toBe(777);
    expect(devRequests()).toHaveLength(2);
  });

  test("ostatnia strona (total_pages) kończy kategorię", async () => {
    route = (req, url) => {
      if (url === "/api/v4/guild/Bambiki")
        return { status: 200, body: guildBody([{ name: "Ghost", vocation: "Druid", level: 50 }]) };
      if (url === "/dev/v4/highscores/Bona/experience/druids/1")
        return {
          status: 200, headers: RL_OK,
          body: highscoresBody({ category: "druids", page: 1, totalPages: 1, rows: [{ name: "Q", level: 900, value: 1 }] }),
        };
      return { status: 404, body: {} };
    };
    const snapshot = await fetchGuildSnapshot(opts());
    expect(snapshot.members[0].exp).toBeNull();
    expect(devRequests()).toHaveLength(1);
  });

  test("najwyżej 20 stron na kategorię, mimo total_pages = 50", async () => {
    route = (req, url) => {
      if (url === "/api/v4/guild/Bambiki")
        return { status: 200, body: guildBody([{ name: "Nowhere", vocation: "Exalted Monk", level: 10 }]) };
      const m = url.match(/^\/dev\/v4\/highscores\/Bona\/experience\/monks\/(\d+)$/);
      if (m) {
        const page = Number(m[1]);
        return {
          status: 200, headers: RL_OK,
          body: highscoresBody({ category: "monks", page, totalPages: 50, rows: [{ name: `M${page}`, level: 2000, value: 1 }] }),
        };
      }
      return { status: 404, body: {} };
    };
    const snapshot = await fetchGuildSnapshot(opts());
    expect(snapshot.members[0].exp).toBeNull();
    expect(devRequests()).toHaveLength(20);
    expect(devRequests()[19].path).toBe("/dev/v4/highscores/Bona/experience/monks/20");
  });
});

describe("GS-02: niedostępne lub zmienione źródło", () => {
  const guildOk = (url) =>
    url === "/api/v4/guild/Bambiki"
      ? { status: 200, body: guildBody([{ name: "A", vocation: "Elite Knight", level: 800 }]) }
      : null;

  test("highscores HTTP 500 trzy razy: 3 próby, błąd z etykietą, kategorią, stroną, HTTP 500 i adresem", async () => {
    route = (req, url) => guildOk(url) || { status: 500, headers: RL_OK, body: { error: "boom" } };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain("[tibiadata] highscores knights page 1 failed with HTTP 500");
    expect(err.message).toContain(`${baseUrl}/dev/v4/highscores/Bona/experience/knights/1`);
    expect(devRequests()).toHaveLength(3);
  });

  test("highscores HTTP 500, potem 200: ponowienie daje poprawny snapshot", async () => {
    let calls = 0;
    route = (req, url) => {
      const g = guildOk(url);
      if (g) return g;
      calls += 1;
      if (calls === 1) return { status: 500, headers: RL_OK, body: {} };
      return {
        status: 200, headers: RL_OK,
        body: highscoresBody({ category: "knights", page: 1, totalPages: 20, rows: [{ name: "A", level: 800, value: 123 }] }),
      };
    };
    const snapshot = await fetchGuildSnapshot(opts());
    expect(snapshot.members[0].exp).toBe(123);
    expect(devRequests()).toHaveLength(2);
  });

  test("HTTP 429: bez ponowień, błąd o limicie", async () => {
    route = (req, url) => guildOk(url) || { status: 429, headers: { "x-ratelimit-remaining-second": "0" }, body: { error: "too many" } };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain("[tibiadata] highscores knights page 1 failed with HTTP 429");
    expect(err.message).toMatch(/limit/);
    expect(devRequests()).toHaveLength(1);
  });

  test("x-ratelimit-remaining-hour: 0 przerywa z błędem o limicie i nie wysyła kolejnych zapytań", async () => {
    route = (req, url) => {
      const g = guildOk(url);
      if (g) return g;
      return {
        status: 200,
        headers: { "x-ratelimit-remaining-hour": "0", "x-ratelimit-remaining-second": "0" },
        body: highscoresBody({ category: "knights", page: 1, totalPages: 20, rows: [{ name: "Q", level: 1500, value: 1 }] }),
      };
    };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain("[tibiadata]");
    expect(err.message).toMatch(/limit/);
    expect(devRequests()).toHaveLength(1);
  });

  test("guild bez guild.members: czytelny błąd, brak zapytań do highscores", async () => {
    route = (req, url) => (url === "/api/v4/guild/Bambiki" ? { status: 200, body: { guild: { name: "Bambiki" } } } : { status: 404, body: {} });
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toContain("guild.members");
    expect(devRequests()).toHaveLength(0);
  });

  test("gildia bez członków: czytelny błąd", async () => {
    route = (req, url) => (url === "/api/v4/guild/Bambiki" ? { status: 200, body: guildBody([]) } : { status: 404, body: {} });
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toMatch(/no members/);
  });

  test("członek bez liczbowego poziomu: czytelny błąd", async () => {
    route = (req, url) =>
      url === "/api/v4/guild/Bambiki"
        ? { status: 200, body: { guild: { members: [{ name: "A", vocation: "Knight", level: "800" }] } } }
        : { status: 404, body: {} };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toMatch(/valid name or level/);
  });

  test("guild zwraca HTML zamiast JSON (zmieniony format): czytelny błąd", async () => {
    route = (req, url) =>
      url === "/api/v4/guild/Bambiki" ? { status: 200, headers: { "Content-Type": "text/html" }, body: "<html>maintenance</html>" } : { status: 404, body: {} };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toContain("guild.members");
  });

  test("guild HTTP 503 trzy razy: błąd z etykietą i adresem", async () => {
    route = () => ({ status: 503, body: {} });
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toContain("[tibiadata] guild request failed with HTTP 503");
    expect(err.message).toContain(`${baseUrl}/api/v4/guild/Bambiki`);
    expect(requests).toHaveLength(3);
  });

  test("highscores bez highscore_list: czytelny błąd", async () => {
    route = (req, url) => guildOk(url) || { status: 200, headers: RL_OK, body: { highscores: { world: "Bona" } } };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toContain("highscores.highscore_list");
    expect(err.message).toContain("knights page 1");
  });

  test("highscores bez total_pages (członek nieznaleziony): czytelny błąd", async () => {
    route = (req, url) => {
      const g = guildOk(url);
      if (g) return g;
      const body = highscoresBody({ category: "knights", page: 1, totalPages: 20, rows: [{ name: "Q", level: 1500, value: 1 }] });
      delete body.highscores.highscore_page;
      return { status: 200, headers: RL_OK, body };
    };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toContain("total_pages");
  });

  test("wiersz rankingu bez liczbowego level: czytelny błąd", async () => {
    route = (req, url) =>
      guildOk(url) || {
        status: 200, headers: RL_OK,
        body: highscoresBody({ category: "knights", page: 1, totalPages: 20, rows: [{ name: "Q", level: "1500", value: 1 }] }),
      };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toMatch(/no numeric level/);
  });

  test("szukany członek bez liczbowego value: czytelny błąd", async () => {
    route = (req, url) =>
      guildOk(url) || {
        status: 200, headers: RL_OK,
        body: highscoresBody({ category: "knights", page: 1, totalPages: 20, rows: [{ name: "A", level: 800, value: null }] }),
      };
    const err = await fetchGuildSnapshot(opts()).catch((e) => e);
    expect(err.message).toMatch(/"A" has no numeric value/);
  });

  test("serwer nie odpowiada (połączenie odrzucone): błąd [tibiadata] po 3 próbach", async () => {
    const tmp = http.createServer();
    await new Promise((resolve) => tmp.listen(0, "127.0.0.1", resolve));
    const deadPort = tmp.address().port;
    await new Promise((resolve) => tmp.close(resolve));
    const err = await fetchGuildSnapshot({
      apiUrl: `http://127.0.0.1:${deadPort}/api/v4`,
      devUrl: `http://127.0.0.1:${deadPort}/dev/v4`,
      guildName: "Bambiki",
      worldName: "Bona",
    }).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain("[tibiadata] guild request failed");
    expect(err.message).toContain(`127.0.0.1:${deadPort}/api/v4/guild/Bambiki`);
  });
});
