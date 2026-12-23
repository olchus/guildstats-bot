// GS-03: kiedy pobierać dane z TibiaData, a kiedy użyć zapisanej historii.
const fs = require("fs");
const os = require("os");
const path = require("path");

const { saveSnapshot, loadHistory } = require("../src/history");
const { ensureSnapshot, TRIGGERS, CooldownError, __testing } = require("../src/snapshotService");

const TZ = "Europe/Warsaw";
const NOW = new Date("2026-12-23T12:00:00Z");
const MIN = 60 * 1000;
const member = (name, exp) => ({ name, level: 500, vocation: "Elite Knight", exp });

let tmpDir;
let historyPath;

beforeEach(() => {
  __testing.resetState();
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gs-service-"));
  historyPath = path.join(tmpDir, "history.json");
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const seed = (iso, exp) =>
  saveSnapshot(historyPath, { fetchedAt: new Date(iso), members: [member("A", exp)] }, { timeZone: TZ });

const fetched = (exp) =>
  jest.fn().mockResolvedValue({ fetchedAt: NOW, members: [member("A", exp)] });

// Zegar przerwy (Date.now) ustawiany na chwilę wywołania; fetch może go przesunąć.
const ensure = (trigger, fetchSnapshot, now = NOW) => {
  jest.spyOn(Date, "now").mockReturnValue(now.getTime());
  return ensureSnapshot({ trigger, historyPath, fetchSnapshot, now, timeZone: TZ });
};

describe("GS-03 wyzwalacze", () => {
  test("GS-03: zasady pobierania dla wyzwalaczy", () => {
    expect(TRIGGERS).toEqual({
      dailyCron: { policy: "always", command: false },
      monthlyCron: { policy: "ifMissing", command: false },
      tabela: { policy: "never", command: true },
      tabelaForce: { policy: "ifMissing", command: true },
      monthly: { policy: "ifMissing", command: true },
      monthlyCached: { policy: "never", command: true },
    });
  });

  test("GS-03 K8: !tabela force przy dzisiejszym snapshocie nie woła pobierania", async () => {
    seed("2026-12-23T11:00:00Z", 100);
    const fetchSnapshot = fetched(999);

    const result = await ensure("tabelaForce", fetchSnapshot);

    expect(fetchSnapshot).not.toHaveBeenCalled();
    expect(result.dayKey).toBe("2026-12-23");
    expect(result.history.days["2026-12-23"].members[0].exp).toBe(100);
  });

  test("GS-03 K8: cron dzienny pobiera zawsze i nadpisuje dzisiejszy snapshot", async () => {
    seed("2026-12-23T11:00:00Z", 100);
    const fetchSnapshot = fetched(999);

    const result = await ensure("dailyCron", fetchSnapshot);

    expect(fetchSnapshot).toHaveBeenCalledTimes(1);
    expect(result.dayKey).toBe("2026-12-23");
    expect(loadHistory(historyPath).days["2026-12-23"].members[0].exp).toBe(999);
  });

  test.each(["tabelaForce", "monthly", "monthlyCron"])(
    "GS-03: %s bez dzisiejszego snapshotu pobiera i zapisuje",
    async (trigger) => {
      seed("2026-12-22T11:00:00Z", 100);
      const fetchSnapshot = fetched(999);

      const result = await ensure(trigger, fetchSnapshot);

      expect(fetchSnapshot).toHaveBeenCalledTimes(1);
      expect(result.dayKey).toBe("2026-12-23");
      expect(Object.keys(loadHistory(historyPath).days).sort()).toEqual(["2026-12-22", "2026-12-23"]);
    }
  );

  test("GS-03: !tabela nigdy nie pobiera i używa najnowszego zapisanego dnia", async () => {
    seed("2026-12-20T11:00:00Z", 50);
    seed("2026-12-22T11:00:00Z", 100);
    const fetchSnapshot = fetched(999);

    const result = await ensure("tabela", fetchSnapshot);

    expect(fetchSnapshot).not.toHaveBeenCalled();
    expect(result.dayKey).toBe("2026-12-22");
  });

  test("GS-03: !tabela przy pustej historii zwraca dayKey null bez pobierania", async () => {
    const fetchSnapshot = fetched(999);

    const result = await ensure("tabela", fetchSnapshot);

    expect(fetchSnapshot).not.toHaveBeenCalled();
    expect(result).toEqual({ history: { days: {} }, dayKey: null });
  });

  test("GS-03: błąd pobierania nie zmienia zapisanej historii", async () => {
    seed("2026-12-22T11:00:00Z", 100);
    const before = fs.readFileSync(historyPath, "utf8");
    const fetchSnapshot = jest.fn().mockRejectedValue(new Error("[tibiadata] boom"));

    await expect(ensure("dailyCron", fetchSnapshot)).rejects.toThrow("[tibiadata] boom");
    expect(fs.readFileSync(historyPath, "utf8")).toBe(before);
  });

  test("GS-03: nieznany wyzwalacz daje błąd", async () => {
    await expect(ensure("sometimes", fetched(1))).rejects.toThrow(/sometimes/);
  });
});

describe("GS-03 ochrona limitu", () => {
  test("GS-03 K11: dwa równoczesne wyzwalacze bez dzisiejszego snapshotu pobierają raz", async () => {
    let release;
    const fetchSnapshot = jest.fn(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ fetchedAt: NOW, members: [member("A", 1)] });
        })
    );

    const first = ensure("tabelaForce", fetchSnapshot);
    const second = ensure("monthly", fetchSnapshot);
    await new Promise((resolve) => setImmediate(resolve));
    release();

    const [a, b] = await Promise.all([first, second]);
    expect(fetchSnapshot).toHaveBeenCalledTimes(1);
    expect(a.dayKey).toBe("2026-12-23");
    expect(b.dayKey).toBe("2026-12-23");
  });

  test("GS-03 K13: po nieudanym pobraniu komenda przez 15 min nie pobiera i dostaje liczbę minut", async () => {
    const failing = jest.fn().mockRejectedValue(new Error("[tibiadata] boom"));
    await expect(ensure("tabelaForce", failing, NOW)).rejects.toThrow("boom");

    const fetchSnapshot = fetched(1);
    const promise = ensure("tabelaForce", fetchSnapshot, new Date(NOW.getTime() + 4 * MIN));

    await expect(promise).rejects.toBeInstanceOf(CooldownError);
    await expect(promise).rejects.toThrow(
      "Pobieranie danych z TibiaData nie udało się. Spróbuj ponownie za 11 min."
    );
    expect(fetchSnapshot).not.toHaveBeenCalled();
  });

  test("GS-03 K13: cron w trakcie przerwy pobiera, a po 15 min komendy znów pobierają", async () => {
    const failing = jest.fn().mockRejectedValue(new Error("[tibiadata] boom"));
    await expect(ensure("monthly", failing, NOW)).rejects.toThrow("boom");

    const cronFetch = fetched(1);
    await ensure("dailyCron", cronFetch, new Date(NOW.getTime() + 5 * MIN));
    expect(cronFetch).toHaveBeenCalledTimes(1);

    // Od nowa, bez dzisiejszego stanu zapisanego przez cron.
    __testing.resetState();
    fs.rmSync(historyPath, { force: true });
    await expect(ensure("tabelaForce", failing, NOW)).rejects.toThrow("boom");
    const later = fetched(2);
    await ensure("tabelaForce", later, new Date(NOW.getTime() + 15 * MIN));
    expect(later).toHaveBeenCalledTimes(1);
  });

  test("GS-03 K13: przerwa nie blokuje komendy, gdy dzisiejszy snapshot już jest", async () => {
    const failing = jest.fn().mockRejectedValue(new Error("[tibiadata] boom"));
    await expect(ensure("dailyCron", failing, NOW)).rejects.toThrow("boom");
    seed("2026-12-23T11:00:00Z", 100);

    const result = await ensure("tabelaForce", fetched(1), new Date(NOW.getTime() + MIN));
    expect(result.dayKey).toBe("2026-12-23");
  });

  test("GS-03 (recenzja): przerwa liczy się od chwili błędu, a nie od startu pobrania", async () => {
    const slowFailing = jest.fn(async () => {
      Date.now.mockReturnValue(NOW.getTime() + 5 * MIN); // pobieranie trwało 5 min
      throw new Error("[tibiadata] boom");
    });
    await expect(ensure("tabelaForce", slowFailing, NOW)).rejects.toThrow("boom");

    await expect(ensure("tabelaForce", fetched(1), new Date(NOW.getTime() + 6 * MIN))).rejects.toThrow(
      "Spróbuj ponownie za 14 min."
    );
  });

  test("GS-03 (recenzja): błąd zapisu historii nie włącza przerwy dla komend", async () => {
    fs.writeFileSync(historyPath, "{ uszkodzony", "utf8");
    await expect(ensure("dailyCron", fetched(1), NOW)).rejects.toThrow(/\[history\]/);

    fs.rmSync(historyPath);
    const fetchSnapshot = fetched(2);
    await ensure("tabelaForce", fetchSnapshot, new Date(NOW.getTime() + MIN));
    expect(fetchSnapshot).toHaveBeenCalledTimes(1);
  });
});