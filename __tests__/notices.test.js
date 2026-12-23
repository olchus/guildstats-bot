// GS-03: krótkie komunikaty o błędach na kanał i bezpieczne opcje wiadomości.
const { formatErrorNotice, messageOptions } = require("../src/notices");

const LIMIT_ERROR = new Error(
  "[tibiadata] highscores knights page 1 failed with HTTP 429: request limit exceeded (https://dev.tibiadata.com/v4/highscores/Bona/experience/knights/1)"
);

describe("GS-03 komunikaty o błędach", () => {
  test("GS-03 K15: błąd limitu z crona dziennego z wzmianką właściciela, bez adresu", () => {
    const text = formatErrorNotice({ context: "dailyCron", error: LIMIT_ERROR, alertUserId: "123" });

    expect(text).toBe("<@123> Nie udało się wysłać dziennej tabeli: wyczerpany limit zapytań TibiaData. Szczegóły w logu.");
    expect(text).not.toMatch(/http/i);
  });

  test("GS-03 K15: bez ALERT_USER_ID komunikat nie ma wzmianki", () => {
    expect(formatErrorNotice({ context: "dailyCron", error: LIMIT_ERROR, alertUserId: "" })).toBe(
      "Nie udało się wysłać dziennej tabeli: wyczerpany limit zapytań TibiaData. Szczegóły w logu."
    );
  });

  test.each([
    ["monthlyCron", "[tibiadata] guild request failed with HTTP 503 (https://api.tibiadata.com/v4/guild/Bambiki)",
      "Nie udało się wysłać podsumowania miesiąca: brak danych z TibiaData (HTTP 503). Szczegóły w logu."],
    ["command", "[tibiadata] Hourly request limit of dev.tibiadata.com is exhausted. Try again later.",
      "Nie udało się przygotować tabeli: wyczerpany limit zapytań TibiaData. Szczegóły w logu."],
    ["command", "[tibiadata] guild request failed: timeout of 25000ms exceeded (https://api.tibiadata.com/v4/guild/Bambiki)",
      "Nie udało się przygotować tabeli: brak danych z TibiaData. Szczegóły w logu."],
    ["dailyCron", "[history] History file C:\\data\\history.json is not valid JSON: Unexpected token",
      "Nie udało się wysłać dziennej tabeli: błąd pliku historii. Szczegóły w logu."],
    ["command", "Cannot read properties of undefined (reading 'x')",
      "Nie udało się przygotować tabeli: nieoczekiwany błąd. Szczegóły w logu."],
  ])("GS-03 K15: %s / %s", (context, message, expected) => {
    expect(formatErrorNotice({ context, error: new Error(message) })).toBe(expected);
  });

  test("GS-03 K15: błąd bez obiektu Error też daje komunikat", () => {
    expect(formatErrorNotice({ context: "command", error: "boom" })).toBe(
      "Nie udało się przygotować tabeli: nieoczekiwany błąd. Szczegóły w logu."
    );
  });
});

describe("GS-03 opcje wiadomości", () => {
  test("GS-03 K16: wzmianki wyłączone poza właścicielem", () => {
    expect(messageOptions({ content: "x", alertUserId: "123" })).toEqual({
      content: "x",
      allowedMentions: { parse: [], users: ["123"] },
    });
  });

  test("GS-03 K16: bez ALERT_USER_ID lista users jest pusta, a pliki są przekazane", () => {
    const files = [{ name: "a.png" }];
    expect(messageOptions({ content: "@everyone x", files })).toEqual({
      content: "@everyone x",
      files,
      allowedMentions: { parse: [], users: [] },
    });
  });
});
