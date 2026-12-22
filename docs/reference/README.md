# Jak wyglądają wiadomości bota w działaniu

Zrzuty prawdziwych wiadomości z Discorda i to, co z nich wynika. Kod mówi, co bot *może* pokazać, a zrzut, co *faktycznie* pokazywał. Przy rozbieżności wygrywa zrzut, a rozbieżność trzeba nazwać w wymaganiu.

Nowy zrzut dodaje się, gdy zmienia się wygląd albo dane wiadomości. Nazwa pliku: `<wiadomość>-<RRRR-MM-DD>.png`.

## Tabela dzienna, 2026-12-16 (GuildStats)

![Tabela dzienna z 2026-12-16](daily-table-2026-12-16.png)

Ostatnia wersja na danych z GuildStats, z crona o 13:00:09.

- Tytuł „GuildStats - Bambiki”, po prawej „Dane z: 2026-12-16 13:00:09 (Europe/Warsaw)”.
- Kolumny: `Nick | Lvl | Exp yesterday | Exp 7 days | Exp 30 days`. Nagłówki liczbowe i liczby wyrównane do prawej.
- Kolejność malejąco po „Exp yesterday”. Medale 🥇🥈🥉 dla pierwszej trójki.
- Liczby z separatorem tysięcy en-US. Exp ze znakiem: `+` na zielono, `-` na czerwono.
- Przykład z życia: Cher Panda ma +97,517,901 wczoraj i -34,756,262 za 7 dni (śmierć w tygodniu). ☠️ się nie pojawia, bo dotyczy tylko ujemnego expa wczoraj.
- Na zrzucie widać 9 wierszy, od Cher Panda (lvl 1,428) do Delix Cane. Zrzut jest ucięty na dole.
- **Wiersza Total nie było** (potwierdził właściciel 2026-12-23). Kod obsługuje wiersz „Total”, ale GuildStats go nie podawał.

## Tabela miesięczna, 2026-11-01 (GuildStats)

![Tabela miesięczna z 2026-11-01](monthly-table-2026-11-01.png)

Z crona miesięcznego, 1. dnia o 14:00:04.

- Treść wiadomości: „Miesięczne podsumowanie XP - 2026-11-01 14:00:04 (Europe/Warsaw)”, pod nią obrazek.
- Tytuł „GuildStats - Podsumowanie miesiąca (Exp 30 days)”, po prawej „Dane z: 2026-11-01 14:00:04 (Europe/Warsaw)”.
- Kolumny: `Nick | Lvl | Exp 30 days`. Kolejność malejąco po „Exp 30 days”, medale dla pierwszej trójki (Vastik +664,680,541, Graudenz, Jestem Ryba Lesna).
- 9 wierszy, ostatni to Wicek (lvl 266, +49,010,698). Tabela jest pełna, bez wiersza Total.
- Brak osób z zerowym expem wczoraj (np. Cher Panda), zgodnie z celowym filtrem.

## Brakujące zrzuty

- Dół tabeli dziennej (ile wierszy miała pełna tabela).
