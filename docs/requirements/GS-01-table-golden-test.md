# GS-01: Test wzorcowy wyglądu tabeli

**Status:** Potwierdzone na Discordzie (2026-12-23)

## Po co

Przejście na TibiaData (GS-02, GS-03) nie może zmienić wyglądu tabeli. Dziś testy renderu sprawdzają głównie `toBeDefined()`, więc zmiany wyglądu nikt by nie zauważył. Ten test zapisuje obecną postać tabeli jako wzorzec, zanim ruszymy źródło danych.

## Stan obecny

- Wygląd w działaniu: zrzuty `docs/reference/daily-table-2026-12-16.png` i `docs/reference/monthly-table-2026-11-01.png` z opisem w `docs/reference/README.md`. Wiersza Total nie było.
- `buildRows` w `src/guildstats.js:270-294` zamienia wpisy `{name, level, expDaily, expWeekly, expMonthly, isTotal}` na wiersze tabeli: filtr, sortowanie, medale, ☠️, formatowanie liczb.
- `buildHtml` w `src/renderPng.js:16-87` buduje HTML: kolorowanie `+`/`-` od trzeciej kolumny, klasa `total`, `escapeHtml`.
- Obie funkcje są splecione z pobieraniem (`buildRows` sam woła `fetchGuildStatsData`), a `buildHtml` nie jest eksportowany.

## Zachowanie

Bez zmian w działaniu bota. Kod dostaje tylko wydzielenie, które pozwala testować wygląd bez sieci:

- Funkcja budująca wiersze z gotowych wpisów, np. `buildRowsFromEntries(entries, mode)`, z dokładnie tą logiką, co dziś w `buildRows`. `buildRows` ją woła.
- `buildHtml` eksportowany do testów (np. przez `__testing`).

## Dane wzorca

Dziewięć wierszy ze zrzutu z 2026-12-16 (nick, lvl, wczoraj, 7 dni, 30 dni), podanych w innej kolejności niż na zrzucie, plus dwa wiersze, które filtr ma usunąć:

| Nick | Lvl | Wczoraj | 7 dni | 30 dni |
|---|---|---|---|---|
| Vastik | 700 | 504000 | 6690561 | 92798418 |
| Cher Panda | 1428 | 97517901 | -34756262 | 338630615 |
| Delix Cane | 511 | 199952 | 20318397 | 65049225 |
| Graudenz | 751 | 7514036 | 36448348 | 204166582 |
| Maryla Manson | 782 | 4220231 | 51195704 | 121164276 |
| Jestem Ryba Lesna | 775 | 7838309 | 65313406 | 281458979 |
| Ancia Meria | 722 | 5911596 | 33797266 | 114162216 |
| Joldrikya Zarobas | 509 | 5029747 | 31705985 | 104091500 |
| Deader Angel | 578 | 5037048 | 22676435 | 90734881 |
| Zero Wczoraj | 400 | 0 | 1000 | 50000 |
| Bez Danych | 150 | `null` | `null` | `null` |

## Kryteria akceptacji

1. `[unit]` Z danych wzorca tabela dzienna to dokładnie nagłówek `["Nick", "Lvl", "Exp yesterday", "Exp 7 days", "Exp 30 days"]` i 9 wierszy w kolejności i formacie ze zrzutu z 2026-12-16, od `["🥇 Cher Panda", "1,428", "+97,517,901", "-34,756,262", "+338,630,615"]` do `["Delix Cane", "511", "+199,952", "+20,318,397", "+65,049,225"]`. Bez wiersza Total, bez „Zero Wczoraj” i „Bez Danych”.
2. `[unit]` Z tych samych danych tabela miesięczna to nagłówek `["Nick", "Lvl", "Exp 30 days"]` i 9 wierszy malejąco po 30 dniach: `["🥇 Cher Panda", "1,428", "+338,630,615"]`, `["🥈 Jestem Ryba Lesna", "775", "+281,458,979"]`, `["🥉 Graudenz", "751", "+204,166,582"]`, dalej Maryla Manson, Ancia Meria, Joldrikya Zarobas, Vastik, Deader Angel, Delix Cane.
3. `[unit]` HTML z `buildHtml` dla tabeli z kryterium 1 i tytułu „GuildStats - Bambiki” jest równy zapisanemu wzorcowi (plik w `__tests__/fixtures/`). Wzorzec powstaje z obecnego kodu, przed jakąkolwiek zmianą źródła danych.
4. `[unit]` W HTML `+97,517,901` jest w `<span class="pos">`, `-34,756,262` w `<span class="neg">`, żaden wiersz nie ma `class="total"`, a nick `<b>X</b>` jest zapisany jako `&lt;b&gt;X&lt;/b&gt;`.
5. `[unit]` Ujemny exp wczoraj (np. -50) daje `☠️` przed medalem lub nickiem w tabeli dziennej, a w miesięcznej nie.
6. `[unit]` Wszystkie dotychczasowe testy przechodzą bez zmian w oczekiwanych wartościach.

## Przypadki brzegowe

- Brak danych (`null`) daje „-”, a nie „0”.
- Remis po wybranej metryce rozstrzyga exp 30 dni, a potem nick alfabetycznie.

## Poza zakresem

- Porównywanie obrazków PNG piksel po pikselu. Render zależy od przeglądarki i fontów, więc wzorcem jest HTML.
- Usuwanie obsługi wiersza Total z kodu. Nowe źródło nigdy nie zwróci `isTotal`, więc to martwy kod do sprzątnięcia w GS-03.
- Znane drobiazgi renderu (np. „-” oznaczające brak danych jest kolorowane jak strata). Tabela ma się nie zmienić, więc ich nie poprawiamy.

## Założenia i otwarte pytania

- Wzorzec HTML zawiera CSS z `src/table.css`. Każda celowa zmiana stylu wymaga świadomej aktualizacji wzorca.
