# GS-03: Historia dziennych stanów i liczenie przyrostów

**Status:** Zaakceptowane

## Po co

TibiaData podaje tylko bieżący exp. Kolumny „Exp yesterday”, „Exp 7 days” i „Exp 30 days” bot musi policzyć sam z zapisanych codziennych stanów. Wygląd tabeli zostaje bez zmian (GS-01).

## Stan obecny

- `buildRows` (`src/guildstats.js:270-294`) pobiera gotowe przyrosty z GuildStats.
- `src/index.js`: cron dzienny i `!tabela force` zawsze pobierają świeże dane, `!tabela` używa PNG z cache (15 min), `!monthly` i cron miesięczny zawsze pobierają.
- Kontener nie ma trwałego miejsca na dane (GS-04).

## Zachowanie

### Zapis

- Snapshot z GS-02 zapisuje się do pliku `<DATA_DIR>/history.json` pod datą dnia w strefie `config.timezone` (RRRR-MM-DD). Kolejny snapshot z tego samego dnia nadpisuje poprzedni.
- Plik trzyma 35 ostatnich dni. Starsze wpisy są usuwane przy zapisie.
- Zapis jest atomowy: najpierw plik tymczasowy, potem zmiana nazwy. Przerwany zapis nie psuje historii.
- Brak pliku to pusta historia. Uszkodzony plik daje czytelny błąd, a nie cichy start od zera.

### Przyrosty

Dla członka z dzisiejszego snapshotu (dzień D):

- `expDaily` = exp(D) − exp(D−1)
- `expWeekly` = exp(D) − exp(D−7)
- `expMonthly` = exp(D) − exp(D−30)

Jeśli brakuje snapshotu z danego dnia, członka w nim albo któregoś exp (`null`), przyrost to `null` i tabela pokazuje „-”. Członka szukamy po nicku bez rozróżniania wielkości liter. `level` pochodzi z dzisiejszego snapshotu.

### Bez wiersza Total

Tabela nie ma wiersza Total, tak jak tabela z GuildStats (zrzuty w `docs/reference/`). Obsługa `isTotal` w `buildRows`, sortowaniu i dekoracjach znika jako martwy kod. Klasa `total` w `src/renderPng.js` i `src/table.css` zostaje, bo nie zmienia wyglądu i chroni wzorzec HTML z GS-01.

### Wyzwalacze

| Wyzwalacz | Pobranie z TibiaData | Tabela |
|---|---|---|
| cron dzienny (13:00) | zawsze, nadpisuje dzisiejszy snapshot | dzienna z dzisiejszego snapshotu |
| `!tabela` | nigdy | PNG z cache albo dzienna z najnowszego zapisanego snapshotu |
| `!tabela force` | tylko gdy nie ma jeszcze dzisiejszego snapshotu | dzienna z dzisiejszego snapshotu, bez cache PNG |
| cron miesięczny, `!monthly` | tylko gdy nie ma jeszcze dzisiejszego snapshotu | miesięczna z dzisiejszego snapshotu |

- „Dane z:” w obrazku i w wiadomości to `fetchedAt` użytego snapshotu, a nie chwila renderu.
- Filtr, sortowanie, medale, kolumny, tytuły i treści wiadomości bez zmian.
- `!tabela` przy pustej historii odpowiada: `Brak zapisanych danych. Użyj !tabela force.`
- Błąd pobierania przy komendzie trafia na kanał (jak dziś), a przy cronie do logu.

### Sprzątanie

- Kod GuildStats (`fetchGuildStatsData`, parser HTML, `buildGuildTabUrl`) i `SOURCE_URL` znikają z `src/`, `.env.example` i testów. Zależność `cheerio` znika, jeśli nic jej nie używa.
- `.env.example` dostaje `DATA_DIR` i zmienne z GS-02.

## Kryteria akceptacji

1. `[unit]` Mając snapshoty z 2026-12-23 (A: 1 000 000), 2026-12-22 (A: 990 000), 2026-12-16 (A: 900 000), 2026-11-23 (A: 500 000), wtedy A ma `expDaily` 10 000, `expWeekly` 100 000, `expMonthly` 500 000.
2. `[unit]` Gdy brakuje snapshotu z 2026-12-16, A ma `expWeekly` `null`, a pozostałe przyrosty bez zmian.
3. `[unit]` Członek z `exp: null` dziś albo w dniu porównania ma w tej kolumnie `null`.
4. `[unit]` Członkowie A (wczoraj +100, 30 dni +1 000), B (wczoraj 0, 30 dni +500), C (wszystko `null`): w tabeli dziennej i miesięcznej jest tylko A. Żaden wiersz nie nazywa się „Total”.
5. `[unit]` Zapis 36. dnia usuwa najstarszy wpis. Plik ma 35 dat.
6. `[unit]` Drugi zapis z tego samego dnia nadpisuje pierwszy. Data liczona w `Europe/Warsaw`: snapshot z 2026-12-23 23:30 UTC trafia pod 2026-12-24.
7. `[unit]` Uszkodzony `history.json` daje błąd zawierający ścieżkę pliku.
8. `[unit]` Logika wyzwalaczy (osobny moduł, bez Discorda): `!tabela force`, gdy jest dzisiejszy snapshot, nie woła pobierania. Cron dzienny woła je zawsze.
9. `[e2e]` Lokalny serwer TibiaData plus historia z 31 dni w katalogu tymczasowym, ułożona tak, że przyrosty dają dane wzorca z GS-01: cała ścieżka daje PNG, a wiersze tabeli są równe oczekiwanym w GS-01, kryterium 1.
10. `[ręcznie]` Po wdrożeniu `!tabela force` wysyła tabelę z „-” w kolumnach 7 i 30 dni (brak historii), a kolejnego dnia o 13:00 cron wysyła tabelę z wypełnionym „Exp yesterday”.

## Przypadki brzegowe

- Pierwszy dzień po wdrożeniu: „Exp yesterday” jest „-” u wszystkich, więc filtr ukrywa wszystkich członków i tabela ma sam nagłówek. Kolejnego dnia tabela się wypełnia.
- Bot nie działał jednego dnia: przyrost dzienny z tego dnia jest „-”. Nie liczymy go z dwóch dni.
- Zmiana czasu (CET/CEST): data snapshotu wg `config.timezone`, więc cron o 13:00 zawsze trafia w ten sam dzień.

## Poza zakresem

- Uzupełnianie historii wstecz.
- Baza danych.

## Założenia i otwarte pytania

- Pierwszy dzień z pustą tabelą (sam nagłówek) jest akceptowalny `[do potwierdzenia]`.
