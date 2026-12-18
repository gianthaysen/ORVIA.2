#!/usr/bin/env bash
# ============================================================
# ORVIA · Ruecksprung auf einen frueher ausgelieferten Stand (v8-473)
# ------------------------------------------------------------
#   bash app/tools/rollback.sh v8-469            zeigt nur, was passieren wuerde
#   bash app/tools/rollback.sh v8-469 --jetzt    liefert diesen Stand unter NEUER Build-Nummer aus
#
# Warum eine neue Nummer: Browser erkennen ein Update nur an geaendertem sw.js. Der alte Inhalt bekommt deshalb
# die naechste freie Nummer. Kein force-push, main bleibt unberuehrt, Daten in der Cloud werden nicht angefasst.
# Danach muss die naechste normale Auslieferung eine HOEHERE Nummer tragen — deploy.sh sagt das auch.
# ============================================================
set -u
cd "$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "❌ kein Git-Repo"; exit 2; }
SATZ="index.html styles.css sw.js manifest.webmanifest js assets locales"
ZIEL="${1:-}"; JETZT="${2:-}"
ende() { echo "❌ $1"; exit "${2:-1}"; }
case "$ZIEL" in v8-[0-9]*) ;; *) ende "Bitte den Zielstand nennen, z. B.  bash app/tools/rollback.sh v8-469";; esac
command -v node >/dev/null 2>&1 || ende "node fehlt." 2
git fetch -q origin || ende "git fetch fehlgeschlagen — ohne Netz kein Ruecksprung." 2
nr() { git show "$1:sw.js" 2>/dev/null | grep -oE "orvia-v8-[0-9]+(\.[0-9]+)?" | head -1 | sed 's/orvia-v8-//'; }   # v8-486.1: Nachbesserungen tragen .N
LIVE=$(nr origin/main); [ -n "$LIVE" ] || ende "Live-Stand nicht lesbar."
ALT=$(git log origin/main --format='%H %s' | awk -v z="Deploy $ZIEL" '{h=$1; $1=""; sub(/^ /,""); if ($0==z) {print h; exit}}')
[ -n "$ALT" ] || ende "$ZIEL wurde nie ueber deploy.sh ausgeliefert (kein Commit „Deploy $ZIEL\" auf origin/main)."
[ "$(nr "$ALT")" = "${ZIEL#v8-}" ] || ende "Commit ${ALT:0:7} traegt nicht $ZIEL."
LOKAL=$(grep -oE "orvia-v8-[0-9]+" app/sw.js 2>/dev/null | head -1 | sed 's/orvia-v8-//')
LI=${LIVE%%.*}; NEU=$(( (LI > ${LOKAL:-0} ? LI : ${LOKAL:-0}) + 1 ))
echo "Live:        v8-$LIVE"
echo "Ruecksprung: Inhalt von $ZIEL (${ALT:0:7}) als v8-$NEU"
[ "$JETZT" = "--jetzt" ] || { echo "Nur Vorschau. Ausfuehren mit:  bash app/tools/rollback.sh $ZIEL --jetzt"; exit 0; }
TMP=$(mktemp -d) || ende "Zwischenordner nicht anlegbar." 2
trap 'git worktree remove --force "$TMP/wt" >/dev/null 2>&1; rm -rf "$TMP" 2>/dev/null' EXIT
# Eigener Arbeitsordner: der Projektordner mit allen offenen Aenderungen wird nicht beruehrt.
git worktree add -q --detach "$TMP/wt" origin/main || ende "Arbeitsordner nicht anlegbar." 2
cd "$TMP/wt" || ende "Arbeitsordner fehlt." 2
git rm -rq --ignore-unmatch -- $SATZ && git checkout -q "$ALT" -- $SATZ || ende "Alter Stand liess sich nicht holen."
node - "$NEU" <<'JS' || ende "Build-Nummer oder Inhaltskennung liess sich nicht setzen."
const fs = require('fs'), path = require('path'), { createHash } = require('crypto'), n = process.argv[2];
const put = (f, rx, to) => { const s = fs.readFileSync(f, 'utf8'); if (!rx.test(s)) throw new Error(f); fs.writeFileSync(f, s.replace(rx, to)); };
put('index.html', /(name="orvia-build" content=")[^"]*"/, '$1orvia-v8-' + n + '"'); put('sw.js', /const C = 'orvia-v8-\d+(?:\.\d+)?'/, "const C = 'orvia-v8-" + n + "'");
const sw = fs.readFileSync('sw.js', 'utf8'), list = Function('"use strict"; return ' + /const ASSETS = (\[[\s\S]*?\]);/.exec(sw)[1] + ';')(), h = createHash('sha256');
for (const a of [...new Set(list.map(a => a === './' ? './index.html' : a))].sort()) { const f = path.join('.', a.replace(/^\.\//, '').split('?')[0]); if (!fs.existsSync(f)) throw new Error('fehlt: ' + a); h.update(a + '\0'); h.update(fs.readFileSync(f)); h.update('\0'); }
fs.writeFileSync('sw.js', sw.replace(/const REV = '[^']*';/, "const REV = '" + h.digest('hex').slice(0, 12) + "';"));
JS
git add -A -- $SATZ
git -c user.name="Gian Thaysen" -c user.email="gthaysen@thaysen.com" commit -q -m "Ruecksprung v8-$NEU (Inhalt $ZIEL)" || ende "Commit gescheitert."
git push origin HEAD:main || ende "Push gescheitert (kein force-push)."
echo "✅ v8-$NEU ausgeliefert (Inhalt $ZIEL). Naechste normale Auslieferung: mindestens v8-$((NEU + 1))."
