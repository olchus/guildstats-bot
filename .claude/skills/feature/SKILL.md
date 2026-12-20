---
name: feature
description: Prowadzi nową funkcję bota od pomysłu do ręcznego sprawdzenia na Discordzie. Kolejno ocena product managera, wymagania, testy, recenzja testów, kod, recenzja kodu i test end-to-end. Użyj, gdy użytkownik pisze, co bot ma robić lub pokazywać.
argument-hint: "[opis pomysłu lub ID wymagania, żeby wznowić]"
---

# Od pomysłu do działającej funkcji

Pomysł: $ARGUMENTS

Jeśli podano ID istniejącego wymagania, wznów od kroku, który wynika z jego statusu. Przy dłuższej pracy prowadź listę zadań z krokami poniżej.

| Krok | Kto | Zatrzymaj się na decyzję użytkownika |
|---|---|---|
| 1. Ocena pomysłu | agent `product-manager` | Tak: wybór zakresu |
| 2. Wymagania | skill `requirements` | Tak: akceptacja |
| 3. Testy | skill `tests` | Nie |
| 4. Recenzja testów | agent `code-reviewer`, tryb TESTY | Nie |
| 5. Kod | skill `implement` | Nie |
| 6. Recenzja kodu | agent `code-reviewer`, tryb KOD | Nie |
| 7. Test end-to-end | agent `tester-e2e` | Nie |
| 8. Sprawdzenie ręczne | użytkownik | Tak: potwierdzenie |

Kroki 4 i 6 są wbudowane w skille `tests` i `implement`. Nie uruchamiaj ich drugi raz.

## 1. Ocena pomysłu

1. Przekaż agentowi `product-manager` pomysł dosłownie, słowami użytkownika, bez własnej oceny.
2. Pokaż użytkownikowi jego ocenę bez łagodzenia. Jeśli się z czymś nie zgadzasz, dodaj to osobno.
3. Zapytaj, które elementy wchodzą do pierwszej wersji. Ostatnie słowo ma użytkownik, także wbrew rekomendacji.
4. Elementy odłożone i odrzucone dopisz do `docs/ideas.md` (data, pomysł, decyzja, powód), żeby temat nie wracał od zera.

## 2. Wymagania

Użyj skilla `requirements` na wybranym zakresie. Uzasadnienie z oceny wpisz do sekcji "Po co". Dalej przejdź dopiero po akceptacji.

Jeśli powstało kilka wymagań, kroki 3-7 wykonaj dla każdego po kolei.

## 3-6. Testy i kod

Użyj skilla `tests`, potem `implement`. Między nimi nie czekaj na użytkownika.

## 7. Test end-to-end

1. Przekaż agentowi `tester-e2e` ID wymagania.
2. Sprawdź, czy zmienił pliki tylko w `__tests__/e2e/` i `test-output/`.
3. NIE PRZESZŁO lub ZABLOKOWANE: popraw kod według skilla `implement`, zleć recenzję samej poprawki i powtórz test.
4. PRZESZŁO lub NIE DOTYCZY: ustaw status wymagania na `Sprawdzone E2E` i przejdź dalej.

## 8. Sprawdzenie ręczne

Przekaż użytkownikowi pod nagłówkiem **Do zrobienia ręcznie**:

- wynik recenzji i testów w kilku zdaniach, razem z tym, czego nie udało się sprawdzić,
- nowe zmienne do dopisania w `.env` na serwerze, jeśli są,
- listę kontrolną: kryteria `[ręcznie]` i pozycje "Niesprawdzone" od testera, każda z czynnością i oczekiwanym wynikiem.

Zaproponuj commit. Wdrożenie uruchamia użytkownik przez `/deploy`. Po potwierdzeniu ustaw status `Potwierdzone na Discordzie`. Jeśli coś nie działa, najpierw odtwórz błąd testem, a potem wróć do kroku 5.

## Kiedy przerwać

Przerwij i zapytaj użytkownika, gdy:

- recenzja lub test E2E po dwóch rundach poprawek nadal zgłasza ten sam problem,
- okazuje się, że wymaganie jest błędne lub sprzeczne (nie poprawiaj go po cichu),
- potrzebne jest nowe źródło danych, płatna usługa, baza danych lub nowe uprawnienia bota.
