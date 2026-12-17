#!/usr/bin/env python3
"""Kraftsaetze aus Garmin NUR LESEN und pruefen (v8-482, Auftrag 17.12.2026).

Beantwortet, in welcher Einheit Garmin das Satzgewicht liefert, ohne sie anzunehmen: Dieselbe Einheit wird aus ZWEI
Quellen gelesen. Die Satzabfrage nennt eine nackte Zahl, die Originaldatei der Uhr (FIT) ein Gewicht, dessen Einheit
Garmin offiziell als Kilogramm festlegt. Der Faktor dazwischen wird GEMESSEN.

Laeuft nur auf diesem Rechner und nur fuer das Garmin-Konto, das hier angemeldet wird. Kein Zugriff auf ORVIA, Supabase
oder den Worker. Schreibende Aufrufe an Garmin sind gesperrt. Passwort und Schluessel werden nicht gespeichert.
Aufruf: bash scripts/satztest.sh [Anzahl Krafteinheiten, Standard 5]
"""
from __future__ import annotations

import getpass
import io
import json
import os
import sys
import zipfile
from datetime import datetime
from pathlib import Path

ZIEL = Path.home() / "ORVIA-Satztest"
TYP = {"ACTIVE": "Satz", "REST": "Pause"}


def nur_lesen(api) -> None:
    """Jeder schreibende Weg der Bibliothek wirft, bevor etwas das Geraet verlaesst."""
    def zu(*_a, **_k):
        raise RuntimeError("Schreibender Aufruf gesperrt (Satztest liest nur).")
    for o in (api, getattr(api, "client", None)):
        for n in dir(o) if o is not None else ():
            if n in ("post", "put", "delete", "patch") or n.startswith(("set_", "add_", "upload_", "delete_", "create_", "update_", "schedule_", "import_", "remove_")):
                try:
                    setattr(o, n, zu)
                except AttributeError:
                    pass
    c = getattr(api, "client", None)
    if c is not None and hasattr(c, "_run_request"):  # letzte Schranke: nur GET
        alt = c._run_request
        c._run_request = lambda method, *a, **k: alt(method, *a, **k) if str(method).upper() == "GET" else zu()


def saetze_web(roh) -> list[dict]:
    out = []
    for i, s in enumerate((roh or {}).get("exerciseSets") or []):
        if not isinstance(s, dict):
            continue
        ex = sorted((e for e in s.get("exercises") or [] if isinstance(e, dict)), key=lambda e: -(e.get("probability") or 0))
        out.append({"nr": s.get("messageIndex", i), "art": s.get("setType"), "start": s.get("startTime"), "dauer": s.get("duration"),
                    "wdh": s.get("repetitionCount"), "gewicht_roh": s.get("weight"),
                    "uebung": "/".join(str(ex[0].get(k) or "") for k in ("category", "name")) if ex else None,
                    "sicherheit": ex[0].get("probability") if ex else None})
    out.sort(key=lambda s: (str(s["start"] or ""), s["nr"] or 0))
    return out


def saetze_fit(daten: bytes) -> list[dict]:
    from garmin_fit_sdk import Decoder, Stream
    if daten[:2] == b"PK":
        z = zipfile.ZipFile(io.BytesIO(daten))
        n = [x for x in z.namelist() if x.lower().endswith(".fit")]
        if not n:
            return []
        daten = z.read(n[0])
    msgs, _ = Decoder(Stream.from_byte_array(bytearray(daten))).read()
    return [{"art": str(m.get("set_type")).upper(), "wdh": m.get("repetitions"), "kg": m.get("weight"), "dauer": m.get("duration"),
             "anzeige": str(m.get("weight_display_unit"))} for m in msgs.get("set_mesgs") or []]


def vergleiche(web: list[dict], fit: list[dict]) -> dict:
    """Faktor je aktivem Satz. Nur Saetze, die in beiden Quellen an gleicher Stelle mit gleichen Wiederholungen stehen."""
    a, b = [s for s in web if s["art"] == "ACTIVE"], [s for s in fit if s["art"] in ("ACTIVE", "1")]
    paare = []
    if len(a) == len(b):
        for w, f in zip(a, b):
            w["kg_uhr"] = f["kg"]
            if w["gewicht_roh"] and f["kg"] and w["wdh"] == f["wdh"]:
                paare.append((w["gewicht_roh"], f["kg"], w["gewicht_roh"] / f["kg"]))
    return {"saetze_web": len(a), "saetze_uhr": len(b), "pausen": sum(s["art"] == "REST" for s in web),
            "andere_art": sorted({str(s["art"]) for s in web} - {"ACTIVE", "REST"}), "paare": paare}


def urteil(alle: list[tuple]) -> dict:
    """Belegt nur bei mindestens drei Paaren mit zwei verschiedenen Gewichten und einheitlichem Faktor (Spielraum: 1/16 kg Rundung der Uhr plus 0,2 %)."""
    g = [p for p in alle if p[1] >= 5]
    if len(g) < 3 or len({round(p[1], 1) for p in g}) < 2:
        return {"belegt": False, "faktor": None, "grund": f"zu wenige vergleichbare Sätze mit Gewicht ({len(g)})"}
    for f, name in ((1000.0, "Gramm"), (1.0, "Kilogramm"), (2.2046226, "Pfund")):
        if all(abs(p[0] / f - p[1]) <= 0.0625 + 0.002 * p[1] for p in g):
            return {"belegt": f == 1000, "faktor": f, "grund": f"{len(g)} Sätze, einheitlich {name}"}
    return {"belegt": False, "faktor": None, "grund": "Faktor uneinheitlich: " + ", ".join(f"{p[2]:.1f}" for p in g[:8])}


