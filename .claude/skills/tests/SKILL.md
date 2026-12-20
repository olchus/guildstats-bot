---
name: tests
description: Pisze testy automatyczne w Jest z kryteriów akceptacji wymagania oraz listę kontrolną do sprawdzenia na Discordzie. Użyj po zaakceptowaniu wymagania, a przed implementacją, oraz gdy trzeba odtworzyć błąd testem.
argument-hint: "[ID wymagania, np. GS-01]"
---

# Testy z wymagań

Wymaganie: $ARGUMENTS

Testy powstają z kryteriów akceptacji, przed kodem. Nie piszesz tu implementacji.

Jeśli odtwarzasz błąd bez wymagania, pomiń punkt 1 w kroku 1: napisz test, który pokazuje błąd, i przejdź do kroku 3.

## 1. Przygotowanie

1. Przeczytaj wymaganie z `docs/requirements/`. Jeśli nie ma statusu `Zaakceptowane`, zatrzymaj się i poproś o akceptację.
2. Jeśli kryterium jest niejednoznaczne, zapytaj. Nie zgaduj oczekiwanej wartości.
3. Przejrzyj istniejące testy w `__tests__/` i trzymaj się układu z `guildstats.test.js`.
4. Jeśli brakuje `node_modules`, podaj komendę `npm ci`.

## 2. Pisanie

Każde kryterium `[unit]` ma co najmniej jeden test. ID wymagania i numer kryterium są w nazwie: `test("GS-01 K1: ...")`.

- Plik: `__tests__/<moduł>.test.js`, obok istniejących testów tego modułu.
- Testuj funkcje z modułów w `src/`, nigdy `src/index.js`. Jeśli logika jest tylko tam, test zakłada jej wydzielenie do osobnego modułu.
- Odpowiedzi HTTP podstawiaj przez mock `axios`. HTML ma zawierać tylko to, co istotne dla przypadku.
- Kanał Discorda zastąp obiektem z `send: jest.fn()` i sprawdzaj dokładną treść wywołania.
- Czas podawaj jako argument albo przez `jest.useFakeTimers`.
- Podobne przypadki zapisz przez `test.each`.

Kryteriów `[e2e]` tu nie piszesz. Robi to agent `tester-e2e` po implementacji.

Kryteria `[ręcznie]` zapisz w pliku wymagania jako listę `- [ ]`: czynność i dokładny oczekiwany wynik.

## 3. Sprawdzenie, że testy coś sprawdzają

1. Uruchom: `npm test`.
2. Nowe testy muszą nie przechodzić, i to z właściwego powodu: brakuje zachowania, a nie importu czy przecinka. Jeśli trzeba, dodaj pusty szkielet funkcji.
3. Test, który od razu przechodzi, albo sprawdza coś już istniejącego, albo jest błędny. Wyjaśnij, który przypadek zachodzi.

## 4. Recenzja testów

Zleć ją agentowi `code-reviewer`: tryb TESTY, ID wymagania, lista plików. Popraw problemy blokujące i zleć ponowną recenzję poprawek. Najwyżej dwie rundy, potem zapytaj użytkownika. Pomiń ten krok, jeśli nie powstał żaden test automatyczny.

## 5. Podsumowanie

Pokaż tabelę: kryterium, test, wynik. Podaj werdykt recenzji. Wymień kryteria bez testu automatycznego i powód. Następny krok to skill `implement`.
