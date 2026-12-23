// GS-03: historia dziennych stanów i liczenie przyrostów.
const fs = require("fs");
const os = require("os");
const path = require("path");

const { dateKey, loadHistory, saveSnapshot, computeEntries } = require("../src/history");
const { __testing: guildstats } = require("../src/guildstats");

const TZ = "Europe/Warsaw";

const snap = (members, fetchedAt = "2026-12-23T12:00:00.000Z") => ({ fetchedAt, members });
const m = (name, exp, level = 500, vocation = "Elite Knight") => ({ name, level, vocation, exp });
const historyOf = (days) => ({ days });

let tmpDir;
let historyPath;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-history-"));
  historyPath = path.join(tmpDir, "history.json");
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("GS-03 przyrosty", () => {
  const FULL = historyOf({
    "2026-12-23": snap([m("A", 1000000, 700)]),
    "2026-12-22": snap([m("A", 990000, 699)]),
    "2026-12-16": snap([m("A", 900000, 690)]),
    "2026-11-23": snap([m("A", 500000, 650)]),
  });

  test("GS-03 K1: przyrosty z dnia poprzedniego, 7 i 30 dni wstecz, poziom z dzisiaj", () => {
    expect(computeEntries(FULL, "2026-12-23")).toEqual([
      { name: "A", level: 700, expDaily: 10000, expWeekly: 100000, expMonthly: 500000 },
    ]);
  });

  test("GS-03 K2: brak snapshotu sprzed 7 dni daje expWeekly null, reszta bez zmian", () => {
    const { "2026-12-16": _removed, ...days } = FULL.days;
    expect(computeEntries(historyOf(days), "2026-12-23")).toEqual([
      { name: "A", level: 700, expDaily: 10000, expWeekly: null, expMonthly: 500000 },
    ]);
  });

  test("GS-03 K3: exp null dziś albo w dniu porównania daje null w tej kolumnie", () => {
    const history = historyOf({
      "2026-12-23": snap([m("A", 1000, 300), m("B", null, 200)]),
      "2026-12-22": snap([m("A", null, 300), m("B", 500, 200)]),
      "2026-12-16": snap([m("A", 400, 300), m("B", 100, 200)]),
    });

    expect(computeEntries(history, "2026-12-23")).toEqual([
      { name: "A", level: 300, expDaily: null, expWeekly: 600, expMonthly: null },
      { name: "B", level: 200, expDaily: null, expWeekly: null, expMonthly: null },
    ]);
  });

  test("GS-03: członek nieobecny w starszym snapshocie ma null, a nick pasuje bez wielkości liter", () => {
    const history = historyOf({
      "2026-12-23": snap([m("Cher Panda", 2000, 1429), m("Nowy", 500, 100)]),
      "2026-12-22": snap([m("cher panda", 1500, 1429)]),
    });

    expect(computeEntries(history, "2026-12-23")).toEqual([
      { name: "Cher Panda", level: 1429, expDaily: 500, expWeekly: null, expMonthly: null },
      { name: "Nowy", level: 100, expDaily: null, expWeekly: null, expMonthly: null },
    ]);
  });

  test("GS-03: dzień bez snapshotu nie jest liczony z dwóch dni", () => {
    const history = historyOf({
      "2026-12-23": snap([m("A", 3000)]),
      "2026-12-21": snap([m("A", 1000)]),
    });

    expect(computeEntries(history, "2026-12-23")[0].expDaily).toBeNull();
  });

  test("GS-03: przyrosty liczone przez granicę miesiąca i roku", () => {
    const history = historyOf({
      "2027-01-02": snap([m("A", 5000)]),
      "2027-01-01": snap([m("A", 4000)]),
      "2026-12-26": snap([m("A", 3000)]),
      "2026-12-03": snap([m("A", 1000)]),
    });

    expect(computeEntries(history, "2027-01-02")[0]).toMatchObject({
      expDaily: 1000,
      expWeekly: 2000,
      expMonthly: 4000,
    });
  });

  test("GS-03 K4: w obu tabelach jest tylko członek z niezerowym expem wczoraj i nie ma wiersza Total", () => {
    const entries = [
      { name: "A", level: 700, expDaily: 100, expWeekly: 300, expMonthly: 1000 },
      { name: "B", level: 500, expDaily: 0, expWeekly: 200, expMonthly: 500 },
      { name: "C", level: 100, expDaily: null, expWeekly: null, expMonthly: null },
    ];

    const daily = guildstats.buildRowsFromEntries(entries, "daily");
    const monthly = guildstats.buildRowsFromEntries(entries, "monthly");

    expect(daily.slice(1)).toEqual([["\u{1F947} A", "700", "+100", "+300", "+1,000"]]);
    expect(monthly.slice(1)).toEqual([["\u{1F947} A", "700", "+1,000"]]);
    expect([...daily, ...monthly].some((row) => /total/i.test(row[0]))).toBe(false);
  });
});

