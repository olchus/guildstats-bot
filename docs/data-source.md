# Źródło danych

## GuildStats

Bot czyta tabelę „Time online” gildii: nick, poziom, exp wczoraj, 7 dni i 30 dni.

1. Pobiera stronę gildii z `SOURCE_URL` i szuka w niej tabeli.
2. Jeśli jej nie ma, pobiera `/include/guild/tab.php?guild=<gildia>&tab=timeonline`.

### Stan na 2026-12-20: nie działa

- Strona gildii odpowiada 200, ale nie zawiera tabeli. Zakładkę dociąga JavaScript.
- Endpoint `/include/guild/tab.php` odpowiada 403 (Cloudflare).
- To celowa blokada. Komentarz w kodzie strony mówi, że endpointy `/include/` są dostępne tylko dla przeglądarek, które uruchomiły JavaScript strony, oraz dla zweryfikowanych botów, a scraper ma dostać 403.

Nie obchodzimy tej blokady, np. przez podrobienie ciasteczka lub udawanie przeglądarki.

## TibiaData API

Publiczne API: `https://api.tibiadata.com/v4/`. Sprawdzone 2026-12-20:

- `guild/bambiki`: lista 32 członków.
- `highscores/Bona/experience/all/<strona>`: 20 stron, top 1000 świata z wartością exp. Jest tam 10 z 32 członków gildii.

Ranking podaje bieżący exp, więc przyrosty trzeba by liczyć z własnych, codziennie zapisywanych danych. Rankingi per profesja mogą objąć więcej osób `[niezweryfikowane]`.

## Do rozstrzygnięcia

- Skąd brać dane: zgoda GuildStats na dostęp dla bota (kontakt: https://guildstats.eu/contact) czy przejście na TibiaData.
