const fs = require("fs");
const path = require("path");

// GS-03: historia dziennych stanów exp i liczenie przyrostów. Format pliku:
// { "days": { "RRRR-MM-DD": { "fetchedAt": ISO, "members": [{ name, level, vocation, exp }] } } }

const KEEP_DAYS = 35;
const DAY_MS = 24 * 60 * 60 * 1000;

// Dzień kalendarzowy w podanej strefie, np. "2026-12-23".
function dateKey(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

// Klucz dnia przesunięty o podaną liczbę dni (arytmetyka na samych datach, bez stref).
function shiftDayKey(key, days) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
}

function loadHistory(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return { days: {} };
    throw new Error(`[history] Cannot read history file ${filePath}: ${error.message}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`[history] History file ${filePath} is not valid JSON: ${error.message}`);
  }

  if (!parsed || typeof parsed.days !== "object" || parsed.days === null || Array.isArray(parsed.days)) {
    throw new Error(`[history] History file ${filePath} has no "days" object`);
  }
  return parsed;
}

// Zapisuje snapshot pod dniem z `fetchedAt` w strefie `timeZone`, nadpisując ten dzień.
// Zostawia KEEP_DAYS najnowszych dni. Zapis przez plik tymczasowy i zmianę nazwy.
function saveSnapshot(filePath, snapshot, { timeZone }) {
  const history = loadHistory(filePath);
  const fetchedAt = new Date(snapshot.fetchedAt);
  const key = dateKey(fetchedAt, timeZone);

  const days = { ...history.days, [key]: { fetchedAt: fetchedAt.toISOString(), members: snapshot.members } };
  const kept = Object.keys(days).sort().slice(-KEEP_DAYS);
  const next = { days: Object.fromEntries(kept.map((day) => [day, days[day]])) };

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  try {
    // fsync przed zmianą nazwy: po zaniku zasilania nie zostanie pusty plik.
    const fd = fs.openSync(tmpPath, "w");
    try {
      fs.writeSync(fd, JSON.stringify(next));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpPath, filePath);
  } catch (error) {
    fs.rmSync(tmpPath, { force: true });
    throw new Error(`[history] Cannot write history file ${filePath}: ${error.message}`);
  }

  return { history: next, dayKey: key };
}

function expByName(day) {
  const map = new Map();
  for (const member of day?.members ?? []) {
    map.set(String(member.name).toLowerCase(), member.exp);
  }
  return map;
}

function gain(todayExp, pastExp) {
  if (!Number.isFinite(todayExp) || !Number.isFinite(pastExp)) return null;
  return todayExp - pastExp;
}

// GS-06: dla każdego nicku exp z najstarszego dnia od D-`windowDays` do D-1, w którym go znamy.
function oldestExpByName(history, dayKey, windowDays) {
  const oldest = new Map();
  for (let back = windowDays; back >= 1; back -= 1) {
    for (const [name, exp] of expByName(history.days[shiftDayKey(dayKey, -back)])) {
      if (!oldest.has(name) && Number.isFinite(exp)) oldest.set(name, exp);
    }
  }
  return oldest;
}

// Wpisy do tabeli dla członków ze snapshotu z dnia `dayKey`.
// „Wczoraj” wymaga stanu dokładnie z D-1, a 7 i 30 dni liczą się też z niepełnego okna.
function computeEntries(history, dayKey) {
  const today = history.days[dayKey];
  if (!today) return [];

  const past = {
    daily: expByName(history.days[shiftDayKey(dayKey, -1)]),
    weekly: oldestExpByName(history, dayKey, 7),
    monthly: oldestExpByName(history, dayKey, 30),
  };

  return today.members.map((member) => {
    const key = String(member.name).toLowerCase();
    return {
      name: member.name,
      level: member.level,
      expDaily: gain(member.exp, past.daily.get(key)),
      expWeekly: gain(member.exp, past.weekly.get(key)),
      expMonthly: gain(member.exp, past.monthly.get(key)),
    };
  });
}

function latestDayKey(history) {
  const keys = Object.keys(history.days).sort();
  return keys.length ? keys[keys.length - 1] : null;
}

module.exports = { dateKey, loadHistory, saveSnapshot, computeEntries, latestDayKey };