def tabelle(kopf: dict, web: list[dict]) -> str:
    z = [f"\n{kopf['datum']}  {kopf['dauer_min']} min", f"{'':>3} {'Übung':<38}{'Wdh':>4}{'Rohwert':>10}{'Uhr kg':>8}{'Dauer':>7}{'Pause':>7}"]
    n = 0
    for i, s in enumerate(web):
        if s["art"] == "REST":
            continue
        n += s["art"] == "ACTIVE"
        p = web[i + 1]["dauer"] if i + 1 < len(web) and web[i + 1]["art"] == "REST" else None
        f = lambda v, d=0: "–" if v is None else f"{v:.{d}f}"
        z.append(f"{n if s['art'] == 'ACTIVE' else '?':>3} {(s['uebung'] or 'nicht erkannt')[:37]:<38}{f(s['wdh']):>4}{f(s['gewicht_roh']):>10}{f(s.get('kg_uhr'), 1):>8}{f(s['dauer']):>7}{f(p):>7}"
                 + ("" if s["art"] == "ACTIVE" else f"  Satzart {s['art']}"))
    return "\n".join(z)


def lauf(api, anzahl: int, ziel: Path = ZIEL) -> dict:
    nur_lesen(api)
    akt = [a for a in api.get_activities(0, 100) or [] if "strength" in str((a.get("activityType") or {}).get("typeKey"))][:anzahl]
    alle, einheiten, text = [], [], []
    for a in akt:
        aid = a.get("activityId")
        web = saetze_web(api.get_activity_exercise_sets(aid))
        try:
            fit = saetze_fit(api.download_activity(aid, dl_fmt=api.ActivityDownloadFormat.ORIGINAL))
        except Exception as e:  # ohne Uhrdatei gibt es keinen Beleg, aber weiter eine Tabelle
            fit = []
            text.append(f"  Originaldatei nicht lesbar ({type(e).__name__})")
        v = vergleiche(web, fit)
        alle += v["paare"]
        k = {"id": aid, "datum": str(a.get("startTimeLocal"))[:16], "dauer_min": round((a.get("duration") or 0) / 60)}
        text.append(tabelle(k, web) + f"\n    {v['saetze_web']} Sätze, {v['pausen']} Pausen · Uhrdatei: {v['saetze_uhr']} Sätze"
                    + (f" · weitere Satzarten: {', '.join(v['andere_art'])}" if v["andere_art"] else "")
                    + ("" if v["saetze_web"] == v["saetze_uhr"] else "  ← Anzahl weicht ab (in Garmin Connect nachbearbeitet?)"))
        einheiten.append({**k, "saetze": web, "vergleich": {x: y for x, y in v.items() if x != "paare"}})
    u = urteil(alle)
    ziel.mkdir(mode=0o700, exist_ok=True)
    frueher = sorted(ziel.glob("saetze-*.json"))
    anders = []
    if frueher:
        alt = {e["id"]: e["saetze"] for e in json.loads(frueher[-1].read_text()).get("einheiten", [])}
        kurz = lambda l: [(s["uebung"], s["wdh"], s["gewicht_roh"]) for s in l if s["art"] == "ACTIVE"]
        anders = [e["datum"] for e in einheiten if e["id"] in alt and kurz(alt[e["id"]]) != kurz(e["saetze"])]
    f = ziel / f"saetze-{datetime.now():%Y%m%d-%H%M%S}.json"
    fd = os.open(f, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as h:
        json.dump({"schema": "satztest@1", "urteil": u, "seit_letztem_test_geaendert": anders, "einheiten": einheiten}, h, ensure_ascii=False, indent=1)
    print("\n".join(text) or "Keine Krafteinheit unter den letzten 100 Aktivitäten.")
    print(f"\nGEWICHTSEINHEIT: {'BELEGT, Rohwert ÷ 1000 = kg' if u['belegt'] else 'NICHT BELEGT'} ({u['grund']})")
    if frueher:
        print("Seit dem letzten Test in Garmin geändert: " + (", ".join(anders) or "nichts"))
    print(f"Protokoll: {f}")
    return u


def main() -> int:
    from garminconnect import Garmin
    print("Liest nur aus Garmin. ORVIA und die Datenbank bleiben unberührt.")
    api = Garmin(email=input("Garmin-E-Mail: ").strip(), password=getpass.getpass("Garmin-Passwort (unsichtbar): "), return_on_mfa=True)
    try:
        r = api.login()
        if isinstance(r, tuple) and r[0] == "needs_mfa":
            while True:
                c = "".join(input("Code aus der neuesten Garmin-Mail: ").split())
                if len(c) == 6 and c.isdigit():
                    break
                print("Das sind keine sechs Ziffern.")
            api.client.resume_login(None, c)
    except Exception as e:
        m = str(e)
        print("Garmin sperrt Anmeldungen gerade (429). 30–60 Minuten warten, nicht wiederholen." if "429" in m or "rate limit" in m.lower() else f"Anmeldung fehlgeschlagen ({type(e).__name__}).", file=sys.stderr)
        return 1
    lauf(api, max(1, min(20, int(sys.argv[1]) if len(sys.argv) > 1 else 5)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