describe("GS-03 zapis historii", () => {
  test("GS-03: dateKey liczy dzień w podanej strefie", () => {
    expect(dateKey(new Date("2026-12-23T12:00:00Z"), TZ)).toBe("2026-12-23");
    expect(dateKey(new Date("2026-12-23T23:30:00Z"), TZ)).toBe("2026-12-24");
    // czas letni: 22:30 UTC to już 00:30 następnego dnia w Warszawie
    expect(dateKey(new Date("2026-07-10T22:30:00Z"), TZ)).toBe("2026-07-11");
  });

  test("GS-03: brak pliku to pusta historia", () => {
    expect(loadHistory(historyPath)).toEqual({ days: {} });
  });

  test("GS-03 K5: po zapisie 36. dnia plik ma 35 dat, bez najstarszej", () => {
    const start = Date.UTC(2026, 10, 1, 12); // 2026-11-01 12:00 UTC
    for (let i = 0; i < 36; i += 1) {
      const fetchedAt = new Date(start + i * 24 * 3600 * 1000);
      saveSnapshot(historyPath, { fetchedAt, members: [m("A", i)] }, { timeZone: TZ });
    }

    const keys = Object.keys(loadHistory(historyPath).days).sort();
    expect(keys).toHaveLength(35);
    expect(keys[0]).toBe("2026-11-02");
    expect(keys[34]).toBe("2026-12-06");
  });

  test("GS-03 K6: drugi zapis z tego samego dnia nadpisuje pierwszy, dzień liczony w Europe/Warsaw", () => {
    saveSnapshot(historyPath, { fetchedAt: new Date("2026-12-23T23:30:00Z"), members: [m("A", 1)] }, { timeZone: TZ });
    saveSnapshot(historyPath, { fetchedAt: new Date("2026-12-24T10:00:00Z"), members: [m("A", 2)] }, { timeZone: TZ });

    const { days } = loadHistory(historyPath);
    expect(Object.keys(days)).toEqual(["2026-12-24"]);
    expect(days["2026-12-24"]).toEqual({
      fetchedAt: "2026-12-24T10:00:00.000Z",
      members: [m("A", 2)],
    });
  });

  test("GS-03: zapis jest atomowy i nie zostawia pliku tymczasowego", () => {
    saveSnapshot(historyPath, { fetchedAt: new Date("2026-12-23T12:00:00Z"), members: [m("A", 1)] }, { timeZone: TZ });

    expect(fs.readdirSync(tmpDir)).toEqual(["history.json"]);
    expect(() => JSON.parse(fs.readFileSync(historyPath, "utf8"))).not.toThrow();
  });

  test("GS-03 K7: uszkodzony history.json daje błąd ze ścieżką pliku", () => {
    fs.writeFileSync(historyPath, "{ to nie jest json", "utf8");

    expect(() => loadHistory(historyPath)).toThrow(historyPath);
    expect(() =>
      saveSnapshot(historyPath, { fetchedAt: new Date(), members: [] }, { timeZone: TZ })
    ).toThrow(historyPath);
    // uszkodzony plik nie zostaje nadpisany pustą historią
    expect(fs.readFileSync(historyPath, "utf8")).toBe("{ to nie jest json");
  });
});
