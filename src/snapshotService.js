const { dateKey, loadHistory, saveSnapshot, latestDayKey } = require("./history");

// GS-03: kiedy pobierać stan z TibiaData, a kiedy użyć zapisanej historii.
// always – pobierz zawsze, ifMissing – tylko gdy nie ma dzisiejszego stanu, never – nigdy.
const TRIGGERS = {
  dailyCron: { policy: "always", command: false },
  monthlyCron: { policy: "ifMissing", command: false },
  tabela: { policy: "never", command: true },
  tabelaForce: { policy: "ifMissing", command: true },
  monthly: { policy: "ifMissing", command: true },
  monthlyCached: { policy: "never", command: true }, // !monthly od kogoś innego niż właściciel (GS-05)
};

// Po nieudanym pobraniu komendy czekają tyle, zanim spróbują znowu. Cron nie czeka.
const COMMAND_COOLDOWN_MS = 15 * 60 * 1000;

class CooldownError extends Error {
  constructor(minutesLeft) {
    super(`Pobieranie danych z TibiaData nie udało się. Spróbuj ponownie za ${minutesLeft} min.`);
    this.name = "CooldownError";
  }
}

const state = {
  inFlight: null, // trwające pobranie: Promise<{ history, dayKey }>
  lastFailureAt: null, // ms
};

function resetState() {
  state.inFlight = null;
  state.lastFailureAt = null;
}

// Jedno pobranie naraz: kolejni chętni dostają wynik trwającego pobrania.
// Przerwa dla komend liczy się od chwili błędu pobrania (Date.now), nie od jego startu.
// Błąd zapisu historii nie jest błędem TibiaData, więc przerwy nie włącza.
function fetchAndSave({ historyPath, fetchSnapshot, timeZone }) {
  if (!state.inFlight) {
    state.inFlight = (async () => {
      let snapshot;
      try {
        snapshot = await fetchSnapshot();
      } catch (error) {
        state.lastFailureAt = Date.now();
        throw error;
      }
      state.lastFailureAt = null;
      return saveSnapshot(historyPath, snapshot, { timeZone });
    })().finally(() => {
      state.inFlight = null;
    });
  }
  return state.inFlight;
}

function checkCooldown() {
  if (state.lastFailureAt === null) return;
  const leftMs = state.lastFailureAt + COMMAND_COOLDOWN_MS - Date.now();
  if (leftMs > 0) throw new CooldownError(Math.ceil(leftMs / 60000));
}

// Zwraca { history, dayKey }: dzień, z którego budujemy tabelę, albo null przy pustej historii.
async function ensureSnapshot({ trigger, historyPath, fetchSnapshot, now = new Date(), timeZone }) {
  const rule = TRIGGERS[trigger];
  if (!rule) throw new Error(`Unknown snapshot trigger: ${trigger}`);

  if (rule.policy === "never") {
    const history = loadHistory(historyPath);
    return { history, dayKey: latestDayKey(history) };
  }

  if (rule.policy === "ifMissing") {
    const history = loadHistory(historyPath);
    const today = dateKey(now, timeZone);
    if (history.days[today]) return { history, dayKey: today };
  }

  if (rule.command) checkCooldown();
  return fetchAndSave({ historyPath, fetchSnapshot, timeZone });
}

module.exports = {
  TRIGGERS,
  CooldownError,
  ensureSnapshot,
  __testing: { resetState },
};
