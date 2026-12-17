"""Worker-Konfiguration aus Umgebungsvariablen.

Fail-fast bei fehlenden Pflicht-Variablen, aber import-safe: das Modul liest
die Umgebung erst, wenn `Settings.from_env()` / `get_settings()` aufgerufen
wird — Tests können `Settings` direkt mit Werten konstruieren.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field

REQUIRED_VARS = (
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "TOKEN_ENCRYPTION_KEY",
)


class ConfigError(RuntimeError):
    """Fehlende oder ungültige Worker-Konfiguration."""


def _int_env(env: dict, name: str, default: int) -> int:
    raw = (env.get(name) or "").strip()
    if not raw:
        return default
    try:
        return int(raw)
    except ValueError as e:
        raise ConfigError(f"{name} muss eine Ganzzahl sein, nicht {raw!r}") from e


def _bool_env(env: dict, name: str) -> bool:
    """Nur ausdrueckliche Zustimmung zaehlt. Alles andere ist False."""
    return (env.get(name) or "").strip().lower() in ("1", "true", "yes", "on")


def _mode_env(env: dict, name: str) -> str:
    """'dry' → nur zaehlen; ausdrueckliche Zustimmung → 'apply'; alles andere → 'off'."""
    raw = (env.get(name) or "").strip().lower()
    if raw in ("dry", "dry-run", "dryrun"):
        return "dry"
    if raw in ("1", "true", "yes", "on", "apply"):
        return "apply"
    return "off"


def _parse_legacy_keys(raw: str) -> dict[int, str]:
    """Parst "1:key,2:key" zu {1: key, 2: key}."""
    out: dict[int, str] = {}
    for part in (raw or "").split(","):
        part = part.strip()
        if not part:
            continue
        version_str, _, key = part.partition(":")
        try:
            version = int(version_str)
        except ValueError as e:
            raise ConfigError(
                "TOKEN_ENCRYPTION_LEGACY_KEYS: Format 'version:key,version:key'"
            ) from e
        if not key:
            raise ConfigError("TOKEN_ENCRYPTION_LEGACY_KEYS: leerer Key")
        out[version] = key
    return out


def _origins_env(raw: str) -> tuple[str, ...]:
    """ALLOWED_ORIGINS -> genaue Origins (Schema + Host + Port), wie der Browser sie sendet.

    v8-480.1: Die Live-App wurde abgewiesen, obwohl die Freigabe gesetzt war. Ein Eintrag mit
    Schraegstrich, Pfad, Anfuehrungszeichen oder Grossbuchstaben trifft nie. Hier wird nur die
    SCHREIBWEISE bereinigt, keine Adresse ergaenzt. '*' und Eintraege ohne http(s) werden verworfen.
    """
    from urllib.parse import urlsplit

    out: list[str] = []
    for part in raw.split(","):
        u = urlsplit(part.strip().strip("\"'").strip())
        try:
            port = u.port
        except ValueError:
            continue
        if u.scheme.lower() not in ("http", "https") or not u.hostname or "*" in u.hostname:
            continue
        o = f"{u.scheme.lower()}://{u.hostname}" + (f":{port}" if port and port != {"http": 80, "https": 443}[u.scheme.lower()] else "")
        if o not in out:
            out.append(o)
    return tuple(out)


@dataclass(frozen=True)
class Settings:
    supabase_url: str
    supabase_service_role_key: str
    token_encryption_key: str
    token_encryption_key_version: int = 1
    token_encryption_legacy_keys: dict[int, str] = field(default_factory=dict)
    sync_interval_minutes: int = 30
    sync_backfill_days: int = 30
    default_timezone: str = "Europe/Vienna"
    allowed_origins: tuple[str, ...] = ()
    port: int = 8000
    log_level: str = "INFO"
    # K5 (Kraftplan v2): schaltet den Geraetetestmodus fuer POST /workout/push
    # frei. Standard AUS. Ein Client-Flag allein darf ihn nicht oeffnen —
    # solange die Sport- und reps-IDs unbelegt sind (Gate G1), ist der
    # produktive Pfad ohnehin gesperrt.
    strength_push_device_test: bool = False
    # v8-447 · Details-Nachladen: hoechstens so viele Aktivitaeten je Sync-Lauf (jede ist
    # ein Garmin-Abruf; mit Zusatzabrufen entsprechend mehr).
    detail_backfill_limit: int = 10
    # Zusatzabrufe je Aktivitaet, kommagetrennt aus: activity, splits, typed_splits,
    # hr_zones, power_zones, exercise_sets. Standard LEER = aus (Antwortformen unbelegt).
    detail_extras: tuple[str, ...] = ()
    # v8-452.1 · Zusatzabrufe nur fuer diese ORVIA-Sportarten (kommagetrennt, z. B. "swimming"). LEER = alle Sportarten,
    # fuer die ein Abruf sinnvoll ist (Verhalten bis v8-452). Gilt fuer neue Aktivitaeten UND fuer DETAIL_REFETCH_EXTRAS.
    detail_extras_sports: tuple[str, ...] = ()
    # Einmaliger Rueckblick fuer den Herkunftsblock (Garmin-Typ, Ortszeit, Rohfelder) bei
    # bereits importierten Aktivitaeten: so viele Tage zurueck wird die LISTE gelesen
    # (ein Abruf, keine Einzelabrufe). 0 = nur das normale Sync-Fenster.
    activity_provenance_backfill_days: int = 0
    # v8-447.1 · Wie viele Messzeilen Garmin je Aktivitaet hoechstens liefern soll
    # (maxChartSize der Detailabfrage). 0 = Standard der Bibliothek (2000). Im echten
    # Mitschnitt kamen damit 1855 von 5527 aufgezeichneten Zeilen an — zu grob fuer
    # Leistungs-Bestwerte unter 30 Sekunden. Ob Garmin einen hoeheren Wert bedient, ist nicht
    # belegt; es laesst sich an metrics.garmin.stream_rows / stream_total ablesen.
    # Gleicher Abruf, gleiche Anzahl Calls, groessere Antwort. Gedeckelt auf 30 000.
    detail_maxchart: int = 0
    # v8-447.1 · Aktivitaeten, die schon auf dem aktuellen Details-Vertrag stehen, aber mit
    # kleinerem maxChartSize geladen wurden, gezielt EINMAL neu laden (Bestwerte, Kennwerte und
    # Bedeutungspruefung aus der vollstaendigen Antwort). Nur zusammen mit DETAIL_MAXCHART > 0.
    # Gleiche Grenzen wie das Nachladen: DETAIL_BACKFILL_LIMIT je Lauf, Abbruch bei 429.
    # Standard AUS — ein Deploy loest damit keinen Abruf aus.
    detail_refetch_resolution: bool = False
    # v8-447.3 · Metadaten-Backfill der Garmin-Herkunft (Typ, UTC- und Ortszeit, Rohfelder) aus der
    # Aktivitaets-LISTE — keine Detailabrufe, keine Messreihen. 'off' (Standard) | 'dry' (nur zaehlen,
    # nichts schreiben; Ergebnis im Sync-Protokoll) | 'apply'. Nur Zeilen mit Status 'partial';
    # hoechstens provenance.MAX_WINDOWS_PER_RUN Listenabrufe je Lauf; Abbruch bei 401/429.
    provenance_backfill: str = "off"
    # v8-447.3 · Aktivitaeten auf Vertrag 3, deren Bedeutungspruefung fehlt, weil beim Laden der
    # Details die Rohfelder des Listeneintrags noch nicht in der Zeile standen (metrics.ext.fields),
    # EINMAL neu laden. Erst NACH dem Metadaten-Backfill sinnvoll. Standard AUS.
    detail_refetch_semantics: bool = False
    # v8-449.1 · Laufen/Gehen/Wandern auf Vertrag 3, deren Bestwerte noch keine AKTIVE Zeit (Timer-Achse,
    # best_efforts.distance_active) tragen, EINMAL neu laden. Gleiche Grenzen wie das Nachladen. Standard AUS.
    detail_refetch_active: bool = False
    # v8-452 · Aktivitaeten auf Vertrag 3, fuer die ein EINGESCHALTETER Zusatzabruf (DETAIL_EXTRAS, z. B. Runden/Bahnen
    # beim Beckenschwimmen) noch nie lief — die Zusatzabrufe laufen nur zusammen mit dem Laden der Details. EINMAL neu
    # laden; danach steht der Befund an der Zeile (ext.extras: ok / empty / failed), kein Endlosabruf. Standard AUS.
    detail_refetch_extras: bool = False

    @classmethod
    def from_env(cls, env: dict | None = None) -> "Settings":
        env = dict(os.environ) if env is None else env
        missing = [name for name in REQUIRED_VARS if not (env.get(name) or "").strip()]
        if missing:
            # Fail-fast, aber ohne Werte zu loggen (Secrets).
            raise ConfigError(
                "Fehlende Pflicht-Umgebungsvariablen: " + ", ".join(missing)
            )
        origins = _origins_env(env.get("ALLOWED_ORIGINS") or "")
        return cls(
            supabase_url=env["SUPABASE_URL"].strip().rstrip("/"),
            supabase_service_role_key=env["SUPABASE_SERVICE_ROLE_KEY"].strip(),
            token_encryption_key=env["TOKEN_ENCRYPTION_KEY"].strip(),
            token_encryption_key_version=_int_env(
                env, "TOKEN_ENCRYPTION_KEY_VERSION", 1
            ),
            token_encryption_legacy_keys=_parse_legacy_keys(
                env.get("TOKEN_ENCRYPTION_LEGACY_KEYS", "")
            ),
            sync_interval_minutes=_int_env(env, "SYNC_INTERVAL_MINUTES", 30),
            sync_backfill_days=_int_env(env, "SYNC_BACKFILL_DAYS", 30),
            default_timezone=(env.get("DEFAULT_TIMEZONE") or "Europe/Vienna").strip(),
            allowed_origins=origins,
            port=_int_env(env, "PORT", 8000),
            log_level=(env.get("LOG_LEVEL") or "INFO").strip().upper(),
            strength_push_device_test=_bool_env(env, "STRENGTH_PUSH_DEVICE_TEST"),
            detail_backfill_limit=max(1, _int_env(env, "DETAIL_BACKFILL_LIMIT", 10)),
            detail_extras=tuple(
                e.strip().lower() for e in (env.get("DETAIL_EXTRAS") or "").split(",") if e.strip()
            ),
            detail_extras_sports=tuple(
                e.strip().lower() for e in (env.get("DETAIL_EXTRAS_SPORTS") or "").split(",") if e.strip()
            ),
            activity_provenance_backfill_days=max(0, _int_env(env, "ACTIVITY_PROVENANCE_BACKFILL_DAYS", 0)),
            detail_maxchart=min(30000, max(0, _int_env(env, "DETAIL_MAXCHART", 0))),
            detail_refetch_resolution=_bool_env(env, "DETAIL_REFETCH_RESOLUTION"),
            provenance_backfill=_mode_env(env, "PROVENANCE_BACKFILL"),
            detail_refetch_semantics=_bool_env(env, "DETAIL_REFETCH_SEMANTICS"),
            detail_refetch_active=_bool_env(env, "DETAIL_REFETCH_ACTIVE"),
            detail_refetch_extras=_bool_env(env, "DETAIL_REFETCH_EXTRAS"),
        )


_settings: Settings | None = None


def get_settings() -> Settings:
    """Lazy Singleton — liest die Umgebung beim ersten Zugriff (fail-fast)."""
    global _settings
    if _settings is None:
        _settings = Settings.from_env()
    return _settings
