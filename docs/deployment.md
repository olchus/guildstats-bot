# Wdrożenie

Opis na podstawie plików w repo. Stanu serwerów nie sprawdzano.

## GCP

1. Push do `main` uruchamia `.github/workflows/build-and-push.yml`.
2. Workflow buduje obraz i publikuje `ghcr.io/olchus/guildstats-bot` z tagami `latest` i SHA commita. Nie uruchamia testów.
3. Watchtower na maszynie co 5 minut sprawdza `latest` i sam restartuje bota.

Zmiany, które nie dotyczą działania bota (np. dokumentacja), commituj z `[skip ci]` w treści. Push nie przebuduje wtedy obrazu i nie zrestartuje bota.

Pliki na maszynie: `/opt/bot/docker-compose.gcp.yml` i `.env`. Zmiana pliku compose w repo nie trafia tam automatycznie.

- Logi: `docker compose -f docker-compose.gcp.yml logs --tail 100 bot`
- Zastosowanie zmian w `.env`: `docker compose -f docker-compose.gcp.yml up -d`
- Pamięć: limit kontenera 850 MB, sterta Node 512 MB. Chromium musi się zmieścić w reszcie.

## Homelab

Środowisko testowe. Użytkownik wyłącza je ręcznie, gdy wersja na GCP działa poprawnie. Dopóki działają oba, każda tabela wysyła się dwa razy.

Repo w `/opt/guildstats-bot`, aktualizacja skryptem `update.sh` (git pull, lokalny build, restart). Logi: `docker logs --tail 100 guildstats-bot`.

## Konfiguracja

Zmienne opisuje `.env.example`. Nową zmienną trzeba ręcznie dopisać do `.env` na serwerze, zanim trafi tam kod, który bez niej nie działa.
