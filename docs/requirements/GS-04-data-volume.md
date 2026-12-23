# GS-04: Trwały katalog na dane w Dockerze

**Status:** Potwierdzone na Discordzie (2026-12-23)

## Po co

Historia stanów (GS-03) musi przetrwać restart kontenera. Watchtower restartuje go po każdym pushu do `main`, a bez wolumenu historia znikałaby za każdym razem.

## Stan obecny

- `Dockerfile`: aplikacja w `/app`, uruchamiana jako użytkownik `node`.
- `docker-compose.gcp.yml` i `docker-compose.yml` nie mają wolumenów.
- Plik compose na GCP leży w `/opt/bot/docker-compose.gcp.yml` i zmiana w repo nie trafia tam sama (`docs/deployment.md`).

## Zachowanie

- `config.dataDir` ze zmiennej `DATA_DIR`, domyślnie `./data`. W kontenerze to `/app/data`.
- `Dockerfile` tworzy `/app/data` z właścicielem `node`, zanim przełączy użytkownika.
- Oba pliki compose montują nazwany wolumen `bot-data` w `/app/data`.
- `data/` trafia do `.gitignore` i `.dockerignore`.
- Bot przy starcie tworzy katalog, jeśli go nie ma. Brak prawa zapisu daje błąd w logu ze ścieżką.
- `docs/deployment.md` opisuje wolumen, kroki ręczne na serwerze i to, że `docker compose down -v` kasuje historię.

## Kryteria akceptacji

1. `[unit]` Bez `DATA_DIR` `config.dataDir` to `./data`, a z `DATA_DIR=/x` to `/x`.
2. `[unit]` Zapis historii do nieistniejącego katalogu tworzy go.
3. `[ręcznie]` Na GCP po podmianie `/opt/bot/docker-compose.gcp.yml` i `up -d`: `docker volume ls` pokazuje wolumen z `bot-data` w nazwie, a po `!tabela force` w wolumenie jest `history.json`.
4. `[ręcznie]` Po restarcie kontenera (`docker compose -f docker-compose.gcp.yml restart bot`) `!tabela` pokazuje tabelę z zapisanego snapshotu, bez pobierania.

## Przypadki brzegowe

- Homelab i GCP mają osobne wolumeny i osobne historie. Dopóki działają oba, oba pobierają dane, co podwaja zużycie limitu TibiaData. Decyzja właściciela (2026-12-23): po potwierdzeniu, że wersja na GCP działa, homelab jest wyłączany. `docs/deployment.md` zapisuje to jako krok wdrożenia.

## Poza zakresem

- Kopie zapasowe wolumenu.

## Założenia i otwarte pytania

- Kolejność wdrożenia: najpierw podmiana compose na serwerze, potem push kodu z GS-03. W odwrotnej kolejności pierwszy snapshot trafi do kontenera bez wolumenu i zniknie przy kolejnym restarcie.
