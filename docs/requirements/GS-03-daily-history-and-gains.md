# GS-03: Historia dziennych stanów i liczenie przyrostów

**Status:** Potwierdzone na Discordzie (2026-12-23)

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
- `expWeekly` = exp(D) − exp(D−7), a bez tego stanu od najstarszego znanego w oknie (GS-06)
- `expMonthly` = exp(D) − exp(D−30), a bez tego stanu od najstarszego znanego w oknie (GS-06)

Jeśli brakuje dzisiejszego exp albo stanu do porównania (dla `expDaily` dokładnie z D−1), przyrost to `null` i tabela pokazuje „-”. Członka szukamy po nicku bez rozróżniania wielkości liter. `level` pochodzi z dzisiejszego snapshotu.

### Bez wiersza Total

Tabela nie ma wiersza Total, tak jak tabela z GuildStats (zrzuty w `docs/reference/`). Obsługa `isTotal` w `buildRows`, sortowaniu i dekoracjach znika jako martwy kod. Klasa `total` w `src/renderPng.js` i `src/table.css` zostaje, bo nie zmienia wyglądu i chroni wzorzec HTML z GS-01.

### Wyzwalacze

| Wyzwalacz | Pobranie z TibiaData | Tabela |
|---|---|---|
| cron dzienny (13:00) | zawsze, nadpisuje dzisiejszy snapshot | dzienna z dzisiejszego snapshotu |
| `!tabela` | nigdy | PNG z cache albo dzienna z najnowszego zapisanego snapshotu |
| `!tabela force` | tylko gdy nie ma jeszcze dzisiejszego snapshotu | dzienna z dzisiejszego snapshotu, z cache PNG, jeśli powstał z tego snapshotu |
| cron miesięczny, `!monthly` | tylko gdy nie ma jeszcze dzisiejszego snapshotu | miesięczna z dzisiejszego snapshotu |

- „Dane z:” w obrazku i w wiadomości to `fetchedAt` użytego snapshotu, a nie chwila renderu.
- Filtr, sortowanie, medale, kolumny, tytuły i treści wiadomości bez zmian.
- `!tabela` przy pustej historii odpowiada: `Brak zapisanych danych. Użyj !tabela force.`
- Błąd pobierania przy komendzie trafia na kanał (jak dziś), a przy cronie do logu.

### Ochrona limitu TibiaData (decyzja właściciela 2026-12-23, po audycie)

- **Jedno pobranie naraz:** gdy pobieranie trwa, kolejne wyzwalacze (komendy i cron) czekają na jego wynik zamiast zaczynać własne.
- **Wspólny ogranicznik:** odstęp 1100 ms między zapytaniami do `dev.tibiadata.com` obowiązuje także między kolejnymi pobraniami. Po wyczerpaniu limitu godzinowego (nagłówek = 0 albo HTTP 429) przez 60 min żadne pobranie nie wysyła zapytań do `dev.tibiadata.com` i od razu kończy się błędem o limicie.
- **Przerwa po błędzie dla komend:** po nieudanym pobraniu przez 15 min komendy (`!tabela force`, `!monthly`) nie pobierają ponownie i odpowiadają: `Pobieranie danych z TibiaData nie udało się. Spróbuj ponownie za <N> min.` Cron tej przerwy nie przestrzega.
- **Cache PNG:** obrazek z cache jest użyty, gdy powstał z tego samego snapshotu (to samo `fetchedAt`) i w tym samym trybie. Dotyczy `!tabela` i `!tabela force`. Zastępuje to cache czasowy, więc `CACHE_TTL_MIN` znika. Wiadomość z cache ma jak dziś dopisek `(cache <wiek>)`.

Doprecyzowane po recenzji kodu i audycie (2026-12-23):

- Cache PNG ma osobne miejsce dla tabeli dziennej i miesięcznej. Crony z niego nie korzystają, więc post z crona nigdy nie ma dopisku `(cache …)`.
- Naraz działa najwyżej jeden render Chromium, a ten sam obrazek renderuje się raz, nawet przy kilku równoczesnych komendach (limit pamięci kontenera).
- Przerwa 15 min liczy się od chwili błędu pobrania. Błąd zapisu `history.json` jej nie włącza.
- W czasie 60-minutowej blokady bot nie pyta też o listę gildii.
- `ALERT_USER_ID` musi mieć 17–20 cyfr. Inna wartość daje ostrzeżenie w logu przy starcie i brak wzmianki.
- Zapis `history.json` robi `fsync` przed zmianą nazwy pliku.

### Komunikaty o błędach (decyzja właściciela 2026-12-23)

- Na kanał trafia krótki komunikat po polsku bez adresów URL. Pełny błąd z adresem idzie tylko do logu.
- Błąd crona dziennego i miesięcznego też trafia na kanał (dziś tylko do logu).
- Komunikat zaczyna się od wzmianki właściciela (`<@ALERT_USER_ID>`), jeśli zmienna `ALERT_USER_ID` (liczbowe ID użytkownika Discorda) jest ustawiona. Bez niej komunikat jest bez wzmianki.
- Treść: `<wzmianka> <co się nie udało>: <powód>. Szczegóły w logu.`
  - Co się nie udało: cron dzienny „Nie udało się wysłać dziennej tabeli”, cron miesięczny „Nie udało się wysłać podsumowania miesiąca”, komenda „Nie udało się przygotować tabeli”.
  - Powód: błąd TibiaData z kodem HTTP „brak danych z TibiaData (HTTP `kod`)”, błąd o wyczerpanym limicie „wyczerpany limit zapytań TibiaData”, inny błąd TibiaData „brak danych z TibiaData”, błąd pliku historii „błąd pliku historii”, każdy inny „nieoczekiwany błąd”.
