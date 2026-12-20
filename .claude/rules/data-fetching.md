---
paths:
  - "src/guildstats.js"
  - "src/config.js"
  - "docs/data-source.md"
---

# Pobieranie danych

- Stan i ograniczenia źródła opisuje `docs/data-source.md`. Nie obchodź blokad serwisu.
- Pobieranie trzymaj osobno od parsowania i logiki. Parsowanie, sortowanie i formatowanie to funkcje, które dostają dane jako argumenty.
- Każde zapytanie ma timeout, ograniczoną liczbę prób i błąd mówiący, co się nie udało (adres lub etykieta, kod HTTP).
- Zmiana układu strony ma dać czytelny błąd, a nie pustą lub błędną tabelę. Kolumny rozpoznawaj po nagłówkach, nie po pozycji.
- Brak danych (`null`) to co innego niż zero.
- Pobieraj tak rzadko, jak się da. Ręczne sprawdzenie na żywym serwisie to pojedyncze zapytanie.
