"""v8-480.1 — Browser-Freigabe: richtige App ja, jede andere Adresse nein."""
import pytest
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient

from orvia_worker.config import _origins_env

APP = "https://gianthaysen.github.io"


@pytest.mark.parametrize("raw", [
    APP, APP + "/", APP + "/ORVIA.2/", f'"{APP}"', " https://GianThaysen.github.io ", f"http://localhost:5173, {APP}:443/",
])
def test_schreibweise_wird_bereinigt(raw):
    assert APP in _origins_env(raw)


@pytest.mark.parametrize("raw", ["", "*", "https://*", "https://*.github.io", "gianthaysen.github.io", "https://x:abc", "null"])
def test_nichts_wird_geraten_oder_pauschal_freigegeben(raw):
    assert _origins_env(raw) == ()


def test_vorabfrage_nur_fuer_die_eigene_app():
    app = FastAPI()
    app.add_middleware(CORSMiddleware, allow_origins=list(_origins_env(APP + "/ORVIA.2")),
                       allow_methods=["GET", "POST", "DELETE"], allow_headers=["Authorization", "Content-Type"])

    @app.post("/sync")
    async def s():
        return {}

    def pre(origin):
        return TestClient(app).options("/sync", headers={
            "Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization"})

    ok, fremd = pre(APP), pre("https://boese.github.io")
    assert ok.status_code == 200 and ok.headers["access-control-allow-origin"] == APP
    assert fremd.status_code == 400 and "access-control-allow-origin" not in fremd.headers
