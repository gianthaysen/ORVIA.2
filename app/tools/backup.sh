#!/usr/bin/env bash
# ============================================================
# ORVIA · vollstaendige Datensicherung auf dem Mac (kostenlos, wiederverwendbar)
# ------------------------------------------------------------
#   bash app/tools/backup.sh             neue Sicherung ziehen und durch echtes Zurueckspielen pruefen
#   bash app/tools/backup.sh --pruefen   juengste Sicherung erneut pruefen (ohne Netz)
#   bash app/tools/backup.sh --liste     vorhandene Sicherungen zeigen
#   bash app/tools/backup.sh --konten    Konten aus der juengsten Sicherung einordnen (ohne Netz, aendert nichts)
#
# NUR LESEND: Alle Abfragen laufen in einer Transaktion READ ONLY, pg_dump liest denselben Schnappschuss.
# ABLAGE: ~/ORVIA-Sicherungen (nur fuer dieses Benutzerkonto), je Sicherung ein mit AES-256 verschluesseltes Abbild.
# Klartext entsteht nur INNERHALB verschluesselter Abbilder, auch beim Zurueckspielen zur Probe.
# PASSWOERTER: stehen im macOS-Schluesselbund, nie in Dateien, in der Ausgabe oder in Befehlszeilen.
# Laeuft mit der bash 3.2 von macOS.
# ============================================================
set -u
umask 077
export LC_ALL=C PGCLIENTENCODING=UTF8 PGCONNECT_TIMEOUT=20
ORT="${ORVIA_BACKUP_DIR:-$HOME/ORVIA-Sicherungen}"
REPO="$(cd "$(dirname "$0")/../.." && pwd -P)"
REF="qzfaawmsurfzxmtysbbu"
DBHOST="${ORVIA_DB_HOST:-aws-1-eu-central-1.pooler.supabase.com}"; DBPORT="${ORVIA_DB_PORT:-5432}"
DBUSER="${ORVIA_DB_USER:-postgres.$REF}"; DBNAME="${ORVIA_DB_NAME:-postgres}"; export PGSSLMODE="${ORVIA_DB_SSL:-require}"
ZEIT="$(date +%Y-%m-%d_%H%M)"; WORK=""; OFFEN=""; LIVEPID=""; SOCK=""; PGD=""; FERTIG=""; NEU=""
# Von der Plattform verwaltete Schemata: liegen in der Sicherung, lassen sich aber nur in Supabase selbst zurueckspielen.
PLATTFORM="'extensions','graphql','graphql_public','net','cron','pgsodium','pgsodium_masks','vault','realtime','_realtime','pgbouncer','supabase_functions','_analytics','_supavisor','pgtle'"
PLATTFORM2="$(printf '%s' "$PLATTFORM" | sed "s/'/''/g")"   # fuer SQL in psql-Variablen (Anfuehrungszeichen verdoppelt)

sag()  { printf '%s\n' "$*"; }
ende() { printf '❌ %s\n' "$*" >&2; exit 1; }
frage() { local a; printf '%s [j/n] ' "$1"; read -r a </dev/tty || return 1; case "$a" in j|J|ja|Ja|y) return 0;; *) return 1;; esac; }

aufraeumen() {
  local s=$?
  [ -n "$LIVEPID" ] && { exec 7>&- 2>/dev/null; kill "$LIVEPID" 2>/dev/null; wait "$LIVEPID" 2>/dev/null; }
  [ -n "$PGD" ] && [ -f "$PGD/postmaster.pid" ] && "$BIN/pg_ctl" -D "$PGD" -m immediate -w stop >/dev/null 2>&1
  [ -n "$WORK" ] && { zu "$WORK/m"; rm -f "$WORK/w.sparseimage"; rmdir "$WORK/m" "$WORK" 2>/dev/null; }
  [ -n "$OFFEN" ] && { zu "$OFFEN"; rmdir "$OFFEN" 2>/dev/null; }
  [ -n "$SOCK" ] && rm -rf "$SOCK"
  [ -n "$NEU" ] && [ -z "$FERTIG" ] && [ -f "$NEU" ] && sag "Unfertige Datei bleibt liegen und zaehlt NICHT als Sicherung: $NEU"
  exit "$s"
}

# --- Schluesselbund und verschluesselte Abbilder ---------------------------------
kb_lesen()    { security find-generic-password -a orvia -s "$1" -w 2>/dev/null; }
kb_schreiben() { local h; h=$(printf '%s' "$2" | xxd -p | tr -d '\n'); printf 'add-generic-password -U -a orvia -s "%s" -X %s\n' "$1" "$h" | security -i >/dev/null 2>&1; [ "$(kb_lesen "$1")" = "$2" ] && return 0
  case "$2" in *[!A-Za-z0-9._-]*) return 1;; esac; printf 'add-generic-password -U -a orvia -s "%s" -w "%s"\n' "$1" "$2" | security -i >/dev/null 2>&1; [ "$(kb_lesen "$1")" = "$2" ]; }
