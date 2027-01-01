# Wdrożenie

Opis na podstawie plików w repo. Stanu serwerów nie sprawdzano.

## GCP

1. Push do `main` uruchamia `.github/workflows/build-and-push.yml`.
2. Workflow buduje obraz i publikuje `ghcr.io/olchus/guildstats-bot` z tagami `latest` i SHA commita. Nie uruchamia testów.
3. Watchtower na maszynie co 5 minut sprawdza `latest` i sam restartuje bota.

Watchtower potrzebuje `DOCKER_API_VERSION=1.44` w pliku compose. Bez tego Docker 29 odrzuca go błędem `client version 1.25 is too old`, kontener restartuje się w kółko, a bot zostaje na starej wersji (tak było do 2027-01-01). Ręczna aktualizacja: `docker compose -f docker-compose.gcp.yml pull bot`, potem `up -d bot`.

Zmiany, które nie dotyczą działania bota (np. dokumentacja), commituj z `[skip ci]` w treści. Push nie przebuduje wtedy obrazu i nie zrestartuje bota.

Pliki na maszynie: `/opt/bot/docker-compose.gcp.yml` i `.env`. Zmiana pliku compose w repo nie trafia tam automatycznie.

- Logi: `docker compose -f docker-compose.gcp.yml logs --tail 100 bot`
- Zastosowanie zmian w `.env`: `docker compose -f docker-compose.gcp.yml up -d`
- Pamięć: limit kontenera 850 MB, sterta Node 512 MB. Chromium musi się zmieścić w reszcie.

## Historia stanów (wolumen `bot-data`)

Bot zapisuje codzienne stany exp w `/app/data/history.json` (zmienna `DATA_DIR`). Katalog to nazwany wolumen `bot-data` z plików compose, więc historia przetrwa restart i aktualizację obrazu przez Watchtower.

- `docker compose -f docker-compose.gcp.yml down -v` **kasuje historię** (flaga `-v` usuwa wolumeny). Zwykłe `down`, `restart` i `up -d` jej nie ruszają.
- Podgląd: `docker compose -f docker-compose.gcp.yml exec bot cat /app/data/history.json | head -c 500`
- Nazwę wolumenu na maszynie pokazuje `docker volume ls` (z prefiksem projektu compose, np. `bot_bot-data`).

### Pierwsze wdrożenie wersji z TibiaData (GS-02..GS-04)

Wolumen musi istnieć przed pierwszym pobraniem danych, czyli przed cronem o 13:00 albo pierwszym `!tabela force`. Bez niego historia trafi do kontenera i przepadnie przy kolejnym restarcie. Sam nowy obraz niczego nie pobiera, więc push może iść przed krokami na serwerze, jeśli zdążysz z nimi przed 13:00.

1. Push kodu do `main`. Watchtower w ciągu 5 minut uruchomi nowy obraz.
2. Na maszynie podmień `/opt/bot/docker-compose.gcp.yml` na wersję z repo (dochodzą `volumes`).
3. Opcjonalnie dopisz do `/opt/bot/.env` `ALERT_USER_ID=<twoje ID z Discorda>` (wzmianka przy błędach). Usuń `SOURCE_URL` i `CACHE_TTL_MIN`, bo nie są już używane.
4. `docker compose -f docker-compose.gcp.yml up -d`. Tworzy wolumen i odtwarza kontener z nim.
5. Na kanale `!tabela force`. Pierwszego dnia tabela ma sam nagłówek, bo nikt nie ma jeszcze „Exp yesterday”.
6. Homelab wyłącz, gdy będziesz miał do niego dostęp (decyzja z 2026-12-23). Dopóki działa na starym kodzie, nie wysyła tabel, bo GuildStats go blokuje. Po aktualizacji do nowego kodu dublowałby posty.

## Homelab

Środowisko testowe. Użytkownik wyłącza je ręcznie, gdy wersja na GCP działa poprawnie. Dopóki działają oba, każda tabela wysyła się dwa razy.

Repo w `/opt/guildstats-bot`, aktualizacja skryptem `update.sh` (git pull, lokalny build, restart). Logi: `docker logs --tail 100 guildstats-bot`.

## Konfiguracja

Zmienne opisuje `.env.example`. Nową zmienną trzeba ręcznie dopisać do `.env` na serwerze, zanim trafi tam kod, który bez niej nie działa.
