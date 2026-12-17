"""Sync-Orchestrator (Design §6): ein Lauf pro Nutzer.

Pipeline: Tokens laden -> Provider -> Geräte -> Tagesmetriken (Zeitfenster
laut _target_dates: seit dem letzten Erfolg, beim Erstsync Backfill) ->
normalisieren -> validieren -> idempotent upserten -> Aktivitäten ->
Capabilities -> data_providers-Status.

Fehler je Teilschritt sind isoliert: ein fehlgeschlagener Abruf bricht nicht
den ganzen Sync; am Ende steht ein ehrlicher Status (last_error_code gesetzt,
last_successful_sync_at nur bei fehlerfreiem Lauf).
"""

from __future__ import annotations

import asyncio
import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from .activity_link import LINKABLE_SPORTS, autolink_recording, retry_recent_links
from .capabilities import derive_capability
from .providers.base import (
    AuthError,
    NormalizedActivity,
    NormalizedDevice,
    NormalizedMetric,
    ProviderError,
)
from .validation import validate_metric

logger = logging.getLogger("orvia.sync")

PROVIDER_TYPE = "garmin_unofficial"

# Metriken der Waage werden dem smart_scale-Gerät zugeordnet, alles andere
# der primären Uhr (device_hint aus der Normalisierung).
_SCALE_HINT = "smart_scale"


class _SkipSeries(Exception):
    """Intern: die Tagesserien in diesem Lauf auslassen (Sitzung ungueltig / Garmin bremst)."""


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _zone(tz_name: str, fallback_tz: str):
    for name in (tz_name, fallback_tz, "UTC"):
        try:
            return ZoneInfo(name)
        except Exception:
            continue
    return timezone.utc


def _user_today(tz_name: str, fallback_tz: str) -> Any:
    return datetime.now(_zone(tz_name, fallback_tz)).date()


def _local_date(value: Any, tz_name: str, fallback_tz: str):
    """ISO-Zeitstempel -> Kalendertag in der Nutzer-Zeitzone. None, wenn unparsebar."""
    try:
        ts = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except (TypeError, ValueError):
        return None
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return ts.astimezone(_zone(tz_name, fallback_tz)).date()


def _target_dates(today, last_successful_sync_at, *, tz_name: str,
                  fallback_tz: str, backfill_days: int) -> list:
    """Zieltage eines Laufs, aeltester zuerst.

    Erstsync (noch kein Erfolg): heute plus `backfill_days` zurueck.

    Folge-Sync: von einem Tag VOR dem letzten Erfolg bis heute. Das vorher feste
    Fenster "heute + gestern" war ein stiller Datenverlust: stand der Worker
    laenger still (abgelaufener Hoster-Trial am 18.08.2026, von Garmin verworfenes
    Token, kaputter Deploy), holte KEIN spaeterer Lauf die dazwischenliegenden
    Tage nach — die Metriken fehlten dauerhaft, und genau darauf rechnet die
    Engine. Im Normalbetrieb aendert sich nichts: laeuft der Sync regelmaessig,
    liegt der letzte Erfolg am heutigen Tag, das Fenster ist weiterhin genau
    [gestern, heute] = 2 Abfragetage, also keine zusaetzliche Garmin-Last. Der
    eine Tag Vorlauf deckt spaet ankommende Schlaf- und Waagendaten.

    Gedeckelt auf `backfill_days`, damit ein monatelanger Ausfall nicht in einen
    unbegrenzten Abruf laeuft (Rate-Limits).
    """
    cap = max(1, int(backfill_days or 0))
    if not last_successful_sync_at:
        return [today - timedelta(days=i) for i in range(cap, -1, -1)]
    last_date = _local_date(last_successful_sync_at, tz_name, fallback_tz)
    if last_date is None:
        span = 1                                    # unparsebar: wie bisher konservativ
    else:
        span = (today - last_date).days + 1         # ein Tag Vorlauf
    span = min(max(span, 1), cap)
    return [today - timedelta(days=i) for i in range(span, -1, -1)]


ACTIVITY_LOOKBACK_DAYS = 7


