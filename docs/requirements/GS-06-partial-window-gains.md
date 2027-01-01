# GS-06: Exp 7 i 30 dni z niepełnej historii

**Status:** Potwierdzone na Discordzie (2027-01-01)

## Po co

Osoba bez stanu sprzed dokładnie 7 lub 30 dni ma w tabeli „-”, mimo że bot zna jej exp z późniejszych dni. Przed pełnymi 30 dniami historii podsumowanie miesiąca miałoby same „-” i medale według alfabetu. Decyzje właściciela z 2026-12-31.

## Stan obecny

- `computeEntries` w `src/history.js` porównuje dzisiejszy exp tylko ze stanem z dnia D−1, D−7 i D−30. Brak stanu daje `null`, czyli „-” (GS-03).
- `buildRowsFromEntries` w `src/guildstats.js` pomija osoby z zerowym albo nieznanym „Exp yesterday” w obu tabelach.
- Historia na serwerze sięga ok. 2026-12-23.

## Zachowanie

Dla członka z dzisiejszego snapshotu (dzień D):

- `expDaily` bez zmian: exp(D) − exp(D−1), a przy braku stanu z D−1 `null`.
- `expWeekly` = exp(D) − exp(najstarszy dzień od D−7 do D−1, w którym znamy exp tej osoby).
- `expMonthly` = exp(D) − exp(najstarszy dzień od D−30 do D−1, w którym znamy exp tej osoby).
- Dzień bez snapshotu, bez tej osoby albo z `exp: null` jest pomijany. Dni starsze niż D−7 lub D−30 nie są używane.
- Gdy w oknie nie ma żadnego znanego exp albo dzisiejszy exp to `null`, przyrost to `null`.

Skutek: wartość obejmuje coraz więcej dni, aż okno ma pełne 7 lub 30 dni. Niepełna wartość nie jest w żaden sposób oznaczona (decyzja właściciela).

Dotyczy tabeli dziennej i miesięcznej, z crona i z komend. Filtr, sortowanie, medale, nagłówki, wygląd i pobieranie danych bez zmian.

## Kryteria akceptacji

1. `[unit]` Dzień D = 2026-12-31, A ma exp 1 000 dziś, 900 z 12-30, 700 z 12-27 i nie ma jej w stanach z 12-24 do 12-26: `expDaily` 100, `expWeekly` 300, `expMonthly` 300.
2. `[unit]` Pełna historia (dane z GS-03, kryterium 1) daje te same wyniki co dotąd: 10 000, 100 000, 500 000.
3. `[unit]` `exp: null` w D−7 i 400 w D−6: `expWeekly` liczy się od 400.
4. `[unit]` Stan z D−8 nie wchodzi do `expWeekly`, a stan z D−31 do `expMonthly`, także gdy to jedyne stany w historii (wtedy `null`).
5. `[unit]` Brak stanu z D−1, ale jest z D−2: `expDaily` to `null`, a `expWeekly` i `expMonthly` liczą się od D−2.
6. `[unit]` Dzisiejszy `exp: null` albo osoba widziana pierwszy raz dziś: wszystkie przyrosty `null`.
7. `[e2e]` Historia z 9 dni, bez stanu sprzed 30 dni: cron miesięczny wysyła tabelę bez „-”, malejąco po „Exp 30 days”, z medalami według tej wartości, a nie alfabetu.
8. `[ręcznie]` Po wdrożeniu `!tabela` pokazuje liczby w kolumnach 7 i 30 dni u wszystkich osób, także u Kawaiii Panda i Kagar, jeśli są w tabeli. Wdrożenie nie wymaga nowego pobrania.

## Przypadki brzegowe

- Pierwszy dzień historii: jak w GS-03, tabela ma sam nagłówek.
- Osoba, która wypadła z rankingu i wróciła: liczy się od najstarszego znanego stanu w oknie, więc obejmuje też exp z czasu nieobecności.

## Poza zakresem

- Dopisek z liczbą dni przy niepełnej wartości (odrzucony, `docs/ideas.md`).
- Uzupełnianie danych sprzed startu bota i przeliczanie na średnią dzienną.

## Założenia i otwarte pytania

- Zastępuje regułę `expWeekly` i `expMonthly` z GS-03. Przy wdrożeniu poprawiamy GS-03 (w tym kryteria 2, 3 i 10), `docs/data-source.md` i testy, które oczekują „-” w tych kolumnach.
