"""
Sincronización Garmin Connect → Supabase (Training Topa).

Corre en GitHub Actions (ver .github/workflows/garmin-sync.yml). Trae:
  - Métricas diarias: sueño, HRV, Body Battery, FC en reposo, estrés y pasos.
  - Sesiones de fuerza con cada serie (ejercicio, repeticiones, kilos).

Usa la librería no oficial `garminconnect` (uso personal). Para no iniciar sesión
con usuario y contraseña todos los días, guarda la "llave de sesión" de Garmin en
la tabla garmin_tokens (que solo puede leer este programa) y la reutiliza.

Variables de entorno (las secretas vienen de los Secrets de GitHub):
  GARMIN_EMAIL, GARMIN_PASSWORD, SUPABASE_SECRET_KEY  (secretas)
  SUPABASE_URL, TT_USER_ID                            (no secretas)
  BACKFILL_DAYS   días hacia atrás de métricas diarias (por defecto 3; la primera vez, 120)
  DRY_RUN=1       no escribe nada, solo muestra lo que guardaría
"""
from __future__ import annotations

import datetime as dt
import json
import os
import sys
import time
from typing import Any

import requests

# ───────────────────────── Supabase (API REST) ─────────────────────────

class Supabase:
    def __init__(self, url: str, key: str, dry_run: bool = False):
        self.base = url.rstrip("/") + "/rest/v1"
        self.h = {"apikey": key, "Content-Type": "application/json"}
        if not key.startswith("sb_"):  # clave "service_role" vieja (JWT)
            self.h["Authorization"] = f"Bearer {key}"
        self.dry_run = dry_run

    def select(self, table: str, params: dict[str, str]) -> list[dict]:
        r = requests.get(f"{self.base}/{table}", headers=self.h, params=params, timeout=30)
        r.raise_for_status()
        return r.json()

    def upsert(self, table: str, rows: list[dict], on_conflict: str) -> None:
        if not rows:
            return
        if self.dry_run:
            print(f"[dry-run] {table}: {len(rows)} filas. Ejemplo: {json.dumps(rows[0], default=str)[:400]}")
            return
        r = requests.post(
            f"{self.base}/{table}", headers={**self.h, "Prefer": "resolution=merge-duplicates,return=minimal"},
            params={"on_conflict": on_conflict}, data=json.dumps(rows, default=str), timeout=60,
        )
        if r.status_code >= 300:
            raise RuntimeError(f"Supabase {table}: {r.status_code} {r.text[:300]}")

    def delete(self, table: str, params: dict[str, str]) -> None:
        if self.dry_run:
            return
        r = requests.delete(f"{self.base}/{table}", headers=self.h, params=params, timeout=30)
        r.raise_for_status()

    def insert_returning(self, table: str, row: dict) -> dict | None:
        if self.dry_run:
            return {"id": 0}
        r = requests.post(f"{self.base}/{table}", headers={**self.h, "Prefer": "return=representation"},
                          data=json.dumps(row, default=str), timeout=30)
        r.raise_for_status()
        return r.json()[0]

    def update(self, table: str, params: dict[str, str], values: dict) -> None:
        if self.dry_run:
            return
        r = requests.patch(f"{self.base}/{table}", headers=self.h, params=params,
                           data=json.dumps(values, default=str), timeout=30)
        r.raise_for_status()


# ───────────────────────── Lectura de datos de Garmin ─────────────────────────

def _int(v: Any) -> int | None:
    try:
        return None if v is None else int(round(float(v)))
    except (TypeError, ValueError):
        return None

def _get(d: Any, *path: str) -> Any:
    for p in path:
        if not isinstance(d, dict):
            return None
        d = d.get(p)
    return d

GARMIN_CUTOVER = "2026-12-11"  # desde esta fecha, Garmin es la fuente de las series de fuerza