abbild() { printf '%s' "$BPW" | hdiutil create -size 8g -type SPARSE -fs APFS -volname "$2" -encryption AES-256 -stdinpass -quiet "$1"; }
auf()    { mkdir -p "$2" && printf '%s' "$BPW" | hdiutil attach -stdinpass -nobrowse -mountpoint "$2" -quiet ${3:-} "$1"; }
zu()     { [ -d "$1" ] || return 0; mount | grep -qF " $1 " || return 0; local i; for i in 1 2 3 4 5; do hdiutil detach "$1" -quiet 2>/dev/null && return 0; sleep 1; done; hdiutil detach "$1" -force -quiet; }

backup_passwort() {
  BPW="$(kb_lesen orvia-sicherung)"; [ -n "$BPW" ] && return 0
  if ls "$ORT"/orvia-*.sparseimage >/dev/null 2>&1; then
    printf 'Kennwort der Sicherungen (Eingabe bleibt unsichtbar): '; read -rs BPW </dev/tty; echo; kb_schreiben orvia-sicherung "$BPW"; return 0
  fi
  BPW="$(head -c 400 /dev/urandom | base64 | tr -dc 'A-HJ-NP-Za-km-z2-9' | cut -c1-28)"
  [ ${#BPW} = 28 ] || ende "Kennwort liess sich nicht erzeugen."
  kb_schreiben orvia-sicherung "$BPW" || ende "Der Schluesselbund hat das Kennwort nicht angenommen."
  printf '%s' "$BPW" | pbcopy
  sag ""; sag "🔑 Das Kennwort der Sicherung liegt jetzt in der Zwischenablage (es wird absichtlich nicht angezeigt)."
  sag "   Fuege es in deine Passwort-App ein, z. B. unter „ORVIA Sicherung“. Ohne Kennwort und ohne diesen Mac ist die Sicherung wertlos."
  printf '   Danach Enter druecken: '; read -r _ </dev/tty; printf '' | pbcopy
}

# --- Werkzeuge --------------------------------------------------------------------
werkzeuge() {
  local d; BIN=""
  for d in "${ORVIA_PG_BIN:-}" /opt/homebrew/opt/postgresql@17/bin /usr/local/opt/postgresql@17/bin /Applications/Postgres.app/Contents/Versions/17/bin; do
    [ -n "$d" ] && [ -x "$d/pg_dump" ] && [ -x "$d/initdb" ] && { BIN="$d"; return 0; }
  done
  local brew; brew="$(command -v brew || ls /opt/homebrew/bin/brew 2>/dev/null)"; [ -n "$brew" ] || ende "Es fehlen PostgreSQL 17 und Homebrew. Homebrew zuerst installieren: https://brew.sh"
  sag "PostgreSQL 17 fehlt. Es wird zum Sichern und fuer die Wiederherstellungsprobe gebraucht (kostenlos, startet keinen Dienst)."
  frage "Jetzt mit Homebrew installieren?" || ende "Ohne PostgreSQL 17 keine Sicherung."
  HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_NO_INSTALLED_DEPENDENTS_CHECK=1 "$brew" install postgresql@17 || ende "Installation gescheitert."
  BIN="$("$brew" --prefix postgresql@17)/bin"; [ -x "$BIN/pg_dump" ] || ende "pg_dump nicht gefunden."
}

# --- Verzeichnis: was in der Datenbank steht (laeuft live und nach dem Zurueckspielen gleich) ----------------
verzeichnis_sql() { cat <<SQL
SET search_path = pg_catalog; SET timezone='UTC'; SET datestyle='ISO, MDY'; SET intervalstyle='postgres'; SET extra_float_digits=1; SET bytea_output='hex'; SET row_security=off;
\set tab 'select c.oid, n.nspname s, c.relname r, c.relrowsecurity rls, c.relacl, c.relowner, c.relkind k from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in (''r'',''p'',''v'',''m'') and n.nspname !~ ''^pg_'' and n.nspname not in (''information_schema'',$PLATTFORM2) and not exists (select 1 from pg_depend d where d.classid=1259 and d.objid=c.oid and d.deptype=''e'')'
select format('select concat_ws(''|'',''DATEN'',%L,count(*),coalesce(sum((''x''||substr(md5(t::text),1,15))::bit(60)::bigint::numeric),0)) from %I.%I t', s||'.'||r, s, r) from (:tab) x where k in ('r','p') and has_table_privilege(oid,'SELECT') order by s,r \gexec
select format('select concat_ws(''|'',''KONTO'',%I::text,%L,count(*)) from %I.%I group by %I order by 1', a.attname, s||'.'||r, s, r, a.attname) from (:tab) x join pg_attribute a on a.attrelid=x.oid and a.attname='user_id' and a.atttypid='uuid'::regtype and not a.attisdropped where k in ('r','p') and has_table_privilege(x.oid,'SELECT') order by s,r \gexec
select concat_ws('|','STRUKTUR','Tabelle',s||'.'||r,k,rls,(select md5(string_agg(concat_ws(' ',a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attgenerated,a.attidentity,pg_get_expr(d.adbin,d.adrelid)),',' order by a.attnum)) from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=x.oid and a.attnum>0 and not a.attisdropped)) from (:tab) x;
select concat_ws('|','STRUKTUR','Index',s||'.'||r,md5(pg_get_indexdef(i.indexrelid))) from (:tab) x join pg_index i on i.indrelid=x.oid;
select concat_ws('|','STRUKTUR','Bedingung',s||'.'||r,c.conname,md5(pg_get_constraintdef(c.oid))) from (:tab) x join pg_constraint c on c.conrelid=x.oid;
select concat_ws('|','STRUKTUR','Ausloeser',s||'.'||r,t.tgname,t.tgenabled,md5(pg_get_triggerdef(t.oid))) from (:tab) x join pg_trigger t on t.tgrelid=x.oid and not t.tgisinternal;
select concat_ws('|','STRUKTUR','Zugriffsregel',s||'.'||r,p.polname,p.polcmd,p.polpermissive,md5(concat_ws('~',pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid),(select string_agg(case when q=0 then 'public' else pg_get_userbyid(q) end,',' order by case when q=0 then 'public' else pg_get_userbyid(q) end collate "C") from unnest(p.polroles) q)))) from (:tab) x join pg_policy p on p.polrelid=x.oid;
select concat_ws('|','STRUKTUR','Recht',s||'.'||r,case when g.grantee=0 then 'public' else pg_get_userbyid(g.grantee) end,g.privilege_type) from (:tab) x, lateral aclexplode(x.relacl) g where g.grantee<>x.relowner group by s,r,g.grantee,g.privilege_type;
select concat_ws('|','STRUKTUR','Funktion',p.oid::regprocedure,p.prosecdef,md5(concat_ws('~',p.prosrc,p.proconfig::text))) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname !~ '^pg_' and n.nspname not in ('information_schema',$PLATTFORM) and not exists (select 1 from pg_depend d where d.classid=1255 and d.objid=p.oid and d.deptype='e');
select concat_ws('|','STRUKTUR','Funktionsrecht',p.oid::regprocedure,case when g.grantee=0 then 'public' else pg_get_userbyid(g.grantee) end) from pg_proc p join pg_namespace n on n.oid=p.pronamespace, lateral aclexplode(p.proacl) g where g.grantee<>p.proowner and n.nspname !~ '^pg_' and n.nspname not in ('information_schema',$PLATTFORM) and not exists (select 1 from pg_depend d where d.classid=1255 and d.objid=p.oid and d.deptype='e') group by 1;
select concat_ws('|','STRUKTUR','Zaehler',schemaname||'.'||sequencename) from pg_sequences where schemaname not in ('information_schema',$PLATTFORM);
SQL
}

# --- Probe: Sicherung in eine leere, rein lokale Datenbank zurueckspielen und Zeile fuer Zeile vergleichen -----
probe() {  # $1 = geoeffnete Sicherung
  local q="$1" r s e n
  WORK="$(mktemp -d /tmp/orvia-probe.XXXXXX)"; abbild "$WORK/w.sparseimage" ORVIA-Probe && auf "$WORK/w.sparseimage" "$WORK/m" || ende "Verschluesselter Arbeitsbereich liess sich nicht anlegen."
  WORK="$(cd "$WORK" && pwd -P)"; PGD="$WORK/m/pg"; SOCK="$(mktemp -d /tmp/orvia-s.XXXXXX)"
  "$BIN/initdb" -D "$PGD" -U postgres -A trust --locale=C --encoding=UTF8 >"$WORK/m/initdb.log" 2>&1 || { tail -5 "$WORK/m/initdb.log"; ende "Probe-Datenbank liess sich nicht anlegen."; }
  "$BIN/pg_ctl" -D "$PGD" -w -l "$WORK/m/pg.log" -o "-c listen_addresses='' -c unix_socket_directories='$SOCK' -c fsync=off" start >/dev/null || { tail -5 "$WORK/m/pg.log"; ende "Probe-Datenbank startet nicht."; }
  P() { env -u PGPASSWORD -u PGSSLMODE "$BIN/$1" -h "$SOCK" -U postgres -d postgres "${@:2}"; }
  while IFS= read -r r; do P psql -Xq -c "create role \"$r\" nologin" 2>/dev/null; done <"$q/rollen.txt"
  while IFS= read -r s; do P psql -Xq -c "create schema if not exists \"$s\"" 2>/dev/null; done <"$q/schemata.txt"
  P psql -Xq -c 'create schema if not exists extensions' 2>/dev/null
  while IFS='|' read -r e s; do P psql -Xq -c "create extension if not exists \"$e\" schema \"$s\"" >/dev/null 2>&1; done <"$q/erweiterungen.txt"
  local args=(); while IFS= read -r s; do args+=(-n "$s"); done <"$q/schemata.txt"
  P pg_restore "${args[@]}" "$q/datenbank.dump" >"$WORK/m/restore.log" 2>&1
  n=$(grep -c 'error:' "$WORK/m/restore.log"); cp "$WORK/m/restore.log" "$ERG/probe-meldungen.txt" 2>/dev/null
  verzeichnis_sql | P psql -XqAt -v ON_ERROR_STOP=1 >"$WORK/m/nachher.roh" 2>"$WORK/m/nachher.err" || { head -3 "$WORK/m/nachher.err"; ende "Zurueckgespielte Daten nicht lesbar."; }
  grep -E '^(DATEN|KONTO|STRUKTUR)\|' "$WORK/m/nachher.roh" | sort >"$WORK/m/nachher.txt"
  diff "$q/verzeichnis.txt" "$WORK/m/nachher.txt" | grep '^[<>]' >"$WORK/m/diff.txt"
  ABW_DATEN=$(grep -cE '^[<>] (DATEN|KONTO)' "$WORK/m/diff.txt"); ABW_STRUKTUR=$(grep -cE '^[<>] STRUKTUR' "$WORK/m/diff.txt")
  if [ "$ABW_DATEN$ABW_STRUKTUR" != 00 ]; then sag "   Abweichungen (Namen, keine Inhalte), Meldungen beim Zurueckspielen: $n"; sed -E 's/^([<>]) KONTO\|[^|]*/\1 KONTO|…/' "$WORK/m/diff.txt" | cut -d'|' -f1-4 | head -15; grep 'error:' "$WORK/m/restore.log" | cut -c1-200 | head -8; fi
  "$BIN/pg_ctl" -D "$PGD" -m fast -w stop >/dev/null 2>&1; PGD=""
  zu "$WORK/m"; rm -f "$WORK/w.sparseimage"; rmdir "$WORK/m" "$WORK" 2>/dev/null; WORK=""; rm -rf "$SOCK"; SOCK=""
  [ "$ABW_DATEN" = 0 ] && [ "$ABW_STRUKTUR" = 0 ]
}

bericht() {  # $1 = geoeffnete Sicherung
  local v="$1/verzeichnis.txt" k m i=0
  sag "   Tabellen: $(grep -c '^DATEN|' "$v") · Zeilen: $(grep '^DATEN|' "$v" | awk -F'|' '{s+=$3} END{print s+0}')"
  sag "   Struktur: $(grep '^STRUKTUR|' "$v" | cut -d'|' -f2 | sort | uniq -c | awk '{printf "%s%s %s", (NR>1?" · ":""), $1, $2}')"
  while IFS='|' read -r k m; do i=$((i+1)); sag "   Konto $i ($m): $(grep "^KONTO|$k|" "$v" | awk -F'|' '{s+=$4;n++} END{printf "%d Zeilen in %d Tabellen", s, n}')"; done <"$1/konten.txt"
  KONTEN=$i
}

# --- Live-Sitzung: eine Transaktion, nur lesend, ein gemeinsamer Schnappschuss ----------------------------------
live_start() {
  FIFO="$1/.fifo"; AUS="$1/.aus"; ERR="$1/.err"; rm -f "$FIFO"; mkfifo "$FIFO"; : >"$AUS"
  "$BIN/psql" -XqAt -v ON_ERROR_STOP=1 -h "$DBHOST" -p "$DBPORT" -U "$DBUSER" -d "$DBNAME" <"$FIFO" >"$AUS" 2>"$ERR" & LIVEPID=$!
  exec 7>"$FIFO"; rm -f "$FIFO"
}
live() {  # schickt SQL und wartet auf das Ende; Ergebnis in $2
  local marke="FERTIG-$RANDOM$RANDOM" ab; ab=$(wc -l <"$AUS"); printf '%s\n' "$1" >&7 2>/dev/null; printf '\\echo %s\n' "$marke" >&7 2>/dev/null
  while ! tail -n 1 "$AUS" | grep -q "^$marke$"; do kill -0 "$LIVEPID" 2>/dev/null || return 1; sleep 0.2; done
  tail -n +"$((ab+1))" "$AUS" | grep -v "^$marke$" >"$2"; return 0
}

verbinden() {
  local i neu=""; export PGPASSWORD; PGPASSWORD="$(kb_lesen orvia-datenbank)"
  for i in 1 2 3; do
    if [ -z "$PGPASSWORD" ]; then
      sag ""; sag "Datenbank-Passwort von Supabase eingeben (Eingabe bleibt unsichtbar, landet nur im Schluesselbund dieses Macs)."
      printf 'Passwort: '; read -rs PGPASSWORD </dev/tty; echo; neu=1
    fi
    "$BIN/psql" -XqAt -w -h "$DBHOST" -p "$DBPORT" -U "$DBUSER" -d "$DBNAME" -c 'select 1' >/dev/null 2>"$ORT/.verbindung" && { rm -f "$ORT/.verbindung"; [ -n "$neu" ] && { kb_schreiben orvia-datenbank "$PGPASSWORD" || sag "ℹ️  Passwort liess sich nicht im Schluesselbund ablegen; es wird beim naechsten Mal wieder gefragt."; }; return 0; }
    grep -qiE 'password|authentication' "$ORT/.verbindung" || { head -2 "$ORT/.verbindung"; rm -f "$ORT/.verbindung"; ende "Keine Verbindung zur Datenbank."; }
    sag "   Passwort nicht angenommen."; PGPASSWORD=""
  done
  rm -f "$ORT/.verbindung"; ende "Abgebrochen, damit Supabase den Zugang nicht sperrt. Passwort unbekannt? Dann nichts weiter tun und Claude fragen."
}

# Profilbilder liegen nicht in der Datenbank, sondern im Dateispeicher. Zugang ueber die angemeldete Supabase-CLI.
bilder() {  # $1 = Ziel
  local soll ist=0 b n g key cli
  soll=$(wc -l <"$1/dateien.txt" | tr -d ' '); BILDER="0 von $soll"; [ "$soll" = 0 ] && { BILDER="keine vorhanden"; return 0; }
  if command -v supabase >/dev/null 2>&1; then cli=supabase; elif command -v npx >/dev/null 2>&1; then cli="npx --yes supabase"; else return 1; fi
  key_holen() { $cli projects api-keys --project-ref "$REF" -o json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const a=JSON.parse(s.slice(s.indexOf("[")));const k=a.find(x=>x.name==="service_role")||a.find(x=>x.type==="secret");process.stdout.write(k&&k.api_key&&!/[*·]/.test(k.api_key)?k.api_key:"")}catch(e){}})'; }
  key="$(key_holen)"
  if [ -z "$key" ]; then sag "   Fuer die Dateien (z. B. Profilbilder) fehlt die Anmeldung der Supabase-CLI."; frage "   Jetzt im Browser anmelden?" && $cli login </dev/tty && key="$(key_holen)"; fi
  [ -n "$key" ] || return 1
  while IFS='|' read -r b n g; do
    local pfad; pfad="$(node -e 'process.stdout.write(process.argv[1].split("/").map(encodeURIComponent).join("/"))' "$n")"
    case "/$b/$n/" in */../*) continue;; esac; mkdir -p "$1/dateien/$b/$(dirname "$n")"
    printf 'header = "apikey: %s"\nheader = "Authorization: Bearer %s"\n' "$key" "$key" | curl -sf --max-time 60 -K - -o "$1/dateien/$b/$n" "https://$REF.supabase.co/storage/v1/object/$b/$pfad" && { [ -z "$g" ] || [ "$(wc -c <"$1/dateien/$b/$n" | tr -d ' ')" = "$g" ]; } && ist=$((ist+1))
  done <"$1/dateien.txt"
  key=""; BILDER="$ist von $soll"; [ "$ist" = "$soll" ]
}

anleitung() { cat >"$1/WIEDERHERSTELLEN.txt" <<TXT
ORVIA-Datensicherung vom $ZEIT (Projekt $REF)

INHALT
  datenbank.dump     gesamte Datenbank (Struktur und Daten, auch Anmeldekonten), PostgreSQL-Archiv
  rollen.sql         Datenbankrollen ohne Passwoerter
  verzeichnis.txt    Zeilenzahl und Pruefsumme je Tabelle, Struktur je Objekt
  dateien/           Profilbilder und andere Dateien
  ausgelassen.txt    Tabellen der Plattform, die Supabase nicht zum Lesen freigibt

NICHT ENTHALTEN (kann eine Datenbanksicherung nicht leisten)
  Einstellungen im Supabase-Dashboard (Anmeldung, E-Mail-Versand), Server-Funktionen (liegen im Projektordner),
  Schluessel des Garmin-Workers auf Railway. Ohne dessen TOKEN_ENCRYPTION_KEY muessen Garmin-Konten neu verbunden werden.

EINZELNE DATEN ZURUECKHOLEN (haeufigster Fall)
  Nie direkt in die laufende Datenbank zurueckspielen. Zuerst ansehen:
    pg_restore -l datenbank.dump                                        Inhaltsliste
    pg_restore -a -n public -t TABELLE -f tabelle.sql datenbank.dump    Daten einer Tabelle als SQL

ALLES IN EIN NEUES, LEERES SUPABASE-PROJEKT
  1. Neues Projekt anlegen, Erweiterungen aus erweiterungen.txt aktivieren.
  2. Konten:       pg_restore -a --disable-triggers -n auth -t users -t identities  -d "ZIEL" datenbank.dump
  3. Struktur:     pg_restore -s -n public --no-owner                               -d "ZIEL" datenbank.dump
  4. Daten:        pg_restore -a -n public --disable-triggers                       -d "ZIEL" datenbank.dump
  5. Ausloeser auf auth.users und Regeln auf storage.objects: pg_restore -s -n auth -n storage -f regeln.sql datenbank.dump,
     daraus nur die eigenen Teile uebernehmen. Speicherbereich avatars anlegen, Dateien hochladen.
  6. Neue Adresse und Schluessel in App, Worker und Server-Funktionen eintragen.
  Supabase erlaubt --disable-triggers nicht in jedem Fall. Alternative: Daten als SQL ausgeben und in einer Sitzung
  nach  SET session_replication_role = replica;  einspielen.
  Getestet ist das Zurueckspielen in ein leeres PostgreSQL 17, nicht in ein neues Supabase-Projekt.
TXT
}

sichern() {
  sag "ORVIA-Datensicherung $ZEIT"; sag "1/5 Werkzeuge und Zugang"; werkzeuge; sag "   $("$BIN/pg_dump" --version)"; verbinden; sag "   Verbindung steht."; backup_passwort
  NEU="$ORT/unfertig-$ZEIT.sparseimage"; OFFEN="$ORT/.offen-$$"
  abbild "$NEU" "ORVIA $ZEIT" && auf "$NEU" "$OFFEN" || ende "Verschluesseltes Abbild liess sich nicht anlegen."
  local Z="$OFFEN"; ERG="$Z"
  sag "2/5 Datenbank lesen (nur lesend)"
  live_start "$Z"; live "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout=0; SET LOCAL idle_in_transaction_session_timeout=0; SELECT pg_export_snapshot();" "$Z/.snap" || { head -3 "$Z/.err"; ende "Schnappschuss nicht moeglich."; }
  local snap; snap="$(tr -d '[:space:]' <"$Z/.snap")"; [ -n "$snap" ] || ende "Schnappschuss fehlt."
  hol() { live "$1" "$Z/$2" || { head -3 "$ERR"; ende "Abfrage gescheitert ($2)."; }; }
  hol "select rolname from pg_roles where rolname !~ '^pg_' and rolname<>'postgres' order by 1;" rollen.txt
  hol "select nspname from pg_namespace n where nspname !~ '^pg_' and nspname not in ('information_schema',$PLATTFORM) and has_schema_privilege(oid,'USAGE') order by 1;" schemata.txt
  hol "select extname||'|'||nspname from pg_extension e join pg_namespace n on n.oid=extnamespace where extname<>'plpgsql' order by 1;" erweiterungen.txt
  hol "select format('%I.%I',nspname,relname) from pg_class c join pg_namespace n on n.oid=relnamespace where relkind in ('r','p','S','m','v') and nspname !~ '^pg_' and nspname<>'information_schema' and not (has_schema_privilege(n.oid,'USAGE') and has_table_privilege(c.oid,'SELECT')) order by 1;" ausgelassen.txt
  hol "select id||'|'||coalesce(left(email,1)||'***@'||left(split_part(email,'@',2),1)||'***','ohne E-Mail') from auth.users order by created_at;" konten.txt
  hol "select bucket_id||'|'||name||'|'||coalesce(metadata->>'size','') from storage.objects where name not like '%.emptyFolderPlaceholder' order by 1;" dateien.txt
  # Eigene Daten muessen ganz lesbar sein, sonst gibt es keine Sicherung.
  if grep -E '^"?(public|auth|storage)"?\.' "$Z/ausgelassen.txt" | grep -q .; then grep -E '^"?(public|auth|storage)"?\.' "$Z/ausgelassen.txt"; ende "Diese Tabellen sind nicht lesbar. Abbruch statt lueckenhafter Sicherung."; fi
  local aus=(); while IFS= read -r t; do aus+=(--exclude-table "$t"); done <"$Z/ausgelassen.txt"
  local ziel=(-w -h "$DBHOST" -p "$DBPORT" -U "$DBUSER" -d "$DBNAME" --snapshot="$snap" --lock-wait-timeout=20000 -Fc -Z 6)
  UMFANG="gesamte Datenbank"
  if ! "$BIN/pg_dump" "${ziel[@]}" ${aus[@]+"${aus[@]}"} -f "$Z/datenbank.dump" 2>"$Z/dump-meldungen.txt"; then
    UMFANG="alle ORVIA-Daten und Konten, ohne interne Tabellen von Supabase"; local kern=(); while IFS= read -r t; do kern+=(-n "$t"); done <"$Z/schemata.txt"
    "$BIN/pg_dump" "${ziel[@]}" "${kern[@]}" -f "$Z/datenbank.dump" 2>>"$Z/dump-meldungen.txt" || { tail -3 "$Z/dump-meldungen.txt"; ende "pg_dump gescheitert."; }
  fi
  hol "$(verzeichnis_sql)" .roh
  live "COMMIT;" "$Z/.nix"; exec 7>&-; wait "$LIVEPID" 2>/dev/null; LIVEPID=""
  grep -E '^(DATEN|KONTO|STRUKTUR)\|' "$Z/.roh" | sort >"$Z/verzeichnis.txt"; rm -f "$Z/.roh" "$Z/.snap" "$Z/.nix" "$Z/.aus" "$Z/.err"
  "$BIN/pg_dumpall" -w -h "$DBHOST" -p "$DBPORT" -U "$DBUSER" -l "$DBNAME" --roles-only --no-role-passwords >"$Z/rollen.sql" 2>>"$Z/dump-meldungen.txt" || sag "   ℹ️  Rollenliste nur als Namen gesichert."
  [ -s "$Z/ausgelassen.txt" ] && sag "   Nicht lesbar und ausgelassen (nur Supabase-intern): $(tr '\n' ' ' <"$Z/ausgelassen.txt" | cut -c1-200)"
  sag "   Umfang: $UMFANG · $(du -h "$Z/datenbank.dump" | cut -f1 | tr -d ' ')"
  sag "3/5 Dateien"; local bild=1; bilder "$Z" || bild=""; sag "   Gesichert: $BILDER"
  unset PGPASSWORD
  sag "4/5 Wiederherstellungsprobe (nur lokal auf diesem Mac)"
  local gut=""; probe "$Z" && gut=1; bericht "$Z"; anleitung "$Z"
  (cd "$Z" && find . -type f ! -name 'PRUEFSUMMEN.txt' ! -path './.*' -print0 | xargs -0 shasum -a 256 >PRUEFSUMMEN.txt)
  zu "$OFFEN"; sag "5/5 Sicherung schliessen, neu oeffnen und Pruefsummen vergleichen"
  auf "$NEU" "$OFFEN" -readonly || ende "Sicherung laesst sich nicht wieder oeffnen."
  (cd "$OFFEN" && shasum -a 256 -c PRUEFSUMMEN.txt >/dev/null 2>&1) || gut=""; zu "$OFFEN"; rmdir "$OFFEN" 2>/dev/null; OFFEN=""
  [ "$ABW_DATEN" = 0 ] && [ "$ABW_STRUKTUR" != 0 ] && sag "   Alle Daten stimmen ueberein, $ABW_STRUKTUR Angaben zur Struktur weichen ab."
  [ -n "$gut" ] || ende "Die Probe hat Abweichungen gefunden. Bitte diese Ausgabe an Claude schicken und noch nichts ausliefern."
  [ "$KONTEN" -ge 2 ] || ende "Nur $KONTEN Konto gefunden, erwartet sind mindestens zwei."
  FERTIG="$ORT/orvia-$ZEIT$([ -n "$bild" ] || printf -- '-ohne-dateien').sparseimage"; mv "$NEU" "$FERTIG"; chmod 400 "$FERTIG"
  sag ""; sag "✅ Datenbank vollstaendig gesichert und erfolgreich zurueckgespielt: jede Zeile und jede Struktur stimmt ueberein."
  [ -n "$bild" ] || sag "⚠️  Dateien unvollstaendig ($BILDER). Die Datenbank ist davon nicht betroffen."
  sag "   $FERTIG ($(du -h "$FERTIG" | cut -f1 | tr -d ' '))"; sag "   An der Datenbank wurde nichts geaendert."
}

liste() { ls -lh "$ORT"/orvia-*.sparseimage 2>/dev/null | awk '{print $5, $NF}' || true; ls "$ORT"/orvia-*.sparseimage >/dev/null 2>&1 || sag "Noch keine Sicherung."; }

pruefen() {
  local f; f="$(ls -t "$ORT"/orvia-*.sparseimage 2>/dev/null | head -1)"; [ -n "$f" ] || ende "Noch keine Sicherung."
  sag "Pruefe $f"; werkzeuge; backup_passwort; OFFEN="$ORT/.offen-$$"; auf "$f" "$OFFEN" -readonly || ende "Laesst sich nicht oeffnen."
  (cd "$OFFEN" && shasum -a 256 -c PRUEFSUMMEN.txt >/dev/null 2>&1) || ende "Pruefsummen stimmen nicht."
  ERG=/nirgends; probe "$OFFEN" || ende "Die Probe hat Abweichungen gefunden."; bericht "$OFFEN"; sag "✅ Sicherung ist lesbar und vollstaendig wiederherstellbar."
}

# Liest nur die Sicherung. Adressen gekuerzt, keine Gesundheitsdaten in der Ausgabe.
konten() {
  local f t; f="$(ls -t "$ORT"/orvia-*.sparseimage 2>/dev/null | head -1)"; [ -n "$f" ] || ende "Noch keine Sicherung."
  werkzeuge; backup_passwort; OFFEN="$ORT/.offen-$$"; auf "$f" "$OFFEN" -readonly || ende "Laesst sich nicht oeffnen."
  sag "Konten laut $(basename "$f")"
  { "$BIN/pg_restore" -a -n auth -t users -f - "$OFFEN/datenbank.dump"; for t in profiles data_providers daily_checkins activities; do "$BIN/pg_restore" -a -n public -t "$t" -f - "$OFFEN/datenbank.dump"; done; } 2>/dev/null | node -e '
const rl = require("readline").createInterface({ input: process.stdin }), U = {}; let T = null, C = [];
const day = v => v ? v.slice(0, 10) : "nie", max = (a, b) => !a || (b && b > a) ? b : a;
const get = id => U[id] = U[id] || { id, akt: 0, uhr: 0, hand: 0, ci: 0 };
rl.on("line", l => {
  if (!T) { const m = /^COPY (\S+) \((.*)\) FROM stdin;$/.exec(l); if (m) { T = m[1]; C = m[2].split(", ").map(x => x.replace(/"/g, "")); } return; }
  if (l === "\\.") { T = null; return; }
  const p = l.split("\t"), r = {}; C.forEach((c, i) => { r[c] = p[i] === "\\N" ? null : p[i]; });
  if (T === "auth.users") Object.assign(get(r.id), { da: 1, mail: r.email, an: r.created_at, ok: r.email_confirmed_at, login: r.last_sign_in_at, anonym: r.is_anonymous === "t", gesperrt: r.banned_until });
  else if (r.user_id) { const u = get(r.user_id);
    if (T === "public.profiles") { u.rolle = r.role; u.aktiv = r.is_active === "t"; }
    if (T === "public.data_providers") u.garmin = r.connection_status || r.status || "eingetragen";
    if (T === "public.daily_checkins") { u.ci++; u.letzte = max(u.letzte, r.local_date || r.date || r.checkin_date); }
    if (T === "public.activities") { u.akt++; if (r.source === "manual") u.hand++; else u.uhr++; u.letzte = max(u.letzte, r.started_at); } }
});
rl.on("close", () => {
  const L = Object.values(U).filter(u => u.da).sort((a, b) => a.an < b.an ? -1 : 1), basis = m => m ? m.toLowerCase().replace(/\+[^@]*/, "") : null, n = {};
  L.forEach(u => { const b = basis(u.mail); if (b) n[b] = (n[b] || 0) + 1; });
  L.forEach((u, i) => {
    const m = u.mail || "", at = m.indexOf("@"), plus = /\+([^@]*)@/.exec(m), kurz = m ? m.slice(0, 3) + "***" + (plus ? "+" + plus[1] : "") + m.slice(at) : "ohne E-Mail";
    const tech = !m || u.anonym || /(\.(invalid|example|test|local)|@example\.)/.test(m + " ") , nutzt = u.akt + u.ci >= 5, tage = u.letzte ? Math.round((Date.now() - Date.parse(u.letzte.slice(0, 10))) / 864e5) : null;
    const art = tech ? "technisch (vermutet)" : plus || n[basis(m)] > 1 ? "Testkonto (vermutet): Adresse mehrfach oder mit Zusatz" : !u.ok ? "nie bestaetigt: vermutlich Registrierungstest" : nutzt && tage <= 60 ? "echter Nutzer (vermutet)" : nutzt ? "frueher genutzt, jetzt still: unklar" : "kaum Daten: vermutlich Testkonto";
    console.log(`\n${i + 1}. ${kurz} → ${art}\n   angelegt ${day(u.an)} · bestaetigt ${u.ok ? day(u.ok) : "nein"} · letzte Anmeldung ${day(u.login)}\n   Rolle ${u.rolle || "keine"}${u.rolle && !u.aktiv ? " (gesperrt)" : ""} · Garmin ${u.garmin || "nein"} · Aktivitaeten ${u.akt} (Uhr ${u.uhr}, Hand ${u.hand}) · Check-ins ${u.ci} · zuletzt ${day(u.letzte)}`);
  });
  const ohne = Object.values(U).filter(u => !u.da).length; console.log(`\n${L.length} Konten${ohne ? `, dazu Daten von ${ohne} nicht mehr vorhandenen Konten` : ""}. Einordnung automatisch vermutet, es wurde nichts geaendert.`);
});'
}

mkdir -p "$ORT" || ende "Ordner $ORT nicht anlegbar."; chmod 700 "$ORT"; ORT="$(cd "$ORT" && pwd -P)"
case "$ORT/" in "$REPO"/*) ende "Der Ablageort liegt im Git-Projekt. Abbruch.";; esac
case "${1:-}" in --liste) liste; exit 0;; ""|--pruefen|--konten) ;; *) ende "Unbekannt: $1";; esac
for w in hdiutil security xxd shasum pbcopy curl node; do command -v "$w" >/dev/null 2>&1 || ende "$w fehlt (das Skript laeuft nur auf macOS)."; done
trap aufraeumen EXIT; trap 'exit 130' INT TERM HUP; trap '' PIPE
command -v caffeinate >/dev/null 2>&1 && caffeinate -i -w $$ &
case "${1:-}" in --pruefen) pruefen;; --konten) konten;; *) sichern;; esac
