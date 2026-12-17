#!/usr/bin/env bash
# ORVIA — Garmin-Kraftsaetze nur lesen und pruefen. Aendert nichts in Garmin, ORVIA oder der Datenbank.
# Aufruf: bash scripts/satztest.sh [Anzahl Krafteinheiten, Standard 5]
set -euo pipefail
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
V="$HOME/ORVIA-Satztest/umgebung"; mkdir -p -m 700 "$HOME/ORVIA-Satztest"
ok() { "$1" -c 'import sys; sys.exit(0 if sys.version_info >= (3,12) else 1)' >/dev/null 2>&1; }
if ! ok "$V/bin/python"; then
  P=""; for c in .venv-login/bin/python python3.14 python3.13 python3.12 /opt/homebrew/bin/python3.13 /opt/homebrew/bin/python3.12 /usr/local/bin/python3.13 python3; do ok "$c" && { P="$c"; break; }; done
  [ -n "$P" ] || { echo "FEHLER: Python 3.12 oder neuer fehlt (brew install python@3.13)." >&2; exit 1; }
  "$P" -m venv "$V"
fi
"$V/bin/python" -c 'import garminconnect, garmin_fit_sdk' 2>/dev/null || "$V/bin/python" -m pip install --quiet "garminconnect==0.3.6" "garmin-fit-sdk==21.223.0"
exec "$V/bin/python" scripts/satztest.py "$@"
