---
name: deploy
description: Sprawdza bota, wypycha zmiany na main, pilnuje budowy obrazu i pomaga potwierdzić wdrożenie na GCP
disable-model-invocation: true
---

# Wdrożenie na GCP

Przebieg i adresy: `docs/deployment.md`. Workflow nie uruchamia testów, więc trzeba to zrobić przed pushem.

1. Uruchom `npm test`. Przy błędzie zatrzymaj się, wyjaśnij go i napraw.
2. Pokaż `git status` i commity, które zostaną wypchnięte: `git log origin/main..HEAD --oneline`. Niezacommitowane zmiany nie zostaną wdrożone, więc zapytaj, co z nimi zrobić.
3. Jeśli doszły nowe zmienne w `.env.example`, poproś użytkownika o dopisanie ich do `.env` na serwerze i poczekaj na potwierdzenie.
4. Wypchnij: `git push origin main`.
5. Sprawdź wynik budowy dla tego commita: `curl -s "https://api.github.com/repos/olchus/guildstats-bot/actions/runs?per_page=1"` (pola `head_sha`, `status`, `conclusion`). Przy błędzie zatrzymaj się i go wyjaśnij.
6. Po udanej budowie Watchtower pobiera obraz w ciągu około 5 minut. Poproś użytkownika, żeby sprawdził logi na serwerze i wpisał na kanale `!tabela force`. Podaj oczekiwany wynik.
7. Nie pisz, że wdrożenie działa, dopóki użytkownik tego nie potwierdzi.

## Typowe problemy

| Objaw | Co sprawdzić |
|---|---|
| Bot offline | Logi kontenera: brak zmiennej w `.env` lub nieważny token |
| Cisza o zaplanowanej godzinie | Logi `CRON ERROR`, wyrażenie `CRON_SCHEDULE`, strefa `TZ` |
| `Wystąpił błąd: ... HTTP 403` | Źródło danych blokuje bota, patrz `docs/data-source.md` |
| Błąd uruchomienia Chromium lub restart kontenera | Brak pamięci, limit w `docker-compose.gcp.yml` |
| Stara wersja po 10 minutach | Wynik workflow, logi kontenera `watchtower` |
| Tabela wysłana dwa razy | Testowa instancja na homelabie nadal działa, użytkownik wyłącza ją ręcznie |