- Wszystkie wiadomości bota mają wyłączone wzmianki (`allowedMentions`) poza ewentualną wzmianką właściciela. Tekst z zewnątrz nie wywoła `@everyone`.

### Sprzątanie

- Kod GuildStats (`fetchGuildStatsData`, parser HTML, `buildGuildTabUrl`) i `SOURCE_URL` znikają z `src/`, `.env.example` i testów. Zależność `cheerio` znika, jeśli nic jej nie używa.
- `.env.example` dostaje `DATA_DIR`, `ALERT_USER_ID` i zmienne z GS-02. `CACHE_TTL_MIN` znika.

## Kryteria akceptacji

1. `[unit]` Mając snapshoty z 2026-12-23 (A: 1 000 000), 2026-12-22 (A: 990 000), 2026-12-16 (A: 900 000), 2026-11-23 (A: 500 000), wtedy A ma `expDaily` 10 000, `expWeekly` 100 000, `expMonthly` 500 000.
2. `[unit]` Gdy brakuje snapshotu z 2026-12-16, A ma `expWeekly` 10 000 (od 2026-12-22, zmiana GS-06), a pozostałe przyrosty bez zmian.
3. `[unit]` Członek z `exp: null` dziś ma same `null`, a z `exp: null` wczoraj `expDaily` `null` (7 i 30 dni: GS-06).
4. `[unit]` Członkowie A (wczoraj +100, 30 dni +1 000), B (wczoraj 0, 30 dni +500), C (wszystko `null`): w tabeli dziennej i miesięcznej jest tylko A. Żaden wiersz nie nazywa się „Total”.
5. `[unit]` Zapis 36. dnia usuwa najstarszy wpis. Plik ma 35 dat.
6. `[unit]` Drugi zapis z tego samego dnia nadpisuje pierwszy. Data liczona w `Europe/Warsaw`: snapshot z 2026-12-23 23:30 UTC trafia pod 2026-12-24.
7. `[unit]` Uszkodzony `history.json` daje błąd zawierający ścieżkę pliku.
8. `[unit]` Logika wyzwalaczy (osobny moduł, bez Discorda): `!tabela force`, gdy jest dzisiejszy snapshot, nie woła pobierania. Cron dzienny woła je zawsze.
9. `[e2e]` Lokalny serwer TibiaData plus historia z 31 dni w katalogu tymczasowym, ułożona tak, że przyrosty dają dane wzorca z GS-01: cała ścieżka daje PNG, a wiersze tabeli są równe oczekiwanym w GS-01, kryterium 1.
10. `[ręcznie]` Pierwszego dnia po wdrożeniu `!tabela force` wysyła tabelę z samym nagłówkiem, bo nikt nie ma jeszcze „Exp yesterday”. Kolejnego dnia o 13:00 cron wysyła tabelę z wypełnionym „Exp yesterday” i tą samą wartością w kolumnach 7 i 30 dni (zmiana GS-06, wcześniej „-”).
11. `[unit]` Dwa równoczesne wyzwalacze `ifMissing` bez dzisiejszego snapshotu wywołują pobieranie raz i oba dostają ten sam dzień.
12. `[unit]` Po pobraniu zakończonym wyczerpaniem limitu kolejne pobranie w ciągu 60 min kończy się błędem o limicie bez zapytania do `dev.tibiadata.com`. Po 60 min zapytania znów idą. Odstęp 1100 ms obowiązuje także między dwoma pobraniami.
13. `[unit]` Po nieudanym pobraniu komenda w ciągu 15 min nie woła pobierania i dostaje komunikat z liczbą minut do końca przerwy. Cron w tym czasie woła pobieranie.
14. `[unit]` Cache PNG: obrazek z tego samego `fetchedAt` i trybu jest użyty ponownie, a z innego `fetchedAt` nie.
15. `[unit]` Komunikat o błędzie: dla błędu `[tibiadata] highscores knights page 1 failed with HTTP 429: request limit exceeded (https://dev.tibiadata.com/...)` z crona dziennego i `ALERT_USER_ID=123` treść to dokładnie `<@123> Nie udało się wysłać dziennej tabeli: wyczerpany limit zapytań TibiaData. Szczegóły w logu.` i nie zawiera `http`. Bez `ALERT_USER_ID` nie ma wzmianki. Pozostałe powody i konteksty przez `test.each`.
16. `[unit]` Opcje wiadomości mają `allowedMentions` z pustym `parse` i listą `users` zawierającą tylko `ALERT_USER_ID` (albo pustą).

## Przypadki brzegowe

- Pierwszy dzień po wdrożeniu: „Exp yesterday” jest „-” u wszystkich, więc filtr ukrywa wszystkich członków i tabela ma sam nagłówek. Kolejnego dnia tabela się wypełnia.
- Bot nie działał jednego dnia: przyrost dzienny z tego dnia jest „-”. Nie liczymy go z dwóch dni.
- Zmiana czasu (CET/CEST): data snapshotu wg `config.timezone`, więc cron o 13:00 zawsze trafia w ten sam dzień.

## Poza zakresem

- Uzupełnianie historii wstecz.
- Baza danych.

## Założenia i otwarte pytania

- Pierwszy dzień z pustą tabelą (sam nagłówek) jest akceptowalny (potwierdził właściciel 2026-12-23).
