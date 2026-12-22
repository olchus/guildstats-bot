---
name: requirements
description: Rozpisuje wymagania z kryteriami akceptacji dla funkcji bota GuildStats. Użyj, gdy użytkownik chce nowej funkcji lub zmiany zachowania bota albo pyta, co dokładnie ma powstać. Użyj przed pisaniem testów i kodu, a po ocenie pomysłu przez agenta product-manager.
argument-hint: "[opis funkcji]"
---

# Rozpisywanie wymagań

Zakres: $ARGUMENTS

Wymaganie opisuje zmianę względem tego, co faktycznie jest w repo. O stanie obecnym decyduje kod, a nie wcześniejsze wymagania czy statusy. W tym skillu nie piszesz kodu ani testów.

## 1. Stan obecny

Przeczytaj tylko to, czego dotyczy zakres:

1. `docs/data-source.md` i `docs/deployment.md`, razem z sekcją "Do rozstrzygnięcia", jeśli jest.
2. Istniejące wymagania w `docs/requirements/`.
3. Kod w `src/`: komendy, crony, pobieranie danych, render, konfiguracja.
4. Ślady po wymaganiach: wyszukaj ich ID (np. `GS-01`) w testach i w historii gita.
5. Faktyczny wynik działania: `docs/reference/README.md` i zrzuty wiadomości. Kod mówi, co bot może pokazać, a zrzut, co faktycznie pokazywał.

Jeśli zakres dotyczy wiadomości, a w `docs/reference/` nie ma jej aktualnego zrzutu albo zrzut nie odpowiada na pytanie (np. jest ucięty), poproś użytkownika o zrzut ostatniej takiej wiadomości z Discorda. Nie zgaduj z kodu, co było widać. Otrzymany zrzut zapisz w `docs/reference/` i dopisz do README, co z niego wynika.

## 2. Notatka przed pisaniem

Pokaż użytkownikowi krótko i poczekaj na korektę:

- **Co istnieje**, ze ścieżkami plików. Bez dowodu oznacz `[niezweryfikowane]`.
- **Rozbieżności** między kodem, dokumentacją i zrzutami z `docs/reference/`. Gdy kod obsługuje coś, czego nie widać na zrzucie (np. wiersz Total), napisz to wprost.
- **Proponowany podział** na wymagania, po jednym zdaniu na każde.
- **Pytania**, bez których nie da się pisać. Do każdego podaj rekomendowaną odpowiedź. Najwyżej trzy, resztę zapisz jako założenia.

## 3. Pisanie

Użyj [template.md](template.md). Zasady:

- Jedno wymaganie to jedna rzecz, którą da się zbudować i sprawdzić w jeden wieczór. Większe podziel.
- Każde kryterium akceptacji ma oznaczenie sposobu sprawdzenia:
  - `[unit]`: test automatyczny w Jest, bez sieci i przeglądarki
  - `[e2e]`: test automatyczny od lokalnego serwera z danymi do PNG lub treści wiadomości
  - `[ręcznie]`: użytkownik sprawdza na Discordzie lub na serwerze
- Kryteria mają konkretne wartości. "Przy exp -50 pokazuje ☠️ przed nickiem i -50 na czerwono", a nie "wyróżnia straty".
- Jeśli kryterium da się sprawdzić automatycznie, nie oznaczaj go jako `[ręcznie]`.
- Dla każdej wiadomości opisz: co ją wyzwala, skąd są dane, dokładną treść, kolejność i filtrowanie oraz co widać, gdy danych brakuje lub źródło nie działa.
- Żadnych nowych źródeł danych ani usług bez wyraźnej zgody użytkownika.

## 4. Zapis

- Plik: `docs/requirements/GS-<nr>-<short-english-title>.md`, np. `GS-01-failure-notice.md`. Numer dwucyfrowy, o jeden wyższy od najwyższego. Nazwy plików tylko po angielsku.
- Status początkowy: `Szkic`. Na `Zaakceptowane` zmienia się dopiero po wyraźnej zgodzie użytkownika.
- Na koniec podaj ścieżki plików i pytania, które zostały otwarte. Następny krok to skill `tests`.
