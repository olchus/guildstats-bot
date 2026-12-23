// GS-03: wysyłka tabeli dla wyzwalacza, bez Discorda (kanał z send: jest.fn()).
const fs = require("fs");
const os = require("os");
const path = require("path");

const cache = require("../src/cache");
const { saveSnapshot } = require("../src/history");
const { runTableJob, EMPTY_HISTORY_MESSAGE } = require("../src/tableJobs");
const { __testing: service } = require("../src/snapshotService");

const NOW = new Date("2026-12-23T12:00:09Z");
const member = (name, exp, level = 500) => ({ name, level, vocation: "Elite Knight", exp });

let tmpDir;
let config;
let channel;
let render;
let log;

beforeEach(() => {
  cache.clear();
  service.resetState();
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-jobs-"));
  config = { dataDir: tmpDir, timezone: "Europe/Warsaw", alertUserId: "123", pngWidth: 980, pngScale: 2, puppeteerExecutablePath: "x" };
  channel = { send: jest.fn().mockResolvedValue(undefined) };
  render = jest.fn().mockResolvedValue(Buffer.from("png"));
  log = { error: jest.fn() };
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const seedYesterday = () =>
  saveSnapshot(
    path.join(tmpDir, "history.json"),
    { fetchedAt: new Date("2026-12-22T12:00:00Z"), members: [member("A", 1000)] },
    { timeZone: "Europe/Warsaw" }
  );

const fetchToday = () =>
  jest.fn().mockResolvedValue({ fetchedAt: NOW, members: [member("A", 1500)] });

const run = (trigger, fetchSnapshot, now = NOW) =>
  runTableJob({ channel, trigger, config, fetchSnapshot, render, now, log });

describe("GS-03 wysyłka tabeli", () => {
  test("GS-03: !tabela przy pustej historii odpowiada komunikatem bez pobierania", async () => {
    const fetchSnapshot = fetchToday();
    await run("tabela", fetchSnapshot);

    expect(fetchSnapshot).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
    expect(channel.send).toHaveBeenCalledWith({
      content: EMPTY_HISTORY_MESSAGE,
      allowedMentions: { parse: [], users: [] },
    });
    expect(EMPTY_HISTORY_MESSAGE).toBe("Brak zapisanych danych. Użyj !tabela force.");
  });

  test("GS-03: cron dzienny renderuje tabelę z przyrostów i wysyła ją z czasem snapshotu", async () => {
    seedYesterday();
    await run("dailyCron", fetchToday());

    expect(render).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "GuildStats - Bambiki",
        ts: "Dane z: 2026-12-23 13:00:09 (Europe/Warsaw)",
        rows: [
          ["Nick", "Lvl", "Exp yesterday", "Exp 7 days", "Exp 30 days"],
          ["\u{1F947} A", "500", "+500", "-", "-"],
        ],
      })
    );
    const sent = channel.send.mock.calls[0][0];
    expect(sent.content).toBe("GuildStats - dane z: 2026-12-23 13:00:09 (Europe/Warsaw)");
    expect(sent.files[0].name).toBe("guildstats.png");
    expect(sent.allowedMentions).toEqual({ parse: [], users: [] });
  });

  test("GS-03 K14: !tabela force po cronie używa cache PNG i dopisuje wiek cache", async () => {
    seedYesterday();
    await run("dailyCron", fetchToday());
    const fetchSnapshot = fetchToday();

    await run("tabelaForce", fetchSnapshot, new Date(NOW.getTime() + 5 * 60 * 1000));

    expect(fetchSnapshot).not.toHaveBeenCalled();
    expect(render).toHaveBeenCalledTimes(1);
    expect(channel.send.mock.calls[1][0].content).toBe(
      "GuildStats - dane z: 2026-12-23 13:00:09 (Europe/Warsaw) (cache 5m)"
    );
  });

  test("GS-03: !monthly wysyła tabelę miesięczną z tytułem i treścią jak dotąd", async () => {
    seedYesterday();
    await run("monthly", fetchToday());

    expect(render.mock.calls[0][0].title).toBe("GuildStats - Podsumowanie miesiąca (Exp 30 days)");
    expect(render.mock.calls[0][0].rows[0]).toEqual(["Nick", "Lvl", "Exp 30 days"]);
    const sent = channel.send.mock.calls[0][0];
    expect(sent.content).toBe("Miesięczne podsumowanie XP - 2026-12-23 13:00:09 (Europe/Warsaw)");
    expect(sent.files[0].name).toBe("guildstats-monthly.png");
  });

  test("GS-03: błąd crona trafia na kanał z wzmianką właściciela, a pełny błąd do logu", async () => {
    const error = new Error("[tibiadata] guild request failed with HTTP 503 (https://api.tibiadata.com/v4/guild/Bambiki)");
    await run("dailyCron", jest.fn().mockRejectedValue(error));

    expect(log.error).toHaveBeenCalledWith("[dailyCron] ERROR:", error);
    expect(channel.send).toHaveBeenCalledWith({
      content: "<@123> Nie udało się wysłać dziennej tabeli: brak danych z TibiaData (HTTP 503). Szczegóły w logu.",
      allowedMentions: { parse: [], users: ["123"] },
    });
  });

  test("GS-03 K13: komenda w trakcie przerwy dostaje komunikat o przerwie, bez wzmianki", async () => {
    const clock = jest.spyOn(Date, "now").mockReturnValue(NOW.getTime());
    await run("tabelaForce", jest.fn().mockRejectedValue(new Error("[tibiadata] boom")));
    channel.send.mockClear();

    clock.mockReturnValue(NOW.getTime() + 60 * 1000);
    await run("tabelaForce", fetchToday(), new Date(NOW.getTime() + 60 * 1000));
    clock.mockRestore();

    expect(channel.send).toHaveBeenCalledWith({
      content: "Pobieranie danych z TibiaData nie udało się. Spróbuj ponownie za 14 min.",
      allowedMentions: { parse: [], users: [] },
    });
  });

  test("GS-03 (recenzja): cron nie używa cache PNG, nawet przy tym samym snapshocie", async () => {
    seedYesterday();
    await run("dailyCron", fetchToday());
    await run("dailyCron", fetchToday());

    expect(render).toHaveBeenCalledTimes(2);
    expect(channel.send.mock.calls[1][0].content).not.toMatch(/cache/);
  });

  test("GS-03 (audyt): równoczesne !tabela renderują raz, a renderów nigdy nie ma kilku naraz", async () => {
    seedYesterday();
    await run("dailyCron", fetchToday());
    cache.clear();
    render.mockClear();

    let active = 0;
    let maxActive = 0;
    render.mockImplementation(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 20));
      active -= 1;
      return Buffer.from("png");
    });

    await Promise.all([run("tabela"), run("tabela"), run("monthly"), run("tabela")]);

    expect(render).toHaveBeenCalledTimes(2); // dzienna raz, miesięczna raz
    expect(maxActive).toBe(1);
    expect(channel.send).toHaveBeenCalledTimes(5);
  });

  test("GS-05 K5: monthlyCached nie pobiera i wysyła tabelę miesięczną z najnowszego dnia", async () => {
    seedYesterday();
    const fetchSnapshot = fetchToday();

    await run("monthlyCached", fetchSnapshot);

    expect(fetchSnapshot).not.toHaveBeenCalled();
    expect(render.mock.calls[0][0].rows[0]).toEqual(["Nick", "Lvl", "Exp 30 days"]);
    expect(channel.send.mock.calls[0][0].content).toBe(
      "Miesięczne podsumowanie XP - 2026-12-22 13:00:00 (Europe/Warsaw)"
    );
  });

  test("GS-05 K5: monthlyCached przy pustej historii wysyła komunikat o braku danych", async () => {
    const fetchSnapshot = fetchToday();

    await run("monthlyCached", fetchSnapshot);

    expect(fetchSnapshot).not.toHaveBeenCalled();
    expect(channel.send.mock.calls[0][0].content).toBe(EMPTY_HISTORY_MESSAGE);
  });

  test("GS-03: błąd wysyłki komunikatu o błędzie nie wychodzi poza runTableJob", async () => {
    channel.send.mockRejectedValue(new Error("Discord down"));
    await expect(run("dailyCron", jest.fn().mockRejectedValue(new Error("x")))).resolves.toBeUndefined();
    expect(log.error).toHaveBeenCalledTimes(2);
  });
});
