"""v8-480: spaet hochgeladen, nachtraeglich korrigiert, gleichzeitig abgeglichen, fehlende Werte."""
import copy

import pytest

from orvia_worker.sync import _activity_window, _correction_patch
from tests.test_sync_contract import _run_sync, _seed

RID = "19788811001"


def _act(db):
    return next(a for a in db.tables["activities"] if a["source_record_id"] == RID)


def test_window_reaches_back_a_week_but_never_shrinks():
    assert _activity_window(["2026-12-16", "2026-12-17"]) == ("2026-12-10", "2026-12-17")
    assert _activity_window(["2026-11-30", "2026-12-17"]) == ("2026-11-30", "2026-12-17")
    assert _activity_window(["2026-12-31", "2027-01-01"]) == ("2026-12-25", "2027-01-01")


def test_garmin_correction_arrives_and_keeps_everything_else(fake_db, test_crypto, test_settings, fake_garmin_api):
    _seed(fake_db, test_crypto)
    _run_sync(fake_db, test_crypto, test_settings, fake_garmin_api)
    row, good = _act(fake_db), copy.deepcopy(_act(fake_db))
    row["summary"]["distance_m"] = 1234.0
    row["duration_seconds"] = 60
    row["summary"]["rpe"] = 7
    row["metrics"]["plannedSessionId"] = "po:x"
    _run_sync(fake_db, test_crypto, test_settings, fake_garmin_api)
    row = _act(fake_db)
    assert row["summary"]["distance_m"] == good["summary"]["distance_m"]
    assert row["duration_seconds"] == good["duration_seconds"]
    assert row["summary"]["rpe"] == 7 and row["metrics"]["plannedSessionId"] == "po:x"
    assert len(fake_db.tables["activities"]) == 3


def test_user_correction_in_orvia_wins(fake_db, test_crypto, test_settings, fake_garmin_api):
    _seed(fake_db, test_crypto)
    _run_sync(fake_db, test_crypto, test_settings, fake_garmin_api)
    row = _act(fake_db)
    row["summary"]["distance_m"] = 1234.0
    row["metrics"]["corrections"] = {"distance": {"value": 1234}}
    _run_sync(fake_db, test_crypto, test_settings, fake_garmin_api)
    assert _act(fake_db)["summary"]["distance_m"] == 1234.0


def test_missing_values_never_erase(fake_db, test_crypto, test_settings, fake_garmin_api):
    class A:
        summary = {"avg_hr": None}
        duration_seconds = None
        started_at = None
    assert _correction_patch({"summary": {"avg_hr": 150}, "duration_seconds": 900, "started_at": "2026-12-10T10:00:00+00:00", "metrics": {}}, A()) == {}


def test_unchanged_activity_is_not_written(fake_db, test_crypto, test_settings, fake_garmin_api, monkeypatch):
    _seed(fake_db, test_crypto)
    _run_sync(fake_db, test_crypto, test_settings, fake_garmin_api)
    writes = []
    orig = fake_db.update

    async def spy(table, filters, patch):
        if table == "activities" and set(patch) & {"summary", "duration_seconds", "started_at"}:
            writes.append(patch)
        return await orig(table, filters, patch)
    monkeypatch.setattr(fake_db, "update", spy)
    r = _run_sync(fake_db, test_crypto, test_settings, fake_garmin_api)
    assert r["ok"] and writes == []


@pytest.mark.parametrize("racing", [True, False])
def test_parallel_sync_is_not_an_error_but_real_errors_stay(fake_db, test_crypto, test_settings, fake_garmin_api, monkeypatch, racing):
    _seed(fake_db, test_crypto)
    orig = fake_db.insert

    async def insert(table, rows, **kw):
        if table == "activities" and rows[0]["source_record_id"] == RID:
            if racing:
                await orig(table, rows, **kw)
            raise RuntimeError("409 duplicate key" if racing else "500")
        return await orig(table, rows, **kw)
    monkeypatch.setattr(fake_db, "insert", insert)
    r = _run_sync(fake_db, test_crypto, test_settings, fake_garmin_api)
    n = [a for a in fake_db.tables.get("activities", []) if a["source_record_id"] == RID]
    assert (len(n) == 1 and "activities_store_failed" not in r["errors"]) if racing else "activities_store_failed" in r["errors"]