def _activity_window(date_strs: list[str]) -> tuple[str, str]:
    """v8-480: Aktivitaeten eine Woche zurueck, in EINEM Listenabruf.

    Das Tagesfenster (gestern, heute) haengt am letzten Erfolg des Workers. Laedt die Uhr einen Lauf
    erst Tage spaeter hoch oder wird er in Garmin Connect nachtraeglich korrigiert, lag er davor und
    kam nie an.
    """
    end = date.fromisoformat(date_strs[-1])
    start = min(date.fromisoformat(date_strs[0]), end - timedelta(days=ACTIVITY_LOOKBACK_DAYS))
    return start.isoformat(), end.isoformat()


def _utc(value: Any) -> datetime | None:
    try:
        d = datetime.fromisoformat(str(value).strip().replace(" ", "T").replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _correction_patch(row: dict, act: NormalizedActivity) -> dict:
    """Was Garmin seit dem Import geaendert hat; leer = nichts zu schreiben.

    Nur Kennzahlen der Liste. metrics (Verlaeufe, Planverknuepfung, Korrekturen) bleibt unberuehrt. Hat der Nutzer
    in ORVIA selbst korrigiert, gewinnt er. Fehlende Werte loeschen nie vorhandene.
    """
    metrics = row.get("metrics") if isinstance(row.get("metrics"), dict) else {}
    if metrics.get("corrections") or metrics.get("durationCorrection"):
        return {}
    old = row.get("summary") if isinstance(row.get("summary"), dict) else {}

    def same(a: Any, b: Any) -> bool:
        if isinstance(a, (int, float)) and isinstance(b, (int, float)):
            return abs(a - b) <= max(0.5, abs(a) * 0.001)
        return a == b

    changed = {k: v for k, v in (act.summary or {}).items() if v is not None and not same(v, old.get(k))}
    patch: dict[str, Any] = {}
    if changed:
        patch["summary"] = {**old, **changed}
    if act.duration_seconds is not None and not same(round(act.duration_seconds), row.get("duration_seconds")):
        patch["duration_seconds"] = round(act.duration_seconds)
        patch["ended_at"] = _ended_at_from(act)
    new_start, old_start = _utc(act.started_at), _utc(row.get("started_at"))
    if new_start and old_start and abs((new_start - old_start).total_seconds()) >= 60:
        patch["started_at"] = act.started_at
        patch["ended_at"] = _ended_at_from(act)
    return patch


def _ended_at_from(activity: NormalizedActivity) -> str | None:
    """ended_at = started_at + duration, wenn beides vorhanden und parsebar."""
    if not activity.started_at or not activity.duration_seconds:
        return None
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S"):
        try:
            start = datetime.strptime(activity.started_at, fmt)
            end = start + timedelta(seconds=float(activity.duration_seconds))
            return end.strftime(fmt)
        except ValueError:
            continue
    return None


async def sync_user(
    user_id: str,
    *,
    db,
    crypto,
    settings,
    provider_factory,
    today=None,
) -> dict:
    """Ein vollständiger Sync-Lauf. Rückgabe: ehrlicher Ergebnisbericht.

    provider_factory(token_str) -> eingeloggter HealthDataProvider
    (wirft AuthError bei ungültigen Tokens — fail closed, kein Passwort-Fallback).
    """
    result: dict[str, Any] = {"ok": False, "user_id": user_id, "steps": {}, "errors": []}

    # -- 1) Providerzeile + Credentials --------------------------------------
    prov_rows = await db.select(
        "data_providers", {"user_id": user_id, "provider_type": PROVIDER_TYPE}
    )
    if not prov_rows:
        result["errors"].append("provider_row_missing")
        return result
    prov_row = prov_rows[0]
    provider_id = prov_row.get("id")

    cred_rows = await db.select(
        "provider_credentials",
        {
            "user_id": user_id,
            "provider_type": PROVIDER_TYPE,
            "credential_kind": "session_tokens",
        },
    )
    if not cred_rows:
        await db.update(
            "data_providers",
            {"user_id": user_id, "provider_type": PROVIDER_TYPE},
            {
                "connection_status": "reauth_required",
                "reauthentication_required": True,
                "last_error_code": "TOKENS_MISSING",
                "last_sync_at": _now_iso(),
            },
        )
        result["errors"].append("tokens_missing")
        return result

    try:
        token_str = crypto.decrypt_str(
            cred_rows[0]["encrypted_payload"], cred_rows[0].get("key_version", 1)
        )
        provider = await asyncio.to_thread(provider_factory, token_str)
    except (AuthError, Exception) as e:
        code = getattr(e, "code", "TOKEN_DECRYPT_FAILED")
        await db.update(
            "data_providers",
            {"user_id": user_id, "provider_type": PROVIDER_TYPE},
            {
                "connection_status": "reauth_required",
                "reauthentication_required": True,
                "last_error_code": code,
                "last_sync_at": _now_iso(),
            },
        )
        result["errors"].append(f"login:{code}")
        return result
    result["steps"]["login"] = "ok"

    # -- 2) Zeitzone & Zieltage ----------------------------------------------
    tz_name = settings.default_timezone
    try:
        profile_rows = await db.select(
            "user_profiles", {"user_id": user_id}, columns="timezone", limit=1
        )
        if profile_rows and profile_rows[0].get("timezone"):
            tz_name = profile_rows[0]["timezone"]
    except Exception:
        result["errors"].append("timezone_lookup_failed")

    today = today or _user_today(tz_name, settings.default_timezone)
    dates = _target_dates(
        today,
        prov_row.get("last_successful_sync_at"),
        tz_name=tz_name,
        fallback_tz=settings.default_timezone,
        backfill_days=settings.sync_backfill_days,
    )
    date_strs = [d.isoformat() for d in dates]
    logger.info("Zieltage: %s (letzter Erfolg: %s)", date_strs,
                prov_row.get("last_successful_sync_at"))

    # -- 3) Geräte ------------------------------------------------------------
    devices: list[NormalizedDevice] = []
    device_rows: list[dict] = []
    try:
        devices = await asyncio.to_thread(provider.get_devices)
        if devices:
            rows = [
                {
                    "user_id": user_id,
                    "provider_id": provider_id,
                    "provider_device_id": d.provider_device_id,
                    "unit_id": d.unit_id,
                    "product_id": d.product_id,
                    "device_name": d.device_name,
                    "model_name": d.model_name,
                    "device_type": d.device_type,
                    "software_version": d.software_version,
                    "is_primary_wearable": d.is_primary_wearable,
                    "is_primary_training_device": d.is_primary_training_device,
                    "is_last_used": d.is_last_used,
                    "last_seen_at": _now_iso(),
                }
                for d in devices
            ]
            device_rows = await db.upsert("connected_devices", rows, returning=True)
        result["steps"]["devices"] = f"ok:{len(devices)}"
    except ProviderError as e:
        result["errors"].append(f"devices:{e.code}")
        result["steps"]["devices"] = "failed"

    device_id_by_provider_device: dict[str, str] = {
        r["provider_device_id"]: r["id"]
        for r in device_rows
        if r.get("id") and r.get("provider_device_id")
    }

    def _device_uuid_for(hint: str | None) -> str | None:
        """device_hint -> connected_devices.id (Waage vs. primäre Uhr)."""
        wanted_scale = hint == _SCALE_HINT
        candidates = [
            d for d in devices
            if (d.device_type == "smart_scale") == wanted_scale
        ]
        if not candidates:
            return None
        primary = sorted(
            candidates,
            key=lambda d: (not d.is_primary_wearable, not d.is_last_used, d.provider_device_id),
        )[0]
        return device_id_by_provider_device.get(primary.provider_device_id)

    # -- 4) Metriken abrufen + normalisieren ---------------------------------
    metrics: list[NormalizedMetric] = []
    # outcome je (Metrik-ID): 'value' > 'error' > 'empty' über alle Tage
    outcome_by_metric: dict[str, str] = {}

    def _record_outcome(metric_ids: list[str], outcome: str) -> None:
        rank = {"empty": 0, "error": 1, "value": 2}
        for mid in metric_ids:
            prev = outcome_by_metric.get(mid, "empty")
            if rank[outcome] > rank[prev]:
                outcome_by_metric[mid] = outcome
            else:
                outcome_by_metric.setdefault(mid, prev)

    fetch_errors = 0
    for d in date_strs:
        for category, metric_ids in provider.daily_category_metrics.items():
            try:
                got = await asyncio.to_thread(provider.get_daily_metrics, category, d)
                metrics.extend(got)
                emitted = {m.metric_type for m in got}
                _record_outcome([m for m in metric_ids if m in emitted], "value")
                _record_outcome([m for m in metric_ids if m not in emitted], "empty")
            except ProviderError as e:
                fetch_errors += 1
                result["errors"].append(f"{category}:{d}:{e.code}")
                _record_outcome(metric_ids, "error")

    today_str = today.isoformat()
    for category, metric_ids in provider.performance_category_metrics.items():
        try:
            got = await asyncio.to_thread(
                provider.get_performance_metrics, category, today_str
            )
            metrics.extend(got)
            emitted = {m.metric_type for m in got}
            _record_outcome([m for m in metric_ids if m in emitted], "value")
            _record_outcome([m for m in metric_ids if m not in emitted], "empty")
        except ProviderError as e:
            fetch_errors += 1
            result["errors"].append(f"{category}:{e.code}")
            _record_outcome(metric_ids, "error")

    result["steps"]["fetch"] = f"metrics:{len(metrics)},fetch_errors:{fetch_errors}"

    # -- 5) Validieren + user_metrics upserten -------------------------------
    metric_rows: list[dict] = []
    anomalies: list[tuple[str, dict]] = []  # (source_record_id, anomaly)
    # Ältestes Datum zuerst, damit Backfill-Sprünge chronologisch geprüft werden.
    metrics_sorted = sorted(metrics, key=lambda m: (m.metric_date, m.metric_type))
    last_valid_cache: dict[str, tuple[float, str] | None] = {}

    for m in metrics_sorted:
        last_valid = None
        if m.value_numeric is not None:
            if m.metric_type not in last_valid_cache:
                try:
                    prev_rows = await db.select(
                        "user_metrics",
                        {
                            "user_id": user_id,
                            "metric_type": m.metric_type,
                            "validity": "valid",
                            "metric_date": ("lt", m.metric_date),
                        },
                        order="metric_date.desc",
                        limit=1,
                    )
                    if prev_rows and prev_rows[0].get("value_numeric") is not None:
                        last_valid_cache[m.metric_type] = (
                            float(prev_rows[0]["value_numeric"]),
                            str(prev_rows[0]["metric_date"]),
                        )
                    else:
                        last_valid_cache[m.metric_type] = None
                except Exception:
                    last_valid_cache[m.metric_type] = None
            last_valid = last_valid_cache.get(m.metric_type)

        days_between = None
        prev_value = None
        if last_valid is not None:
            prev_value = last_valid[0]
            try:
                d0 = datetime.strptime(last_valid[1], "%Y-%m-%d").date()
                d1 = datetime.strptime(m.metric_date, "%Y-%m-%d").date()
                days_between = max(1, (d1 - d0).days)
            except ValueError:
                days_between = None

        validity, anomaly = validate_metric(m, prev_value, days_between)
        if validity == "valid" and m.value_numeric is not None:
            # Neuer gültiger Wert wird Referenz für spätere Tage im Lauf.
            last_valid_cache[m.metric_type] = (m.value_numeric, m.metric_date)
        if anomaly is not None:
            anomalies.append((m.source_record_id, anomaly))

        metric_rows.append({
            "user_id": user_id,
            "provider_id": provider_id,
            "device_id": _device_uuid_for(m.device_hint),
            "metric_type": m.metric_type,
            "value_numeric": m.value_numeric,
            "value_text": m.value_text,
            "unit": m.unit,
            "metric_date": m.metric_date,
            "measured_at": m.measured_at,
            "source_type": m.source_type,
            "source_record_id": m.source_record_id,
            "quality": m.quality,
            "confidence": m.confidence,
            "validity": validity,
        })

    stored_rows: list[dict] = []
    if metric_rows:
        try:
            stored_rows = await db.upsert("user_metrics", metric_rows, returning=True)
            result["steps"]["user_metrics"] = f"ok:{len(metric_rows)}"
        except Exception:
            result["errors"].append("user_metrics_upsert_failed")
            result["steps"]["user_metrics"] = "failed"
    else:
        result["steps"]["user_metrics"] = "ok:0"

    # -- 6) Anomalien (dedupliziert über offene Anomalie je Metrikzeile) -----
    metric_id_by_record = {
        r.get("source_record_id"): r.get("id") for r in stored_rows if r.get("id")
    }
    anomaly_count = 0
    for record_id, anomaly in anomalies:
        metric_uuid = metric_id_by_record.get(record_id)
        try:
            if metric_uuid is not None:
                existing = await db.select(
                    "metric_anomalies", {"metric_id": metric_uuid}, limit=1
                )
                if existing:
                    continue  # zweiter Lauf: keine Doppel-Anomalie
            await db.insert("metric_anomalies", [{
                "user_id": user_id,
                "metric_type": anomaly.get("detail", {}).get("metric_type")
                or record_id.split(":")[-1],
                "metric_id": metric_uuid,
                "anomaly_type": anomaly["anomaly_type"],
                "severity": anomaly.get("severity", "warning"),
                "previous_value": anomaly.get("previous_value"),
                "new_value": anomaly.get("new_value"),
                "detail": {**anomaly.get("detail", {}), "source_record_id": record_id},
            }])
            anomaly_count += 1
        except Exception:
            result["errors"].append("anomaly_insert_failed")
    result["steps"]["anomalies"] = f"ok:{anomaly_count}"

    # -- 7) Aktivitäten -------------------------------------------------------
    prov_abort = None
    try:
        acts = await asyncio.to_thread(
            provider.get_activities, *_activity_window(date_strs)
        )
        new_count = 0
        corrected = 0
        linked_count = 0
        known: list = []
        for act in acts:
            # Kein verlässlicher Unique-Index auf activities (0009 nicht Teil
            # dieses Vertrags) -> deterministisches select-then-insert-Dedupe.
            existing = await db.select(
                "activities",
                {
                    "user_id": user_id,
                    "source": "garmin",
                    "source_record_id": act.source_record_id,
                },
                limit=1,
            )
            if existing:
                known.append(act)       # v8-447: Herkunftsblock ggf. nachtragen (unten)
                patch = _correction_patch(existing[0], act)
                if patch:
                    await db.update("activities", {"id": existing[0]["id"], "user_id": user_id}, patch)
                    corrected += 1
                continue
            # duration_seconds ist in der DB eine Ganzzahl-Spalte; Garmin
            # liefert Sekunden mit Nachkommastellen (z.B. 3475.136962890625).
            # Live-Fehler (2026-07-17): Postgres 22P02 "invalid input syntax
            # for type integer" bei unverändertem Float-Wert.
            duration_int = (
                round(act.duration_seconds) if act.duration_seconds is not None else None
            )
            new_row = {
                "user_id": user_id,
                "sport_id": act.sport_id,
                "source": "garmin",
                "source_record_id": act.source_record_id,
                "started_at": act.started_at,
                "ended_at": _ended_at_from(act),
                "duration_seconds": duration_int,
                # activities_status_chk (live verifiziert, 2026-07-17) erlaubt
                # nur 'completed'/'aborted'/'cancelled'/'planned' — 'final' gab
                # es in diesem Enum nie. Aus Garmin importierte Aktivitäten
                # sind historische, abgeschlossene Trainings -> 'completed'.
                "status": "completed",
                "summary": act.summary,
                "metrics": act.metrics,
            }
            try:
                inserted = await db.insert("activities", [new_row], returning=True)
            except Exception:
                # v8-480: zwei Abgleiche gleichzeitig — der andere war schneller (activities_source_uniq).
                # Nur dann weiter; jeder andere Fehler bleibt ein Fehler.
                if await db.select("activities", {"user_id": user_id, "source": "garmin", "source_record_id": act.source_record_id}, limit=1):
                    known.append(act)
                    continue
                raise
            new_count += 1
            # S2c (0048): Kraft-Aufzeichnung an ein zeitgleiches ORVIA-Workout
            # koppeln, damit die Einheit nur einmal zaehlt. Bonus-Schritt: wirft
            # nie, bricht den Sync nie ab (activity_link.autolink_recording).
            if act.sport_id in LINKABLE_SPORTS and inserted:
                row = dict(inserted[0]) if isinstance(inserted, list) and inserted else {}
                row.setdefault("user_id", user_id)
                linked_to = await autolink_recording(db, user_id, row)
                if linked_to:
                    linked_count += 1
        # v8-462 (0054): zweiter Versuch fuer frueher importierte, noch freie Kraft-Aufzeichnungen
        # (Workout kam erst nach dem Import in die Cloud). Wirft nie.
        relinked = await retry_recent_links(db, user_id)
        linked_count += relinked
        result["steps"]["activities"] = f"ok:{new_count}/{len(acts)}" + (f" linked:{linked_count}" if linked_count else "") + (f" corrected:{corrected}" if corrected else "")
        # v8-447 · Herkunft (Garmin-Typ, Ortszeit, Rohfelder) fuer schon importierte
        # Aktivitaeten nachtragen. Aus dem Listenabruf von eben — kein weiterer Abruf.
        # Optional ein EINMALIGER weiter Rueckblick (ACTIVITY_PROVENANCE_BACKFILL_DAYS):
        # ein zusaetzlicher Listenabruf, und nur solange noch Zeilen ohne Block existieren.
        try:
            from .detail_sync import patch_provenance
            prov = await patch_provenance(db, user_id, known)
            back_days = int(getattr(settings, "activity_provenance_backfill_days", 0) or 0)
            # v8-447.3: der gezielte Metadaten-Backfill (PROVENANCE_BACKFILL) ersetzt den festen Rueckblick.
            if str(getattr(settings, "provenance_backfill", "off") or "off") in ("dry", "apply"):
                back_days = 0
            if back_days > 0:
                rows = await db.select("activities", {"user_id": user_id, "source": "garmin"})
                # v8-447.1: auch Zeilen mit VORHANDENEM, aber unvollstaendigem Herkunftsblock (vom
                # Nachladen der Details angelegt: Dauern ja, Garmin-Typ und Ortszeit nein).
                from .detail_sync import provenance_incomplete
                missing = [r for r in rows if provenance_incomplete(r.get("metrics"))]
                if missing:
                    far_end = (date.fromisoformat(date_strs[0]) - timedelta(days=1)).isoformat()
                    far_start = (date.fromisoformat(date_strs[-1]) - timedelta(days=back_days)).isoformat()
                    if far_start <= far_end:
                        older = await asyncio.to_thread(provider.get_activities, far_start, far_end)
                        more = await patch_provenance(db, user_id, older)
                        prov = {k: prov[k] + more[k] for k in prov}
            if prov["patched"]:
                result["steps"]["activity_provenance"] = (
                    f"ok:{prov['patched']}" + (f" sport:{prov['sport_upgraded']}" if prov["sport_upgraded"] else "")
                )
        except ProviderError as e:
            result["errors"].append(f"provenance:{e.code}")
        except Exception:
            result["errors"].append("provenance_failed")
        # v8-447.3 · Metadaten-Backfill der Herkunft (nur Liste, keine Details). Standard AUS;
        # 'dry' zaehlt nur. Bricht bei 401/429 ab — dann auch keine Detail- und Tagesabrufe.
        mode = str(getattr(settings, "provenance_backfill", "off") or "off")
        if mode in ("dry", "apply"):
            try:
                from . import provenance as PV
                pres = await PV.backfill(db, user_id,
                                         lambda a, b: provider.get_activities(a, b),
                                         mode=mode)
                result["steps"]["provenance_backfill"] = PV.summary_line(pres)
                if pres.get("aborted") in ("AUTH", "RATE_LIMIT"):
                    prov_abort = pres["aborted"]
                    result["errors"].append("provenance_backfill:" + ("AUTH_FAILED" if prov_abort == "AUTH" else "RATE_LIMITED"))
            except Exception:
                result["errors"].append("provenance_backfill_failed")
    except ProviderError as e:
        result["errors"].append(f"activities:{e.code}")
        result["steps"]["activities"] = "failed"
    except Exception:
        result["errors"].append("activities_store_failed")
        result["steps"]["activities"] = "failed"

    # -- 7b) Aktivitätsdetails-Backfill (bounded, idempotent) + Tagesserien ----
    # Reine Zusatzstufe: nur neue/undetaillierte Aktivitäten; Teilfehler isoliert;
    # fehlt user_metric_series ⇒ kontrolliert übersprungen (kein Loop). Engine
    # unberührt. Bricht den übrigen Sync nie ab.
    try:
        from .detail_sync import sync_activity_details, sync_day_series
        if prov_abort:
            # Garmin bremst bzw. Sitzung ungueltig (Metadaten-Backfill): keine weiteren Abrufe.
            result["steps"]["activity_details"] = "skipped:" + prov_abort.lower()
            result["steps"]["series"] = "skipped:" + prov_abort.lower()
            raise _SkipSeries()
        limit = int(getattr(settings, "detail_backfill_limit", 10) or 10)
        if hasattr(provider, "get_activity_details"):
            extras = tuple(getattr(settings, "detail_extras", ()) or ())
            get_extra = getattr(provider, "get_activity_extra", None) if extras else None
            maxchart = int(getattr(settings, "detail_maxchart", 0) or 0)
            if maxchart > 0:
                def fetch(aid):
                    return provider.get_activity_details(aid, maxchart)
            else:
                def fetch(aid):
                    return provider.get_activity_details(aid)
            det = await sync_activity_details(
                db, user_id, fetch,
                limit=limit, get_extra=get_extra, extras=extras,
                maxchart=maxchart,
                refetch_resolution=bool(getattr(settings, "detail_refetch_resolution", False)) and maxchart > 0,
                refetch_semantics=bool(getattr(settings, "detail_refetch_semantics", False)),
                refetch_active=bool(getattr(settings, "detail_refetch_active", False)),
                refetch_extras=bool(getattr(settings, "detail_refetch_extras", False)) and bool(extras),
                extras_sports=tuple(getattr(settings, "detail_extras_sports", ()) or ()),
            )
            cats = " ".join(f"{k}:{v}" for k, v in sorted((det.get("by_category") or {}).items()))
            result["steps"]["activity_details"] = (
                f"ok:{det['updated']} selected:{len(det['selected'])} failed:{len(det['failed'])}"
                + (f" [{cats}]" if cats else "")
                + (f" aborted:{det['aborted']}" if det.get("aborted") else "")
                + (f" extras:{det['extras']}" if det.get("extras") else "")
            )
            # v8-447.1 · Stand des Nachladens: nur Zahlen, fuer Betrieb und Protokoll.
            st = det.get("status") or {}
            if st:
                from .detail_sync import eta_runs
                runs = eta_runs(st, limit)
                interval_min = int(getattr(settings, "sync_interval_minutes", 30) or 30)
                eta_h = round(runs * interval_min / 60.0, 1) if runs is not None else None
                result["steps"]["backfill"] = (
                    f"v{st.get('contract')}:{st.get('current')}/{st.get('total')} pending:{st.get('pending')} "
                    f"failing:{st.get('failing')} deferred:{st.get('deferred')} eta_h>={eta_h}"
                    + (f" resolution_pending:{st.get('resolution_pending')}" if st.get("resolution_pending") else "")
                    + (f" provenance_incomplete:{st.get('provenance_incomplete')}" if st.get("provenance_incomplete") else "")
                    + (f" semantics_pending:{st.get('semantics_pending')}" if st.get("semantics_pending") else "")
                    + (f" extras_pending:{st.get('extras_pending')}" if st.get("extras_pending") else "")
                )
                logger.info("backfill contract=%s total=%s current=%s pending=%s (legacy=%s never=%s) "
                            "failing=%s deferred=%s categories=%s processed_24h=%s eta_h>=%s",
                            st.get("contract"), st.get("total"), st.get("current"), st.get("pending"),
                            st.get("legacy"), st.get("never"), st.get("failing"), st.get("deferred"),
                            st.get("by_category") or {}, st.get("processed_24h"), eta_h)
            # Sitzung ungueltig oder Garmin bremst: das betrifft jeden weiteren Abruf. Der Lauf
            # gilt als nicht erfolgreich (der Zeitplaner verlaengert dann die Pause), und die
            # Tagesserien — weitere Garmin-Abrufe — werden in diesem Lauf nicht mehr geholt.
            if det.get("aborted") in ("AUTH", "RATE_LIMIT"):
                result["errors"].append("details:" + ("AUTH_FAILED" if det["aborted"] == "AUTH" else "RATE_LIMITED"))
                result["steps"]["series"] = "skipped:" + det["aborted"].lower()
                raise _SkipSeries()
        # v8-447.1: Zeitzone des NUTZERS (Profil, sonst Standard der Einstellungen). Vorher stand
        # hier fest "Europe/Berlin" — settings.timezone gibt es nicht, der Rueckfall griff immer.
        tz = tz_name or settings.default_timezone
        ser_total = 0
        skipped = False
        for d in date_strs:
            sraw = provider.get_sleep_raw(d) if hasattr(provider, "get_sleep_raw") else None
            straw = provider.get_stress_raw(d) if hasattr(provider, "get_stress_raw") else None
            r = await sync_day_series(db, user_id, provider_id, d, tz,
                                      sleep_raw=sraw, stress_raw=straw)
            ser_total += r.get("upserted", 0)
            if r.get("skipped"):
                skipped = True
        result["steps"]["series"] = (
            "skipped:user_metric_series_missing" if skipped else f"ok:{ser_total}"
        )
    except _SkipSeries:
        pass
    except ProviderError as e:
        result["errors"].append(f"details:{e.code}")
        result["steps"]["activity_details"] = "failed"
    except Exception:
        result["errors"].append("details_series_failed")

    # -- 8) Capabilities ------------------------------------------------------
    cap_count = 0
    try:
        scale_metric_hints = {
            m.metric_type: m.device_hint for m in metrics if m.device_hint
        }
        for metric_type, outcome in sorted(outcome_by_metric.items()):
            device_uuid = _device_uuid_for(scale_metric_hints.get(metric_type))
            if device_uuid is None:
                continue
            prior_rows = await db.select(
                "device_capabilities",
                {"device_id": device_uuid, "metric_type": metric_type},
                limit=1,
            )
            prior = prior_rows[0].get("capability_status") if prior_rows else None
            status = derive_capability(prior, outcome)
            now = _now_iso()
            row = {
                "device_id": device_uuid,
                "user_id": user_id,
                "metric_type": metric_type,
                "capability_status": status,
                "last_observed_at": now,
            }
            if outcome == "value":
                row["last_valid_value_at"] = now
                if not prior_rows or not prior_rows[0].get("first_observed_at"):
                    row["first_observed_at"] = now
            await db.upsert("device_capabilities", [row])
            cap_count += 1
        result["steps"]["capabilities"] = f"ok:{cap_count}"
    except Exception:
        result["errors"].append("capabilities_failed")
        result["steps"]["capabilities"] = "failed"

    # -- 9) Providerstatus (ehrlich) ------------------------------------------
    ok = not any(
        e for e in result["errors"]
        if not e.startswith("timezone_lookup")  # weicher Fehler mit Fallback
    )
    patch: dict[str, Any] = {
        "connection_status": "connected",
        "last_sync_at": _now_iso(),
        "last_error_code": None if ok else _first_error_code(result["errors"]),
        "reauthentication_required": False,
    }
    if ok:
        patch["last_successful_sync_at"] = _now_iso()
    status_extra = {}
    try:
        status_extra = await asyncio.to_thread(provider.get_profile_metrics)
    except Exception:
        pass
    if status_extra:
        patch["provider_status"] = status_extra
    await db.update(
        "data_providers",
        {"user_id": user_id, "provider_type": PROVIDER_TYPE},
        patch,
    )
    result["ok"] = ok
    return result


def _first_error_code(errors: list[str]) -> str:
    if not errors:
        return "SYNC_PARTIAL"
    first = errors[0]
    return first.rsplit(":", 1)[-1][:64] if ":" in first else first[:64]
