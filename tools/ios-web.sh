#!/bin/bash
# Kopiert die Weboberfläche als Ordner „Web“ in das Xcode-Projekt (nur für den Teststand auf dem iPhone).
# Aufruf: tools/ios-web.sh "/Pfad/zu/ORVIA-iOS-7Tage"
set -e
quelle="$(cd "$(dirname "$0")/.." && pwd)"; ziel="$1/ORVIA/Web"
[ -d "$1/ORVIA.xcodeproj" ] || { echo "Dort liegt kein ORVIA.xcodeproj: $1"; exit 1; }
rm -rf "$ziel"; mkdir -p "$ziel/assets"
cp "$quelle"/{index.html,styles.css,env.js,manifest.webmanifest} "$ziel/"
cp -R "$quelle/js" "$quelle/locales" "$ziel/"
for f in "$quelle"/assets/*; do [ "$(basename "$f")" = basecamp ] || cp -R "$f" "$ziel/assets/"; done
mkdir -p "$ziel/assets/basecamp"; cp -R "$quelle"/assets/basecamp/{welt.json,v2} "$ziel/assets/basecamp/"
grep -o 'orvia-v[0-9A-Za-z-]*' "$ziel/index.html" | head -1; du -sh "$ziel" | cut -f1
