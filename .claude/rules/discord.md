---
paths:
  - "src/index.js"
  - "src/renderPng.js"
  - "src/table.css"
---

# Discord i render PNG

- Błąd w cronie lub komendzie nie może zatrzymać bota. Zaloguj go z kontekstem.
- Wczytanie `src/index.js` loguje bota, więc nie da się go testować. Nową logikę umieszczaj w osobnych modułach, a w `index.js` tylko ją podłączaj.
- Nie wypisuj tokena ani całego obiektu `config` do logów i na kanał.
- Daty i godziny formatuj w strefie `config.timezone`.
- Tabela ma być czytelna na telefonie. Kolumny dodawaj oszczędnie.
- Tekst z zewnątrz (nicki) przechodzi przez `escapeHtml`.
- Przeglądarkę zamykaj zawsze, także po błędzie. Serwer ma mało pamięci (`docs/deployment.md`).
