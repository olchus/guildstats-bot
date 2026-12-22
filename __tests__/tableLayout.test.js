// GS-01: wzorzec wyglądu tabeli. Dane z prawdziwej tabeli dziennej z 2026-12-16
// (docs/reference/daily-table-2026-12-16.png), podane w innej kolejności niż na zrzucie.
const fs = require("fs");
const path = require("path");

const { __testing: guildstats } = require("../src/guildstats");
const { __testing: renderPng } = require("../src/renderPng");

const GOLDEN_HTML_PATH = path.join(__dirname, "fixtures", "daily-table.golden.html");

const entry = (name, level, expDaily, expWeekly, expMonthly) => ({
  name,
  level,
  expDaily,
  expWeekly,
  expMonthly,
  isTotal: false,
});

const ENTRIES = [
  entry("Vastik", 700, 504000, 6690561, 92798418),
  entry("Cher Panda", 1428, 97517901, -34756262, 338630615),
  entry("Delix Cane", 511, 199952, 20318397, 65049225),
  entry("Graudenz", 751, 7514036, 36448348, 204166582),
  entry("Maryla Manson", 782, 4220231, 51195704, 121164276),
  entry("Jestem Ryba Lesna", 775, 7838309, 65313406, 281458979),
  entry("Ancia Meria", 722, 5911596, 33797266, 114162216),
  entry("Joldrikya Zarobas", 509, 5029747, 31705985, 104091500),
  entry("Deader Angel", 578, 5037048, 22676435, 90734881),
  entry("Zero Wczoraj", 400, 0, 1000, 50000),
  entry("Bez Danych", 150, null, null, null),
];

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

const HTML_ARGS = {
  title: "GuildStats - Bambiki",
  ts: "Dane z: 2026-12-16 13:00:09 (Europe/Warsaw)",
};

describe("GS-01 wzorzec tabeli", () => {
  test("GS-01 K1: tabela dzienna z danych wzorca ma kolejność i format ze zrzutu, bez Total i odfiltrowanych", () => {
    expect(guildstats.buildRowsFromEntries(ENTRIES, "daily")).toEqual(EXPECTED_DAILY);
  });

  test("GS-01 K2: tabela miesięczna z danych wzorca jest malejąco po 30 dniach", () => {
    expect(guildstats.buildRowsFromEntries(ENTRIES, "monthly")).toEqual(EXPECTED_MONTHLY);
  });

  test("GS-01 K3: HTML tabeli dziennej jest równy zapisanemu wzorcowi", () => {
    // Końce linii zależą od systemu (git na Windowsie zamienia LF na CRLF w table.css).
    const toLf = (text) => text.replace(/\r\n/g, "\n");
    const golden = fs.readFileSync(GOLDEN_HTML_PATH, "utf8");
    expect(toLf(renderPng.buildHtml({ ...HTML_ARGS, rows: EXPECTED_DAILY }))).toBe(toLf(golden));
  });

  test("GS-01 K4: HTML koloruje znaki, nie ma wiersza total i escapuje nicki", () => {
    const html = renderPng.buildHtml({
      ...HTML_ARGS,
      rows: [...EXPECTED_DAILY, ["<b>X</b>", "1", "+1", "+1", "+1"]],
    });

    expect(html).toContain('<span class="pos">+97,517,901</span>');
    expect(html).toContain('<span class="neg">-34,756,262</span>');
    expect(html).not.toContain('class="total"');
    expect(html).toContain("&lt;b&gt;X&lt;/b&gt;");
    expect(html).not.toContain("<b>X</b>");
  });

  test.each([
    ["daily", "\u2620\uFE0F \u{1F947} Minus Jeden"],
    ["monthly", "\u{1F947} Minus Jeden"],
  ])("GS-01 K5: ujemny exp wczoraj w trybie %s", (mode, expectedName) => {
    const rows = guildstats.buildRowsFromEntries([entry("Minus Jeden", 300, -50, 100, 1000)], mode);
    expect(rows[1][0]).toBe(expectedName);
    expect(rows[1][2]).toBe(mode === "daily" ? "-50" : "+1,000");
  });

  test("GS-01: brak danych to „-”, a remis rozstrzyga exp 30 dni, potem nick", () => {
    const rows = guildstats.buildRowsFromEntries(
      [
        entry("Beta", 300, 100, null, 500),
        entry("Alfa", 300, 100, null, 500),
        entry("Gamma", 300, 100, null, 900),
      ],
      "daily"
    );

    expect(rows.slice(1).map((row) => row[0])).toEqual([
      "\u{1F947} Gamma",
      "\u{1F948} Alfa",
      "\u{1F949} Beta",
    ]);
    expect(rows[1][3]).toBe("-");
  });

  test("GS-01: w tabeli miesięcznej brak exp 30 dni jest na końcu, a zero to „0” bez znaku", () => {
    const monthly = guildstats.buildRowsFromEntries(
      [entry("Bez Miesiaca", 300, 100, 0, null), entry("Z Miesiacem", 300, 50, 0, 0)],
      "monthly"
    );
    expect(monthly.slice(1)).toEqual([
      ["\u{1F947} Z Miesiacem", "300", "0"],
      ["\u{1F948} Bez Miesiaca", "300", "-"],
    ]);

    const daily = guildstats.buildRowsFromEntries([entry("Z Miesiacem", 300, 50, 0, 0)], "daily");
    expect(daily[1]).toEqual(["\u{1F947} Z Miesiacem", "300", "+50", "0", "0"]);
  });
});
