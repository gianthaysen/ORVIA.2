"""v8-482 — Nur-Lese-Satztest: Einheit wird gemessen, nie angenommen; nichts wird geschrieben."""
import importlib.util
import io
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import pytest

fit = pytest.importorskip("garmin_fit_sdk")
sp = importlib.util.spec_from_file_location("satztest", Path(__file__).parent.parent / "scripts" / "satztest.py")
S = importlib.util.module_from_spec(sp)
sp.loader.exec_module(S)

KG = [55, 55, 55, 50, 50, 50, None, 12.5, 12.5, 40, 40]  # elf Sätze, einer ohne Gewicht


def fitdatei(kgs):
    e = fit.Encoder()
    e.write_mesg({"mesg_num": 0, "type": "activity", "manufacturer": "garmin", "product": 1, "serial_number": 1, "time_created": datetime.now(timezone.utc)})
    for k in kgs:
        for art, r in (("active", 10), ("rest", None)):
            m = {"mesg_num": 225, "timestamp": datetime.now(timezone.utc), "duration": 40.0 if r else 90.0, "set_type": art}
            if r:
                m["repetitions"] = r
                if k:
                    m["weight"] = k
            e.write_mesg(m)
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("1.fit", bytes(e.close()))
    return b.getvalue()


def web(kgs, faktor):
    out = []
    for i, k in enumerate(kgs):
        out.append({"setType": "ACTIVE", "messageIndex": 2 * i, "startTime": f"2026-12-17T17:{i:02d}:00", "duration": 40.0, "repetitionCount": 10,
                    "weight": k * faktor if k else 0.0, "exercises": [{"category": "ROW", "name": None, "probability": 60}, {"category": "PULL_UP", "name": "LAT_PULLDOWN", "probability": 99}]})
        out.append({"setType": "REST", "messageIndex": 2 * i + 1, "startTime": f"2026-12-17T17:{i:02d}:40", "duration": 90.0, "repetitionCount": None, "weight": None, "exercises": []})
    return {"exerciseSets": out, "userFirstName": "GEHEIM"}


class Api:
    class ActivityDownloadFormat:
        ORIGINAL = 1

    class C:
        def post(self, *a):
            raise AssertionError("geschrieben")

    def __init__(self, kgs, faktor):
        self.k, self.f, self.client = kgs, faktor, Api.C()

    def get_activities(self, a, b):
        return [{"activityId": 7, "activityName": "GEHEIM", "activityType": {"typeKey": "strength_training"}, "startTimeLocal": "2026-12-17 17:00:00", "duration": 2700},
                {"activityId": 8, "activityType": {"typeKey": "running"}}]

    def get_activity_exercise_sets(self, i):
        assert i == 7
        return web(self.k, self.f)

    def download_activity(self, i, dl_fmt):
        return fitdatei(KG)

    def set_activity_exercise_sets(self, *a):
        raise AssertionError("geschrieben")


def test_gramm_wird_gemessen(tmp_path, capsys):
    a = Api(KG, 1000)
    u = S.lauf(a, 5, tmp_path)
    assert u["belegt"] and u["faktor"] == 1000
    t = capsys.readouterr().out
    assert "11 Sätze, 11 Pausen" in t and "BELEGT" in t and "PULL_UP/LAT_PULLDOWN" in t
    f = list(tmp_path.glob("*.json"))[0]
    assert "GEHEIM" not in f.read_text() and oct(f.stat().st_mode)[-3:] == "600"
    with pytest.raises(RuntimeError):
        a.client.post()
    with pytest.raises(RuntimeError):
        a.set_activity_exercise_sets()


@pytest.mark.parametrize("faktor", [1, 2.2046226, 500, 16])
def test_andere_einheit_ist_nie_belegt(faktor, tmp_path):
    assert S.lauf(Api(KG, faktor), 5, tmp_path)["belegt"] is False


def test_zu_wenig_belege():
    assert not S.urteil([(55000, 55, 1000)] * 5)["belegt"]  # immer dasselbe Gewicht
    assert not S.urteil([])["belegt"]


def test_nachtraegliche_aenderung_faellt_auf(tmp_path, capsys):
    S.lauf(Api(KG, 1000), 5, tmp_path)
    p = list(tmp_path.glob("*.json"))[0]
    p.rename(tmp_path / "saetze-20260101-000000.json")
    capsys.readouterr()
    S.lauf(Api([60] + KG[1:], 1000), 5, tmp_path)
    assert "geändert: 2026-12-17 17:00" in capsys.readouterr().out
    assert len(json.loads(sorted(tmp_path.glob("*.json"))[-1].read_text())["einheiten"][0]["saetze"]) == 22
