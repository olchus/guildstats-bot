// GS-05: rozpoznawanie komend. Pobieranie danych z kanału (force, !monthly) tylko dla
// właściciela (ALERT_USER_ID). Bez właściciela w konfiguracji – dla wszystkich.

function resolveCommand({ content, authorId, ownerId }) {
  const text = String(content ?? "").trim().toLowerCase();
  const canFetch = !ownerId || String(authorId) === String(ownerId);

  if (text.startsWith("!tabela")) {
    const force = text.includes("force") && canFetch;
    return force
      ? { trigger: "tabelaForce", notice: "Pobieram \u015bwie\u017ce dane..." }
      : { trigger: "tabela", notice: "Pobieram dane..." };
  }

  if (text.startsWith("!monthly")) {
    return { trigger: canFetch ? "monthly" : "monthlyCached", notice: "Pobieram miesi\u0119czne dane..." };
  }

  return null;
}

module.exports = { resolveCommand };