def parse_daily(day: str, sleep: dict | None, hrv: dict | None, stats: dict | None) -> dict | None:
    """Arma una fila de garmin_daily a partir de las 3 respuestas de Garmin."""
    s = _get(sleep, "dailySleepDTO") or {}
    h = _get(hrv, "hrvSummary") or {}
    st = stats or {}
    row = {
        "day": day,
        "sleep_seconds": _int(s.get("sleepTimeSeconds")),
        "deep_sleep_seconds": _int(s.get("deepSleepSeconds")),
        "light_sleep_seconds": _int(s.get("lightSleepSeconds")),
        "rem_sleep_seconds": _int(s.get("remSleepSeconds")),
        "awake_seconds": _int(s.get("awakeSleepSeconds")),
        "sleep_score": _int(_get(s, "sleepScores", "overall", "value")),
        "hrv_last_night": _int(h.get("lastNightAvg")),
        "hrv_weekly_avg": _int(h.get("weeklyAvg")),
        "hrv_status": h.get("status"),
        "hrv_baseline_low": _int(_get(h, "baseline", "balancedLow")),
        "hrv_baseline_high": _int(_get(h, "baseline", "balancedUpper")),
        "resting_hr": _int(st.get("restingHeartRate")) or _int(_get(sleep, "restingHeartRate")),
        "body_battery_high": _int(st.get("bodyBatteryHighestValue")),
        "body_battery_low": _int(st.get("bodyBatteryLowestValue")),
        "body_battery_charged": _int(st.get("bodyBatteryChargedValue")),
        "body_battery_drained": _int(st.get("bodyBatteryDrainedValue")),
        "stress_avg": _int(st.get("averageStressLevel")) if (st.get("averageStressLevel") or -1) >= 0 else None,
        "steps": _int(st.get("totalSteps")),
        "steps_goal": _int(st.get("dailyStepGoal")),
        # Gasto del día: total = metabolismo basal + actividad (en el día en curso, es lo que va hasta ahora)
        "kcal_total": _int(st.get("totalKilocalories")),
        "kcal_active": _int(st.get("activeKilocalories")),
        "kcal_bmr": _int(st.get("bmrKilocalories")),
    }
    if all(v is None for k, v in row.items() if k not in ("day", "hrv_status", "kcal_total", "kcal_active", "kcal_bmr", "steps_goal")):
        return None  # ese día no hay datos (reloj sin usar)
    row["raw"] = {"sleep": s, "hrv": h, "stats": {k: st.get(k) for k in (
        "restingHeartRate", "averageStressLevel", "totalSteps", "dailyStepGoal", "bodyBatteryHighestValue", "bodyBatteryLowestValue",
        "bodyBatteryChargedValue", "bodyBatteryDrainedValue", "totalKilocalories", "activeKilocalories", "bmrKilocalories")}}
    return row

def _gmt(s: str | None) -> str | None:
    """'2026-12-07 23:31:37' (o con T) en GMT → ISO con zona horaria."""
    if not s:
        return None
    return s.replace(" ", "T").split(".")[0] + "Z"

def parse_strength(act: dict, sets_resp: dict | None) -> tuple[dict, list[dict]]:
    """Arma la sesión y sus series a partir de la actividad y la respuesta de exerciseSets."""
    sets: list[dict] = []
    for s in (_get(sets_resp, "exerciseSets") or []):
        if s.get("setType") != "ACTIVE":
            continue  # salteamos los descansos
        ex = (s.get("exercises") or [{}])
        ex = max(ex, key=lambda e: e.get("probability") or 0) if ex else {}
        w = s.get("weight")
        sets.append({
            "set_index": len(sets) + 1,
            "exercise_category": ex.get("category") or "UNKNOWN",
            "exercise_name": ex.get("name") or ex.get("category") or "UNKNOWN",
            "set_type": "ACTIVE",
            "reps": _int(s.get("repetitionCount")),
            "weight_kg": round(w / 1000, 2) if isinstance(w, (int, float)) and w >= 0 else None,  # Garmin usa gramos
            "duration_s": s.get("duration"),
            "start_time": _gmt(s.get("startTime")),
        })
    volume = sum((x["weight_kg"] or 0) * (x["reps"] or 0) for x in sets)
    session = {
        "id": act["activityId"],
        "start_time": _gmt(act.get("startTimeGMT")),
        "start_local": (act.get("startTimeLocal") or "").replace(" ", "T").split(".")[0],
        "name": act.get("activityName"),
        "duration_s": _int(act.get("duration")),
        "avg_hr": _int(act.get("averageHR")),
        "max_hr": _int(act.get("maxHR")),
        "total_sets": len(sets),
        "total_reps": sum(x["reps"] or 0 for x in sets),
        "total_volume_kg": round(volume, 1),
        "raw": {k: act.get(k) for k in ("activityId", "activityName", "startTimeLocal", "startTimeGMT", "duration",
                                         "averageHR", "maxHR", "calories", "activityType")},
    }
    return session, sets


