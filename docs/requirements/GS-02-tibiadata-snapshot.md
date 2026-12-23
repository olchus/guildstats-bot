# GS-02: Pobranie stanu exp gildii z TibiaData

**Status:** Potwierdzone na Discordzie (2026-12-23)

## Po co

GuildStats blokuje boty (403, Cloudflare), więc bot nie ma danych. TibiaData udostępnia listę gildii i highscores z filtrem profesji, które obejmują 22 z 32 członków.

## Stan obecny

- `fetchGuildStatsData` w `src/guildstats.js:200-224` pobiera tabelę z GuildStats. Od 2026-12-20 nie działa.
- `fetchHtmlWithRetry` (`src/guildstats.js:76-110`): timeout 25 s, 3 próby, błąd z etykietą i kodem HTTP. Ten wzorzec zostaje.
- Źródło i limity opisuje `docs/data-source.md`.

## Zachowanie

Nowy moduł (np. `src/tibiadata.js`) zwraca stan gildii w jednej chwili, tzw. snapshot:

```
{ fetchedAt: Date, members: [{ name, level, vocation, exp }] }
```

1. Pobiera `https://api.tibiadata.com/v4/guild/bambiki`. Każdy członek daje `name`, `level`, `vocation`.
2. Przypisuje profesję do kategorii highscores po słowie w nazwie: Knight → `knights`, Paladin → `paladins`, Sorcerer → `sorcerers`, Druid → `druids`, Monk → `monks`. Np. „Elite Knight” i „Knight” to `knights`. Członek bez profesji (np. „None”) dostaje `exp: null`, bez zapytań.
3. Dla każdej kategorii, w której są członkowie gildii, pobiera kolejne strony `https://dev.tibiadata.com/v4/highscores/Bona/experience/<kategoria>/<strona>`, zaczynając od 1.
4. Kończy pobieranie kategorii, gdy znajdzie wszystkich jej członków, gdy najniższy poziom na stronie jest niższy o więcej niż 1 od najniższego poziomu jeszcze nieznalezionego członka tej kategorii (margines na różny cache listy gildii i rankingu, decyzja właściciela 2026-12-23) albo po ostatniej stronie (`total_pages`, dziś 20).
5. `exp` członka to `value` z wiersza highscores o tym samym nicku. Porównanie nicków bez rozróżniania wielkości liter. Brak w rankingu daje `exp: null`, a nie 0.
6. Odstęp między zapytaniami do `dev.tibiadata.com` wynosi co najmniej 1100 ms. Jeśli nagłówek `x-ratelimit-remaining-hour` spadnie do 0, moduł przerywa z błędem zamiast czekać.
7. Każde zapytanie: timeout 25 s, najwyżej 3 próby. Błąd ma etykietę i adres, np. `[tibiadata] highscores knights page 3 failed with HTTP 429`.
8. Odpowiedź bez oczekiwanych pól (`guild.members`, `highscores.highscore_list`) daje czytelny błąd, a nie pusty snapshot.

Dopisane po recenzji kodu i audycie bezpieczeństwa (2026-12-23):

9. Najwyżej 20 stron na kategorię, niezależnie od `total_pages` z odpowiedzi.
10. HTTP 429 nie jest ponawiane: pobieranie kończy się od razu błędem o limicie.
11. Czytelny błąd zamiast cichej, błędnej tabeli, gdy: gildia nie ma członków, członek nie ma nicku albo liczbowego poziomu, w rankingu brakuje `total_pages`, wiersz rankingu nie ma liczbowego `level`, a szukany członek nie ma liczbowego `value`.
12. Ewentualny klucz do API idzie w nagłówku, nigdy w adresie, bo adres trafia do komunikatów błędów.

Zapytania wysyłają nagłówek `User-Agent` identyfikujący bota (np. `guildstats-bot (+https://github.com/olchus/guildstats-bot)`), a nie udający przeglądarkę.

## Kryteria akceptacji

1. `[unit]` Mając gildię z członkami „A” (Elite Knight, lvl 800), „B” (Knight, lvl 400), „C” (Master Sorcerer, lvl 500), „D” (None, lvl 8), gdy ranking knights ma A na stronie 1 i B na stronie 2, a sorcerers ma C na stronie 1, wtedy snapshot to: A z exp ze strony 1, B ze strony 2, C ze strony 1, D z `exp: null`. Nie ma zapytań o paladins, druids ani monks.
2. `[unit]` Gdy wszyscy członkowie kategorii są na stronie 1, moduł nie pobiera strony 2.
3. `[unit]` Gdy członek knights ma lvl 300, a najniższy poziom na stronie 3 to 290 i go tam nie ma, wtedy moduł nie pobiera strony 4, a członek dostaje `exp: null`.
4. `[unit]` Nick „cher panda” w highscores pasuje do „Cher Panda” w gildii.
5. `[unit]` Kolejne zapytania do `dev.tibiadata.com` dzieli co najmniej 1100 ms (sprawdzane na fałszywych timerach).
6. `[unit]` Gdy odpowiedź ma `x-ratelimit-remaining-hour: 0`, moduł rzuca błąd zawierający `limit` i nie wysyła kolejnych zapytań.
7. `[unit]` Gdy highscores odpowiadają HTTP 500 trzy razy, błąd zawiera `[tibiadata]`, nazwę kategorii, numer strony i `HTTP 500`.
8. `[unit]` Gdy `guild/bambiki` zwraca JSON bez `guild.members`, błąd mówi, czego brakuje.
9. `[e2e]` Lokalny serwer HTTP podaje odpowiedzi w formacie TibiaData. Moduł z adresami wskazującymi na ten serwer zwraca oczekiwany snapshot.
10. `[ręcznie]` Jedno uruchomienie na żywym API (skrypt albo `!tabela force` po GS-03) kończy się w ciągu 3 minut i daje exp dla około 22 członków.

### Do sprawdzenia ręcznie

- [ ] Po wdrożeniu GS-03 wpisz `!tabela force` na kanale. Bot w ciągu 3 minut wysyła tabelę, a w logu kontenera nie ma błędów `[tibiadata]`. W `history.json` około 22 z 32 członków ma `exp` różny od `null`.

## Przypadki brzegowe

- Członek zmienił nick lub odszedł z gildii między zapytaniami: liczy się lista z `guild/bambiki`.
- Remis poziomów na granicy strony: członek z lvl 300 jest szukany dalej, dopóki na stronie są osoby z lvl 299 lub wyższym.
- TibiaData nie działa: błąd trafia do logu crona albo na kanał przy komendzie (jak dziś).

## Poza zakresem

- Zapis stanu i liczenie przyrostów (GS-03).
- Inne światy i gildie niż Bambiki/Bona. Nazwy idą do konfiguracji, ale nie testujemy innych.

## Założenia i otwarte pytania

- Adresy bazowe obu API i nazwa gildii trafiają do konfiguracji ze zmiennych `TIBIADATA_API_URL`, `TIBIADATA_DEV_URL`, `GUILD_NAME`, `WORLD_NAME`, z wartościami domyślnymi jak wyżej. `SOURCE_URL` znika (GS-03).
