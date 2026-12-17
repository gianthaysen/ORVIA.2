"""v8-476 — Endurance, Hill Score, Running Tolerance und Schwellenpace kommen wirklich an.

Befund (Gian, 17.12.2026): „Running Tolerance, Endurance Score und Hill Score ist alles nicht angegeben."
Der Worker fragte Zeitraeume ab und las die Antwort wie einen Einzeltag.
"""
import pytest

from orvia_worker import normalize
from orvia_worker.providers.garmin_unofficial import GarminUnofficialProvider


def _provider(api):
    p = GarminUnofficialProvider.__new__(GarminUnofficialProvider)
    p._require_api = lambda: api
    return p


@pytest.mark.parametrize("category,metric", [
    ("endurance", "endurance_score"), ("hill", "hill_score"), ("running_tolerance", "running_tolerance"),
])
def test_value_arrives_through_real_provider(fake_garmin_api, category, metric):
    out = _provider(fake_garmin_api).get_performance_metrics(category, "2026-07-16")
    got = {m.metric_type: m.value_numeric for m in out}
    assert got.get(metric) and got[metric] > 0


def _one(category, raw):
    return {m.metric_type: m.value_numeric for m in normalize.normalize_category(
        category, raw, provider="garmin_unofficial", metric_date="2026-07-16")}


def test_range_statistics_never_become_a_value():
    assert not _one("endurance", {"startDate": "a", "endDate": "b", "avg": 5000, "groupMap": {}}).get("endurance_score")


def test_tolerance_units_and_threshold_speed():
    assert _one("running_tolerance", [{"acuteTolerance": 23.4}])["running_tolerance"] == pytest.approx(23.4, abs=0.6)
    assert _one("running_tolerance", [{"acuteTolerance": 23400}])["running_tolerance"] == pytest.approx(23.4, abs=0.6)
    assert _one("lactate", {"heartRate": 171, "speed": 0.342})["lactate_threshold_pace"] == pytest.approx(292, abs=1)
    assert _one("lactate", {"heartRate": 171, "speed": 3.42})["lactate_threshold_pace"] == pytest.approx(292, abs=1)
