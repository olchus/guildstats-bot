// GS-05: rozpoznawanie komend i pobieranie z kanału tylko dla właściciela.
const { resolveCommand } = require("../src/commands");

const OWNER = "111";
const OTHER = "222";

describe("GS-05 komendy", () => {
  test.each([
    ["!tabela force", OWNER, { trigger: "tabelaForce", notice: "Pobieram świeże dane..." }],
    ["!tabela force", OTHER, { trigger: "tabela", notice: "Pobieram dane..." }],
  ])("GS-05 K1: %s od %s", (content, authorId, expected) => {
    expect(resolveCommand({ content, authorId, ownerId: OWNER })).toEqual(expected);
  });

  test.each([
    [OWNER, "monthly"],
    [OTHER, "monthlyCached"],
  ])("GS-05 K2: !monthly od %s", (authorId, trigger) => {
    expect(resolveCommand({ content: "!monthly", authorId, ownerId: OWNER })).toEqual({
      trigger,
      notice: "Pobieram miesięczne dane...",
    });
  });

  test.each([
    ["!tabela force", "tabelaForce"],
    ["!monthly", "monthly"],
  ])("GS-05 K3: bez właściciela %s pobiera dla każdego", (content, trigger) => {
    expect(resolveCommand({ content, authorId: OTHER, ownerId: "" }).trigger).toBe(trigger);
  });

  test.each([
    ["!tabela", OTHER, "tabela"],
    ["!tabela", OWNER, "tabela"],
    ["  !TABELA FORCE  ", OWNER, "tabelaForce"],
    ["!TABELA FORCE", OTHER, "tabela"],
  ])("GS-05 K4: %s od %s", (content, authorId, trigger) => {
    expect(resolveCommand({ content, authorId, ownerId: OWNER }).trigger).toBe(trigger);
  });

  test.each(["", "cześć", "tabela", "!help", null])("GS-05 K4: %p to brak komendy", (content) => {
    expect(resolveCommand({ content, authorId: OWNER, ownerId: OWNER })).toBeNull();
  });
});
