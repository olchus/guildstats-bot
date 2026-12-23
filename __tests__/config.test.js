// GS-04: katalog na dane w konfiguracji i tworzenie go przy zapisie.
const fs = require("fs");
const os = require("os");
const path = require("path");

const { saveSnapshot } = require("../src/history");

function loadConfig(env) {
  const saved = { ...process.env };
  Object.assign(process.env, { DISCORD_TOKEN: "t", DISCORD_CHANNEL_ID: "c" });
  delete process.env.DATA_DIR;
  delete process.env.ALERT_USER_ID;
  Object.assign(process.env, env);
  try {
    let config;
    jest.isolateModules(() => {
      ({ config } = require("../src/config"));
    });
    return config;
  } finally {
    process.env = saved;
  }
}

describe("GS-04 katalog na dane", () => {
  test("GS-04 K1: bez DATA_DIR katalog to ./data", () => {
    expect(loadConfig({}).dataDir).toBe("./data");
  });

  test("GS-04 K1: DATA_DIR=/x ustawia katalog /x", () => {
    expect(loadConfig({ DATA_DIR: "/x" }).dataDir).toBe("/x");
  });

  test("GS-03: domyślne źródło danych to TibiaData dla Bambiki na Bonie, bez wzmianki", () => {
    const config = loadConfig({});
    expect(config).toMatchObject({
      tibiadataApiUrl: "https://api.tibiadata.com/v4",
      tibiadataDevUrl: "https://dev.tibiadata.com/v4",
      guildName: "Bambiki",
      worldName: "Bona",
      alertUserId: "",
    });
    expect(config).not.toHaveProperty("sourceUrl");
    expect(config).not.toHaveProperty("cacheTtlMin");
  });

  test("GS-03 (recenzja): poprawne liczbowe ALERT_USER_ID jest przyjęte", () => {
    expect(loadConfig({ ALERT_USER_ID: "123456789012345678" }).alertUserId).toBe("123456789012345678");
  });

  test.each(["@olchus2137", "olchus2137", "12ab"])(
    "GS-03 (recenzja): ALERT_USER_ID=%s nie jest liczbowym ID – ostrzeżenie i brak wzmianki",
    (value) => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      try {
        expect(loadConfig({ ALERT_USER_ID: value }).alertUserId).toBe("");
        expect(warn).toHaveBeenCalledWith(expect.stringMatching(/ALERT_USER_ID/));
      } finally {
        warn.mockRestore();
      }
    }
  );

  test("GS-04 K2: zapis historii do nieistniejącego katalogu tworzy go", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "gs-datadir-"));
    const filePath = path.join(root, "nested", "data", "history.json");
    try {
      saveSnapshot(filePath, { fetchedAt: new Date("2026-12-23T12:00:00Z"), members: [] }, { timeZone: "Europe/Warsaw" });
      expect(fs.existsSync(filePath)).toBe(true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
