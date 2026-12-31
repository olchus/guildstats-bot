# Źródło danych

## Decyzja (2026-12-22)

Bot przechodzi na TibiaData API i całkowicie rezygnuje z GuildStats. Wygląd i kolumny tabeli dziennej i miesięcznej się nie zmieniają.

- Członkowie gildii i ich poziomy: `https://api.tibiadata.com/v4/guild/bambiki`.
- Exp: highscores z filtrem profesji, pobierane z `https://dev.tibiadata.com/v4/highscores/Bona/experience/<profesja>/<strona>`. Na publicznym `api.tibiadata.com` filtr profesji jest wyłączony (HTTP 400, „restriction mode” od 2024-07). Dostęp przez `dev.tibiadata.com` zaproponował autor TibiaData.
- Ranking podaje tylko bieżący exp. Przyrosty (wczoraj, 7 dni, 30 dni) bot liczy sam z codziennie zapisywanych stanów, a gdy historia danej osoby jest krótsza niż 7 lub 30 dni, liczy od jej najstarszego znanego stanu w tym oknie (GS-06).
- „Exp 30 days” i podsumowanie miesiąca to 30 dni kroczących, nie miesiąc kalendarzowy.
- Osoby z zerowym expem wczoraj są pomijane w obu tabelach. To celowe.

## TibiaData API

### `dev.tibiadata.com` (highscores z profesją)

Sprawdzone 2026-12-22:

- Profesje: `knights`, `paladins`, `sorcerers`, `druids`, `monks`. Każda ma 20 stron po 50 osób, czyli top 1000 świata.
- Limity: 1 zapytanie na sekundę i 400 na godzinę. Pozostałą pulę podają nagłówki odpowiedzi `x-ratelimit-remaining-second` i `x-ratelimit-remaining-hour`.
- Cache po stronie TibiaData: highscores 900 s (`Cache-Control: max-age=900`).
- Pełne pobranie wszystkich profesji to do 100 zapytań. Mniej, jeśli przerwiemy, gdy exp na stronie spadnie poniżej najsłabszego członka gildii w tej profesji.

Pokrycie gildii (2026-12-22): 22 z 32 członków jest w top 1000 swojej profesji. Pozostali mają poziom poniżej progu i dostaną „-”, tak jak wcześniej „Level is too low” w GuildStats.

| Profesja | Członkowie | W top 1000 | Poziom miejsca 1000 |
|---|---|---|---|
| knights | 11 | 8 | 392 |
| paladins | 10 | 6 | 358 |
| sorcerers | 4 | 4 | 227 |
| druids | 5 | 2 | 267 |
| monks | 2 | 2 | 52 |

### `api.tibiadata.com` (publiczne)

- `guild/bambiki`: 32 członków; pola `name`, `title`, `rank`, `vocation`, `level`, `joined`, `status`. Cache 120 s.
- `highscores/Bona/experience/all/<strona>`: działa, ale obejmuje tylko 10 z 32 członków. Nie używamy.
- `character/<nick>` nie podaje exp.

## GuildStats (porzucone)

Do 2026-12 bot czytał gotową tabelę „Time online” gildii z guildstats.eu: nick, poziom, exp wczoraj, 7 dni i 30 dni. Kod obsługiwał też wiersz Total, ale GuildStats go nie podawał.

Od 2026-12-20 nie działa: strona gildii nie zawiera tabeli (dociąga ją JavaScript), a endpoint `/include/guild/tab.php` odpowiada 403 (Cloudflare). To celowa blokada scraperów. Nie obchodzimy jej.

## Ustalenia (2026-12-23)

- Historia stanów: plik JSON na wolumenie Dockera, bez bazy danych (GS-03, GS-04).
- Pobieranie z TibiaData raz dziennie w cronie o 13:00, po server save. `!tabela` i `!tabela force` pokazują tabelę z zapisanych stanów. `force` pobiera dane tylko wtedy, gdy nie ma jeszcze dzisiejszego stanu (GS-03).
- Bez wiersza Total. Tabela z GuildStats go nie miała (zrzuty w `docs/reference/`), a tabela ma się nie zmienić.
