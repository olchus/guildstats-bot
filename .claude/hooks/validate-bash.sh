#!/usr/bin/env bash
# Hook PreToolUse: sprawdza komendę, zanim Claude ją uruchomi.
# Kod wyjścia 2 blokuje komendę, a tekst ze stderr trafia do Claude'a jako powód.
# Kod 0 oznacza "brak zastrzeżeń" i dalej działają zwykłe uprawnienia.
# Celowo bez jq i Pythona, żeby działało w samym Git Bash.
# To zabezpieczenie przed pomyłką, a nie przed celowym obejściem.

input=$(cat)

# Wyciągnij pole "command" z JSON-a i zamień \n, \t oraz \" na zwykłe znaki
cmd=$(printf '%s' "$input" | tr '\n' ' ' \
  | grep -oE '"command"[[:space:]]*:[[:space:]]*"([^"\\]|\\.)*"' | head -n 1 \
  | sed -E 's/^"command"[[:space:]]*:[[:space:]]*"//; s/"$//; s/\\[nrt]/ ; /g; s/\\"/"/g')

block() {
  echo "Zablokowane przez .claude/hooks/validate-bash.sh: $1" >&2
  exit 2
}

has() { printf '%s' "$cmd" | grep -qiE -- "$1"; }

# 1. Rekurencyjne kasowanie z wymuszeniem
if has '\brm\b[^;&|]*\s(-[a-z]*r|--recursive)' && has '\brm\b[^;&|]*\s(-[a-z]*f|--force)'; then
  block "rm -rf. Poproś użytkownika o usunięcie."
fi
if has 'Remove-Item\b[^;&|]*-Recurse' && has 'Remove-Item\b[^;&|]*-Force'; then
  block "Remove-Item -Recurse -Force. Poproś użytkownika o usunięcie."
fi

# 2. Nadpisywanie historii zdalnego repo
if has '\bgit\b[^;&|]*\bpush\b[^;&|]*\s(--force|-f)(\s|$)'; then
  block "git push --force."
fi

# 3. Dodawanie do repo plików z .gitignore (tam są sekrety)
if has '\bgit\b[^;&|]*\badd\b[^;&|]*\s(--force|-f)(\s|$)'; then
  block "git add --force może dodać sekrety do repo."
fi

# 4. Wypisywanie sekretów na ekran (.env.example jest dozwolony)
if has '\b(cat|head|tail|less|more|type|Get-Content|gc|grep|rg|sed|awk|cut|strings)\b[^;&|]*\.env([[:space:]"'"'"';&|)]|$)'; then
  block "odczyt pliku z sekretami. Użyj .env.example."
fi

exit 0
