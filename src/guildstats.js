// Budowanie wierszy tabeli z gotowych wpisów: filtr, sortowanie, medale, formatowanie.
// Wygląd tabeli pilnuje test wzorcowy GS-01 (__tests__/tableLayout.test.js).

const NUMBER_FORMAT = new Intl.NumberFormat("en-US");

function formatSignedNumber(value) {
  if (value === null || value === undefined) return "-";
  if (value === 0) return "0";
  const abs = NUMBER_FORMAT.format(Math.abs(value));
  return value > 0 ? `+${abs}` : `-${abs}`;
}

function formatPlainNumber(value) {
  if (value === null || value === undefined) return "-";
  return NUMBER_FORMAT.format(value);
}

function compareForMode(mode) {
  const metricKey = mode === "monthly" ? "expMonthly" : "expDaily";

  return (left, right) => {
    const leftMetric = left[metricKey];
    const rightMetric = right[metricKey];

    if (leftMetric === null && rightMetric !== null) return 1;
    if (leftMetric !== null && rightMetric === null) return -1;
    if (leftMetric !== rightMetric) return (rightMetric || 0) - (leftMetric || 0);

    const leftMonthly = left.expMonthly ?? Number.NEGATIVE_INFINITY;
    const rightMonthly = right.expMonthly ?? Number.NEGATIVE_INFINITY;
    if (leftMonthly !== rightMonthly) return rightMonthly - leftMonthly;

    return left.name.localeCompare(right.name, "pl");
  };
}

function applyDecorations(entries, mode) {
  const medals = ["\u{1F947}", "\u{1F948}", "\u{1F949}"];

  return entries.map((entry, index) => {
    let displayName = index < medals.length ? `${medals[index]} ${entry.name}` : entry.name;

    if (mode === "daily" && entry.expDaily !== null && entry.expDaily < 0) {
      displayName = `\u2620\uFE0F ${displayName}`;
    }

    return { ...entry, displayName };
  });
}

// Celowo pomija osoby z zerowym albo nieznanym expem wczoraj, także w tabeli miesięcznej.
function buildRowsFromEntries(entries, mode = "daily") {
  const filtered = entries.filter((entry) => entry.expDaily !== null && entry.expDaily !== 0);
  const sorted = [...filtered].sort(compareForMode(mode));
  const decorated = applyDecorations(sorted, mode);

  const header =
    mode === "monthly"
      ? ["Nick", "Lvl", "Exp 30 days"]
      : ["Nick", "Lvl", "Exp yesterday", "Exp 7 days", "Exp 30 days"];

  const rows = decorated.map((entry) =>
    mode === "monthly"
      ? [entry.displayName, formatPlainNumber(entry.level), formatSignedNumber(entry.expMonthly)]
      : [
          entry.displayName,
          formatPlainNumber(entry.level),
          formatSignedNumber(entry.expDaily),
          formatSignedNumber(entry.expWeekly),
          formatSignedNumber(entry.expMonthly),
        ]
  );

  return [header, ...rows];
}

module.exports = {
  buildRowsFromEntries,
  __testing: {
    buildRowsFromEntries,
    formatSignedNumber,
  },
};