# ───────────────────────── Programa principal ─────────────────────────

def main() -> int:
    env = os.environ
    user_id = env["TT_USER_ID"]
    db = Supabase(env["SUPABASE_URL"], env["SUPABASE_SECRET_KEY"], dry_run=env.get("DRY_RUN") == "1")
    log = db.insert_returning("garmin_sync_log", {"user_id": user_id}) or {}
    summary: list[str] = []

    def finish(ok: bool, msg: str) -> int:
        print(("OK: " if ok else "ERROR: ") + msg)
        if log.get("id"):
            db.update("garmin_sync_log", {"id": f"eq.{log['id']}"},
                      {"finished_at": dt.datetime.now(dt.timezone.utc).isoformat(), "ok": ok, "message": msg[:1000]})
        return 0 if ok else 1

    # 1) Iniciar sesión en Garmin (con la llave guardada si existe)
    from garminconnect import Garmin  # import acá para que los tests no necesiten la librería
    saved = db.select("garmin_tokens", {"user_id": f"eq.{user_id}", "select": "tokens"})
    api = Garmin(env.get("GARMIN_EMAIL"), env.get("GARMIN_PASSWORD"))
    try:
        api.login(tokenstore=saved[0]["tokens"]) if saved else api.login()
    except Exception as e:  # noqa: BLE001
        name = type(e).__name__
        hint = " (¿Garmin pidió verificación en dos pasos o cambió la contraseña?)" if "Auth" in name or "MFA" in str(e) else ""
        return finish(False, f"No se pudo iniciar sesión en Garmin: {name}{hint}")
    db.upsert("garmin_tokens", [{"user_id": user_id, "tokens": api.client.dumps(),
                                 "updated_at": dt.datetime.now(dt.timezone.utc).isoformat()}], "user_id")

    # 2) Métricas diarias
    today = dt.date.today()
    first_run = not db.select("garmin_daily", {"user_id": f"eq.{user_id}", "select": "day", "limit": "1"})
    days = 120 if first_run else int(env.get("BACKFILL_DAYS") or 3)
    rows, errors = [], 0
    for i in range(days):
        day = (today - dt.timedelta(days=i)).isoformat()
        def safe(fn, *a):
            nonlocal errors
            try:
                return fn(*a)
            except Exception:  # noqa: BLE001
                errors += 1
                return None
        row = parse_daily(day, safe(api.get_sleep_data, day), safe(api.get_hrv_data, day), safe(api.get_stats, day))
        if row:
            rows.append({**row, "user_id": user_id})
        time.sleep(0.3)  # no saturar a Garmin
    db.upsert("garmin_daily", rows, "user_id,day")
    summary.append(f"{len(rows)} días de métricas" + (f" ({errors} consultas fallaron)" if errors else ""))

    # 3) Sesiones de fuerza con sus series
    step = "buscar actividades de fuerza en Garmin"
    try:
        have_strength = db.select("strength_sessions", {"user_id": f"eq.{user_id}", "select": "id", "limit": "1"})
        # Desde GARMIN_CUTOVER las series del gimnasio salen de Garmin (Strava queda para cardio y carga).
        # Las sesiones anteriores cuyas series se corrigieron a mano en Strava no se pisan.
        protected = {r["id"] for r in db.select("strength_sessions", {"user_id": f"eq.{user_id}", "select": "id",
                                                                       "sets_source": "eq.strava",
                                                                       "start_local": f"lt.{GARMIN_CUTOVER}"})}
        since = (today - dt.timedelta(days=21)).isoformat() if have_strength else "2015-01-01"
        # Para Garmin "fuerza" es un subtipo de "fitness_equipment": pedimos ese tipo y filtramos.
        acts = [a for a in (api.get_activities_by_date(since, today.isoformat(), "fitness_equipment") or [])
                if _get(a, "activityType", "typeKey") == "strength_training"]
        step = "leer actividades de Strava para unirlas"
        strava = db.select("activities", {"user_id": f"eq.{user_id}", "select": "id,start_date",
                                          "sport_type": "in.(WeightTraining,Workout,Crossfit)"})
        strava_times = [(a["id"], dt.datetime.fromisoformat(a["start_date"].replace("Z", "+00:00"))) for a in strava]
    except Exception as e:  # noqa: BLE001
        summary.append(f"Fuerza: falló al {step}: {type(e).__name__}: {str(e)[:300]}")
        return finish(False, "; ".join(summary))

    n_ok, n_sets, failed = 0, 0, []
    for act in acts:
        aid = act.get("activityId")
        step = "leer series"
        try:
            try:
                sets_resp = api.get_activity_exercise_sets(aid)
            except Exception:  # noqa: BLE001
                sets_resp = None
            step = "interpretar la sesión"
            session, sets = parse_strength(act, sets_resp)
            if session["start_time"]:  # unir con la misma sesión en Strava (±10 minutos)
                t = dt.datetime.fromisoformat(session["start_time"].replace("Z", "+00:00"))
                match = [sid for sid, st in strava_times if abs((st - t).total_seconds()) <= 600]
                session["strava_activity_id"] = match[0] if match else None
            step = "guardar la sesión"
            if session["id"] in protected:  # solo actualizamos datos generales, no las series
                for k in ("total_sets", "total_reps", "total_volume_kg"):
                    session.pop(k)
                db.upsert("strength_sessions", [{**session, "user_id": user_id}], "id")
                n_ok += 1
                continue
            db.upsert("strength_sessions", [{**session, "user_id": user_id, "sets_source": "garmin"}], "id")
            step = "guardar las series"
            db.delete("strength_sets", {"session_id": f"eq.{session['id']}"})
            db.upsert("strength_sets", [{**s, "session_id": session["id"], "user_id": user_id} for s in sets], "session_id,set_index")
            n_ok += 1
            n_sets += len(sets)
        except Exception as e:  # noqa: BLE001
            failed.append(f"{aid} ({step}: {type(e).__name__}: {str(e)[:200]})")
        time.sleep(0.3)
    summary.append(f"{n_ok} de {len(acts)} sesiones de fuerza ({n_sets} series)")
    if failed:
        summary.append("Fallaron: " + " | ".join(failed[:3]))
        return finish(False, "; ".join(summary))

    return finish(True, "; ".join(summary))


def run() -> int:
    try:
        return main()
    except Exception as e:  # noqa: BLE001
        msg = f"Error inesperado: {type(e).__name__}: {str(e)[:500]}"
        print("ERROR:", msg)
        try:  # anotarlo en el registro para poder diagnosticar
            env = os.environ
            db = Supabase(env["SUPABASE_URL"], env["SUPABASE_SECRET_KEY"])
            db.update("garmin_sync_log", {"user_id": f"eq.{env['TT_USER_ID']}", "finished_at": "is.null"},
                      {"finished_at": dt.datetime.now(dt.timezone.utc).isoformat(), "ok": False, "message": msg})
        except Exception:  # noqa: BLE001
            pass
        return 1


if __name__ == "__main__":
    sys.exit(run())
