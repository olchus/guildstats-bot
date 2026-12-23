// GS-03: krótkie komunikaty o błędach na kanał (pełny błąd idzie do logu)
// i opcje wiadomości z wyłączonymi wzmiankami.

const WHAT_FAILED = {
  dailyCron: "Nie udało się wysłać dziennej tabeli",
  monthlyCron: "Nie udało się wysłać podsumowania miesiąca",
  command: "Nie udało się przygotować tabeli",
};

function reasonFor(message) {
  if (message.startsWith("[tibiadata]")) {
    if (/HTTP 429|limit/i.test(message)) return "wyczerpany limit zapytań TibiaData";
    const http = message.match(/HTTP (\d{3})/);
    if (http) return `brak danych z TibiaData (HTTP ${http[1]})`;
    return "brak danych z TibiaData";
  }
  if (message.startsWith("[history]")) return "błąd pliku historii";
  return "nieoczekiwany błąd";
}

function formatErrorNotice({ context, error, alertUserId }) {
  const message = String(error?.message ?? error ?? "");
  const mention = alertUserId ? `<@${alertUserId}> ` : "";
  const whatFailed = WHAT_FAILED[context] ?? WHAT_FAILED.command;
  return `${mention}${whatFailed}: ${reasonFor(message)}. Szczegóły w logu.`;
}

// Opcje do channel.send: żadnych wzmianek poza ewentualnym właścicielem.
function messageOptions({ content, files, alertUserId }) {
  return {
    content,
    ...(files ? { files } : {}),
    allowedMentions: { parse: [], users: alertUserId ? [String(alertUserId)] : [] },
  };
}

module.exports = { formatErrorNotice, messageOptions };
