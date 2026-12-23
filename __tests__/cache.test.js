// GS-03 K14: cache PNG związany ze snapshotem i trybem, a nie z czasem.
const cache = require("../src/cache");

const PNG_A = Buffer.from("png-a");
const PNG_B = Buffer.from("png-b");

beforeEach(() => cache.clear());

describe("GS-03 cache PNG", () => {
  test("GS-03 K14: obrazek z tego samego fetchedAt i trybu jest użyty ponownie", () => {
    cache.set(PNG_A, { fetchedAt: "2026-12-23T12:00:00.000Z", mode: "daily", createdAt: new Date("2026-12-23T12:01:00Z") });

    const hit = cache.find({ fetchedAt: "2026-12-23T12:00:00.000Z", mode: "daily" });
    expect(hit.pngBuffer).toBe(PNG_A);
    expect(cache.ageText("daily", new Date("2026-12-23T12:31:00Z"))).toBe("30m");
  });

  test("GS-03 K14: inne fetchedAt albo inny tryb to brak trafienia", () => {
    cache.set(PNG_A, { fetchedAt: "2026-12-23T12:00:00.000Z", mode: "daily" });

    expect(cache.find({ fetchedAt: "2026-12-24T12:00:00.000Z", mode: "daily" })).toBeNull();
    expect(cache.find({ fetchedAt: "2026-12-23T12:00:00.000Z", mode: "monthly" })).toBeNull();
  });

  test("GS-03 K14: nowy obrazek zastępuje poprzedni", () => {
    cache.set(PNG_A, { fetchedAt: "2026-12-23T12:00:00.000Z", mode: "daily" });
    cache.set(PNG_B, { fetchedAt: "2026-12-24T12:00:00.000Z", mode: "daily" });

    expect(cache.find({ fetchedAt: "2026-12-23T12:00:00.000Z", mode: "daily" })).toBeNull();
    expect(cache.find({ fetchedAt: "2026-12-24T12:00:00.000Z", mode: "daily" }).pngBuffer).toBe(PNG_B);
  });

  test("GS-03: wiek cache w sekundach poniżej minuty", () => {
    cache.set(PNG_A, { fetchedAt: "x", mode: "daily", createdAt: new Date("2026-12-23T12:00:00Z") });
    expect(cache.ageText("daily", new Date("2026-12-23T12:00:42Z"))).toBe("42s");
  });

  test("GS-03 (audyt): tabela dzienna i miesięczna mają osobne miejsca w cache", () => {
    cache.set(PNG_A, { fetchedAt: "t", mode: "daily" });
    cache.set(PNG_B, { fetchedAt: "t", mode: "monthly" });

    expect(cache.find({ fetchedAt: "t", mode: "daily" }).pngBuffer).toBe(PNG_A);
    expect(cache.find({ fetchedAt: "t", mode: "monthly" }).pngBuffer).toBe(PNG_B);
  });
});
