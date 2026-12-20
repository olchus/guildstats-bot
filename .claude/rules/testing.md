---
paths:
  - "src/**"
  - "__tests__/**"
---

# Testowanie

- Testy nie łączą się z Discordem, GuildStats ani żadnym innym serwisem w sieci. Odpowiedzi HTTP podstawiaj przez mock `axios` albo lokalny serwer.
- Testy nie zależą od bieżącej godziny. Czas podawaj jako argument albo użyj `jest.useFakeTimers`.
- Sprawdzaj konkretne wartości. `toBeDefined()` na wyniku z mocka niczego nie dowodzi.
- Testy całej ścieżki są w `__tests__/e2e/*.e2e.test.js`: lokalny serwer HTTP, prawdziwe pobranie i prawdziwy render. Zawsze zamykają serwer i przeglądarkę. Pliki wynikowe trafiają do `test-output/`.
- Po każdej zmianie w `src/` uruchom `npm test`.
- Nie pisz, że coś działa na Discordzie, dopóki użytkownik tego nie potwierdzi.
