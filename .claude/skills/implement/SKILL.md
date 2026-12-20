---
name: implement
description: Pisze kod bota dla zaakceptowanego wymagania, aż przejdą jego testy, a potem zleca recenzję. Użyj, gdy wymaganie i testy są gotowe i czas na development.
argument-hint: "[ID wymagania, np. GS-01]"
---

# Implementacja wymagania

Wymaganie: $ARGUMENTS

## 1. Warunki startu

Sprawdź i zatrzymaj się, jeśli któryś nie jest spełniony:

- Wymaganie w `docs/requirements/` ma status `Zaakceptowane`.
- Kryteria `[unit]` mają testy, które teraz nie przechodzą. Jeśli ich nie ma, zacznij od skilla `tests`.
- Kwestie z sekcji "Do rozstrzygnięcia" w `docs/`, od których zależy kod, są rozstrzygnięte.

Wyjątek: wymaganie bez kryteriów `[unit]` (np. sama zmiana wyglądu lub wdrożenia) nie potrzebuje testów przed kodem.

Przy poprawkach po teście end-to-end lub sprawdzeniu ręcznym wymaganie ma już dalszy status. Przejdź wtedy od razu do kroku 3.

## 2. Plan

Podaj pliki do utworzenia lub zmiany, kolejność i szacowany czas. Przy zmianie w więcej niż dwóch plikach poczekaj na akceptację, chyba że pracujesz w ramach skilla `feature`.

## 3. Kod

- Pisz najprostszy kod, który spełnia kryteria. Nic ponad wymaganie.
- Idź kryterium po kryterium i po każdym uruchamiaj testy.
- Nie zmieniaj testu po to, żeby przeszedł. Jeśli test jest błędny, powiedz dlaczego i zapytaj.
- Nowa zmienna środowiskowa obejmuje naraz `src/config.js` i `.env.example`, i w miarę możliwości ma wartość domyślną.
- Jeśli ta sama poprawka nie działa dwa razy, przestań próbować. Zbierz dowody (log, komunikat, minimalny przykład) i dopiero wtedy postaw hipotezę.

## 4. Sprawdzenie

1. Uruchom wszystkie testy, nie tylko nowe: `npm test`.
2. Jeśli zmienił się wygląd tabeli, wyrenderuj PNG na danych testowych do `test-output/` i obejrzyj go.
3. Zleć recenzję agentowi `code-reviewer`: tryb KOD, ID wymagania, lista zmienionych plików. Przy zmianach w konfiguracji, Dockerze, GitHub Actions lub zewnętrznych usługach także `security-auditor`.
4. Popraw problemy blokujące, uruchom testy i zleć ponowną recenzję poprawek. Najwyżej dwie rundy, potem zapytaj użytkownika.

## 5. Zakończenie

1. Pokaż wynik testów i to, co poprawiono po recenzji. Jeśli coś nie przechodzi, napisz to wprost.
2. Ustaw status wymagania na `Wdrożone`.
3. W ramach skilla `feature` zakończ tutaj: dalej jest test end-to-end, a lista kontrolna i commit są na jego końcu.
4. W pozostałych przypadkach zaproponuj test agentem `tester-e2e`. Jeśli są kryteria `[ręcznie]`, podaj listę kontrolną. Status `Potwierdzone na Discordzie` ustaw dopiero po potwierdzeniu użytkownika.
5. Zaproponuj commit z ID wymagania na początku, np. `GS-01: komunikat o nieudanej wysyłce`. Nie commituj bez zgody.
