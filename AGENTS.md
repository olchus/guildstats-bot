# GuildStats Bot

## Kontekst projektu

Bot na Discorda dla gildii Bambiki (Tibia, świat Bona). Pobiera statystyki doświadczenia członków gildii, renderuje z nich tabelę PNG czytelną na telefonie i wysyła ją na kanał: codziennie, raz w miesiącu oraz na komendę.

| Wyzwalacz | Co robi |
|---|---|
| cron `CRON_SCHEDULE` | tabela dzienna ze świeżych danych |
| cron `CRON_SCHEDULE_MONTHLY` | podsumowanie miesiąca |
| `!tabela` | tabela dzienna, może być z cache |
| `!tabela force` | tabela dzienna ze świeżych danych |
| `!monthly` | podsumowanie miesiąca |

## Stack

- Node.js 20, CommonJS, JavaScript bez TypeScriptu
- discord.js 14, node-cron, axios, cheerio
- puppeteer-core + Chromium z obrazu Dockera (render PNG)
- Jest
- Docker; obraz buduje GitHub Actions i publikuje w ghcr.io

Praca lokalna: Windows, VS Code.

## Układ repo

- `src/index.js`: klient Discorda, crony, komendy. Samo wczytanie pliku loguje bota.
- `src/config.js`: konfiguracja ze zmiennych środowiskowych
- `src/guildstats.js`: pobieranie, parsowanie, sortowanie i formatowanie danych
- `src/renderPng.js`, `src/table.css`: HTML i zrzut do PNG
- `src/cache.js`: ostatni PNG w pamięci
- `__tests__/`: testy Jest, w tym `__tests__/e2e/` na testy całej ścieżki (powstanie z pierwszą funkcją)
- `docs/`: dokumentacja i wymagania
- `bot.js`: stara, jednoplikowa wersja. Nie jest uruchamiana, nie rozwijaj jej.

## Komendy

- Wszystkie testy: `npm test`
- Jeden plik: `npx jest __tests__/guildstats.test.js`
- Testy całej ścieżki: `npx jest __tests__/e2e`
- Instalacja zależności: `npm ci`

`npm start` loguje prawdziwego bota i może wysyłać wiadomości na prawdziwy kanał. Uruchamia go tylko użytkownik.

## Sposób współpracy

- Odpowiedzi, dokumentacja i komentarze w kodzie po polsku. Nazwy plików po angielsku.
- Gdy są dwie drogi, zaproponuj prostszą i wspomnij o trudniejszej.
- Podawaj szacowany czas większych kroków.
- Jeśli coś jest niezgodne z architekturą albo z `docs/`, powiedz to wprost.
- Commit i push tylko za zgodą użytkownika. Push do `main` buduje obraz, który serwer GCP pobiera sam (patrz `docs/deployment.md`).
