@AGENTS.md

# Claude Code

Założenia, stack, komendy i sposób współpracy są w zaimportowanym wyżej `AGENTS.md`. Tutaj jest tylko to, czego tam nie ma.

## Źródła prawdy

- Skąd są dane i co o tym źródle wiadomo: `docs/data-source.md`. Przeczytaj przed pracą nad pobieraniem danych.
- Wdrożenie i serwery: `docs/deployment.md`.
- Jak wiadomości bota wyglądają w działaniu: `docs/reference/` (zrzuty z Discorda z opisem). Przy rozbieżności z kodem wygrywa zrzut.
- Wymagania, po jednym pliku: `docs/requirements/` (powstanie z pierwszym wymaganiem).
- Pomysły odłożone i odrzucone, z powodem: `docs/ideas.md` (powstanie przy pierwszym takim pomyśle).
- Sekcje "Do rozstrzygnięcia" w `docs/`: nie rozstrzygaj ich po cichu, tylko zaproponuj opcję i zapytaj.

## Zasady pracy

- Gdy użytkownik opisuje nową funkcję bota, użyj skilla `feature`. Prowadzi całą ścieżkę od oceny pomysłu do ręcznego sprawdzenia. Drobne poprawki (literówka, stała, komentarz, styl) rób od razu.
- Błąd najpierw odtwórz i znajdź przyczynę, potem zapisz go testem, a dopiero potem popraw.
- Funkcja jest ukończona dopiero, gdy użytkownik potwierdzi, że działa na Discordzie. Przechodzące testy nie wystarczają.
- Po decyzji o źródle danych lub wdrożeniu od razu zaktualizuj `docs/`.
- Sekrety są w `.env`. Nie możesz go czytać ani zmieniać: aktualizuj `.env.example`, a użytkownik przeniesie zmianę do siebie.
