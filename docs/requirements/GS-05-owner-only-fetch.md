# GS-05: Pobieranie danych z kanału tylko dla właściciela

**Status:** Potwierdzone na Discordzie (2026-12-23)

## Po co

Każde pobranie z TibiaData to do ok. 100 zapytań z limitu 400/h. Z kanału może je uruchomić tylko właściciel bota, a pozostali dostają tabelę z zapisanych danych. Decyzje właściciela z 2026-12-23.

## Stan obecny

- `src/index.js`: `!tabela force` → wyzwalacz `tabelaForce`, `!monthly` → `monthly`. Oba pobierają dane, gdy nie ma dzisiejszego stanu (GS-03), niezależnie od tego, kto pisze.
- `ALERT_USER_ID` (GS-03) to liczbowe ID właściciela, używane do wzmianki przy błędach.

## Zachowanie

- Właściciel to użytkownik o ID z `ALERT_USER_ID`. Gdy `ALERT_USER_ID` jest puste (albo niepoprawne, patrz GS-03), ograniczenia nie ma i wszyscy mogą pobierać, jak dotąd.
- `!tabela force` od właściciela: bez zmian (`tabelaForce`, wiadomość „Pobieram świeże dane...”).
- `!tabela force` od kogoś innego: działa dokładnie jak `!tabela` (wiadomość „Pobieram dane...”, tabela z zapisanych danych, bez pobierania), bez komunikatu o odmowie.
- `!monthly` od właściciela: bez zmian (`monthly`).
- `!monthly` od kogoś innego: tabela miesięczna z najnowszego zapisanego dnia, bez pobierania. Przy pustej historii: `Brak zapisanych danych. Użyj !tabela force.`
- `!tabela` bez zmian dla wszystkich. Crony bez zmian.

## Kryteria akceptacji

1. `[unit]` Przy `ALERT_USER_ID=111`: `!tabela force` od 111 → `tabelaForce` i „Pobieram świeże dane...”, od 222 → `tabela` i „Pobieram dane...”.
2. `[unit]` Przy `ALERT_USER_ID=111`: `!monthly` od 111 → `monthly`, od 222 → `monthlyCached`. Obie z wiadomością „Pobieram miesięczne dane...”.
3. `[unit]` Przy pustym `ALERT_USER_ID` `!tabela force` i `!monthly` od dowolnej osoby dają `tabelaForce` i `monthly`.
4. `[unit]` `!tabela` daje `tabela` dla każdego. Inne wiadomości dają brak wyzwalacza. Wielkość liter nie ma znaczenia (`!TABELA FORCE`).
5. `[unit]` `monthlyCached` nigdy nie woła pobierania. Z zapisaną historią wysyła tabelę miesięczną z najnowszego dnia, a przy pustej historii komunikat o braku danych.
6. `[ręcznie]` Na kanale ktoś inny niż właściciel wpisuje `!tabela force` przed 13:00, gdy nie ma dzisiejszego stanu: dostaje tabelę z wczorajszych danych, a w logu nie ma zapytań do TibiaData. Właściciel wpisuje to samo: bot pobiera dane.

## Przypadki brzegowe

- Brak historii, a ktoś inny wpisuje `!tabela force`: dostaje `Brak zapisanych danych. Użyj !tabela force.` Tylko właściciel może wtedy pobrać dane.

## Poza zakresem

- Role Discorda i lista kilku administratorów.
