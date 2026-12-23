# GuildStats Bot

## Kontekst projektu

Bot na Discorda dla gildii Bambiki (Tibia, świat Bona). Pobiera z TibiaData doświadczenie członków gildii, liczy przyrosty z własnej historii, renderuje z nich tabelę PNG czytelną na telefonie i wysyła ją na kanał: codziennie, raz w miesiącu oraz na komendę.

| Wyzwalacz | Co robi |
|---|---|
| cron `CRON_SCHEDULE` | tabela dzienna ze świeżych danych |
| cron `CRON_SCHEDULE_MONTHLY` | podsumowanie miesiąca |
| `!tabela` | tabela dzienna, może być z cache |
| `!tabela force` | tabela dzienna; pobiera dane tylko dla właściciela (`ALERT_USER_ID`), innym działa jak `!tabela` |
| `!monthly` | podsumowanie miesiąca; pobiera dane tylko dla właściciela, innym z zapisanych danych |

## Stack

- Node.js 20, CommonJS, JavaScript bez TypeScriptu
- discord.js 14, node-cron, axios, cheerio
- puppeteer-core + Chromium z obrazu Dockera (render PNG)
- Jest
- Docker; obraz buduje GitHub Actions i publikuje w ghcr.io

Praca lokalna: Windows, VS Code.

## Układ repo

- `src/index.js`: klient Discorda, crony, komendy (tylko podłączenie). Samo wczytanie pliku loguje bota.
- `src/config.js`: konfiguracja ze zmiennych środowiskowych
- `src/tableJobs.js`: przygotowanie i wysyłka tabeli dla wyzwalacza, komunikaty o błędach
- `src/tibiadata.js`: pobieranie stanu gildii z TibiaData (lista gildii + highscores per profesja), ogranicznik zapytań
- `src/snapshotService.js`: kiedy pobierać, a kiedy użyć historii; jedno pobranie naraz, przerwa po błędzie
- `src/history.js`: `history.json` w `DATA_DIR` i liczenie przyrostów
- `src/guildstats.js`: filtr, sortowanie, medale i formatowanie wierszy tabeli
- `src/commands.js`: rozpoznawanie komend i kto może pobierać dane (GS-05)
- `src/notices.js`: krótkie komunikaty o błędach i opcje wiadomości (wzmianki)
- `src/renderPng.js`, `src/table.css`: HTML i zrzut do PNG
- `src/cache.js`: ostatni PNG w pamięci, ważny dla tego samego snapshotu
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
