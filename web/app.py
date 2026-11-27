from __future__ import annotations

import json
import queue
import threading
import time

import numpy as np
from scipy.fft import rfft, rfftfreq
from scipy.signal import detrend
from scipy.signal.windows import hann

from flask import Flask, Response, jsonify, render_template, request, send_file

from combined_scan import combine_scans
from serial_manager import SerialLine, SerialManager
from store import SessionStore

app = Flask(__name__)
app.config["DEBUG"] = True
store = SessionStore()
manager = SerialManager()


@app.after_request
def apply_cache_headers(response: Response) -> Response:
    if request.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-store"
    elif request.path == "/" or request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


def pump_serial() -> None:
    while True:
        line = manager.get_line(0.2)
        if line is not None:
            store.add_line(line)


threading.Thread(target=pump_serial, daemon=True).start()


def _empty_spectrum(message: str, samples: int = 0) -> dict:
    return {
        "ok": True,
        "frequencies": [],
        "magnitudes": [],
        "samples": samples,
        "dt_ms": 0,
        "sample_rate_hz": 0,
        "nyquist_hz": 0,
        "dominant_hz": 0,
        "dominant_mv": 0,
        "message": message,
    }


def _fft_payload(events: list[dict]) -> dict:
    if not events:
        return _empty_spectrum("no RAW capture yet")

    fields = events[-1].get("fields", {})
    values_raw = fields.get("values", [])
    phases_raw = fields.get("phases", [])
    valid_raw = fields.get("valid", [])
    if len(values_raw) < 8:
        return _empty_spectrum("need at least 8 RAW samples", len(values_raw))

    try:
        values = [float(value) for value in values_raw]
    except (TypeError, ValueError):
        return _empty_spectrum("invalid RAW samples", 0)
    phases = [int(bool(value)) for value in phases_raw] if phases_raw else [0] * len(values)
    valid = [int(bool(value)) for value in valid_raw] if valid_raw else [1] * len(values)

    try:
        dt_us = float(fields.get("dt_us", 0))
    except (TypeError, ValueError):
        return _empty_spectrum("invalid sample spacing", len(values))
    if not np.isfinite(dt_us) or dt_us <= 0:
        return _empty_spectrum("invalid sample spacing", len(values))
    dt = dt_us / 1000000.0

    mv = np.array(values, dtype=float) * (1100.0 / 1023.0)
    if not np.all(np.isfinite(mv)):
        return _empty_spectrum("invalid RAW values", len(values))

    last_valid = mv[0]
    for index in range(len(mv)):
        if index < len(valid) and valid[index]:
            last_valid = mv[index]
        else:
            mv[index] = last_valid

    on_values = [mv[i] for i in range(len(mv)) if i < len(phases) and phases[i] == 1 and i < len(valid) and valid[i]]
    off_values = [mv[i] for i in range(len(mv)) if i < len(phases) and phases[i] == 0 and i < len(valid) and valid[i]]

    centered = detrend(mv, type="constant")
    window = hann(len(centered), sym=False)
    spectrum = rfft(centered * window)
    magnitudes = (2.0 / float(window.sum())) * np.abs(spectrum)
    frequencies = rfftfreq(len(centered), d=dt)
    frequencies = frequencies[1:]
    magnitudes = magnitudes[1:]

    if frequencies.size == 0:
        return _empty_spectrum("not enough spectrum bins", len(values))

    max_points = 2000
    if frequencies.size > max_points:
        edges = np.linspace(0, frequencies.size, max_points + 1, dtype=int)
        reduced_frequencies = []
        reduced_magnitudes = []
        for start, end in zip(edges[:-1], edges[1:]):
            if end <= start:
                continue
            index = start + int(np.argmax(magnitudes[start:end]))
            reduced_frequencies.append(float(frequencies[index]))
            reduced_magnitudes.append(float(magnitudes[index]))
        frequencies = np.array(reduced_frequencies)
        magnitudes = np.array(reduced_magnitudes)

    peak_index = int(np.argmax(magnitudes))
    return {
        "ok": True,
        "frequencies": np.round(frequencies, 4).tolist(),
        "magnitudes": np.round(magnitudes, 4).tolist(),
        "samples": len(values),
        "dt_ms": round(dt * 1000.0, 3),
        "sample_rate_hz": round(1.0 / dt, 6),
        "nyquist_hz": round(0.5 / dt, 6),
        "dominant_hz": round(float(frequencies[peak_index]), 4),
        "dominant_mv": round(float(magnitudes[peak_index]), 4),
        "capture_id": fields.get("capture_id", 0),
        "on_mv": round(float(np.mean(on_values)), 4) if on_values else 0,
        "off_mv": round(float(np.mean(off_values)), 4) if off_values else 0,
        "valid_samples": int(sum(valid)),
    }


@app.get("/")
def index() -> str:
    return render_template("index.html")


@app.get("/api/ports")
def ports() -> Response:
    return jsonify({"ports": manager.list_ports()})


@app.post("/api/connect")
def connect() -> Response:
    payload = request.get_json(silent=True) or {}
    port = str(payload.get("port", "")).strip()
    if not port:
        return jsonify({"ok": False, "error": "port required"}), 400
    try:
        baud = int(payload.get("baud", 115200))
    except (TypeError, ValueError):
        return jsonify({"ok": False, "error": "invalid baud"}), 400
    try:
        state = manager.connect(port, baud)
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    return jsonify({"ok": True, "state": state})


@app.post("/api/disconnect")
def disconnect() -> Response:
    state = manager.disconnect()
    return jsonify({"ok": True, "state": state})


@app.post("/api/command")
def command() -> Response:
    payload = request.get_json(silent=True) or {}
    cmd = str(payload.get("cmd", "")).strip()
    if not cmd:
        return jsonify({"ok": False, "error": "cmd required"}), 400
    try:
        manager.send_command(cmd)
    except Exception as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    return jsonify({"ok": True})


def _clean_annotation(value: object, limit: int = 120) -> str:
    return " ".join(str(value).replace(",", " ").split())[:limit]


@app.post("/api/annotation")
def annotation() -> Response:
    payload = request.get_json(silent=True) or {}
    kind = str(payload.get("type", "")).strip().upper()
    value = payload.get("value", "")

    if kind == "LABEL":
        key = str(payload.get("key", "")).strip()
        if key not in ("pulse_a", "pulse_b"):
            return jsonify({"ok": False, "error": "invalid label key"}), 400
        text = _clean_annotation(value, 40)
        raw = f"LABEL,{key},{text}"
    elif kind == "NOTE":
        text = _clean_annotation(value, 160)
        if not text:
            return jsonify({"ok": False, "error": "note required"}), 400
        raw = f"NOTE,{text}"
    elif kind == "SCAN_TOP":
        epoch_ms = int(time.time() * 1000)
        firmware_ms = store.firmware_clock_ms()
        timestamp = firmware_ms if firmware_ms is not None else epoch_ms
        origin = _clean_annotation(value, 16).upper()
        if origin not in ("LEFT", "RIGHT", "UP", "DOWN"):
            origin = ""
        raw = f"SCAN_TOP,{timestamp},{origin}"
    elif kind == "SCAN_AXIS":
        axis = _clean_annotation(value, 16).lower()
        if axis not in ("vertical", "horizontal"):
            return jsonify({"ok": False, "error": "invalid scan axis"}), 400
        raw = f"SCAN_AXIS,{axis}"
    elif kind == "SCAN_DIR":
        fields = [part.strip() for part in str(value).split(",")]
        if len(fields) != 3:
            return jsonify({"ok": False, "error": "invalid scan direction"}), 400
        axis = _clean_annotation(fields[0], 16).lower()
        start = _clean_annotation(fields[1], 16).upper()
        travel = _clean_annotation(fields[2], 16).upper()
        valid = ("UP", "DOWN") if axis == "vertical" else ("LEFT", "RIGHT") if axis == "horizontal" else ()
        if axis not in ("vertical", "horizontal") or start not in valid or travel not in valid or start == travel:
            return jsonify({"ok": False, "error": "invalid scan direction"}), 400
        raw = f"SCAN_DIR,{axis},{start},{travel}"
    else:
        return jsonify({"ok": False, "error": "invalid annotation type"}), 400

    store.add_line(SerialLine(time.time(), "SYS", "web", raw))
    return jsonify({"ok": True, "type": kind})


@app.post("/api/reset")
def reset() -> Response:
    store.reset()
    store.add_line(SerialLine(time.time(), "SYS", "web", "RESET"))
    data = store.state()
    data.update(manager.state())
    return jsonify({"ok": True, "state": data})


@app.get("/api/state")
def state() -> Response:
    data = store.state()
    data.update(manager.state())
    return jsonify(data)


@app.get("/api/history")
def history() -> Response:
    try:
        since = int(request.args.get("since", 0))
    except ValueError:
        since = 0
    try:
        limit = int(request.args.get("limit", 1000))
    except ValueError:
        limit = 1000
    limit = max(1, min(limit, 5000))
    return jsonify({"events": store.history(since=since, limit=limit)})


@app.get("/api/analysis")
def analysis() -> Response:
    return jsonify({"events": store.analysis_events()})


@app.get("/api/fft")
def fft_data() -> Response:
    return jsonify(_fft_payload(store.raw_events()))


@app.get("/api/scans")
def scans() -> Response:
    rows = []
    state = store.state()
    for scan_id in store.scan_ids():
        data = store.scan_dataset(scan_id)
        if not data:
            continue
        rows.append({
            "scan_id": scan_id,
            "active": state["scan"]["active"] and state["scan"]["id"] == scan_id,
            "axis": data["axis"],
            "sample_count": data["sample_count"],
            "pulse_width_us": data["pulse_width_us"],
            "duration_ms": data["duration_ms"],
            "mode_id": data["mode_id"],
            "mode": data["mode"],
            "pass_steps": data["pass_steps"],
            "direction": data["direction"],
            "origin": data["origin"],
        })
    return jsonify({"scans": rows})


@app.get("/api/scans/combined")
def combined_scans() -> Response:
    ids_value = request.args.get("ids", "").strip()
    ids = []
    if ids_value:
        for part in ids_value.split(","):
            try:
                scan_id = int(part.strip())
            except ValueError:
                continue
            if scan_id not in ids:
                ids.append(scan_id)
    else:
        try:
            limit = int(request.args.get("limit", 12))
        except ValueError:
            limit = 12
        ids = store.scan_ids()[:max(1, min(limit, 50))]
    datasets = []
    for scan_id in ids:
        data = store.scan_dataset(scan_id)
        if data and data["sample_count"]:
            datasets.append(data)
    datasets.reverse()
    return jsonify(combine_scans(datasets))


@app.get("/api/scans/current")
def current_scan() -> Response:
    ids = store.scan_ids()
    if not ids:
        return jsonify({"scan_id": 0, "axis": "vertical", "samples": [], "empty": True})
    data = store.scan_dataset(ids[0])
    return jsonify(data or {"scan_id": 0, "axis": "vertical", "samples": [], "empty": True})


@app.get("/api/scans/<int:scan_id>")
def scan_data(scan_id: int) -> Response:
    data = store.scan_dataset(scan_id)
    if not data:
        return jsonify({"ok": False, "error": "scan not found"}), 404
    return jsonify(data)


@app.get("/api/scans/<int:scan_id>/analysis")
def scan_analysis(scan_id: int) -> Response:
    data = store.scan_analysis(scan_id)
    if not data:
        return jsonify({"ok": False, "error": "scan not found"}), 404
    return jsonify(data)


@app.get("/api/recover")
def recoveries() -> Response:
    rows = []
    state = store.state()
    for recover_id in store.recovery_ids():
        data = store.recovery_dataset(recover_id)
        if not data:
            continue
        rows.append({
            "recover_id": recover_id,
            "active": state["recover"]["active"] and state["recover"]["id"] == recover_id,
            "sample_count": data["sample_count"],
            "target_mv": data["target_mv"],
            "gain": data["gain"],
            "base_us": data["base_us"],
            "noise_samples": data["noise_samples"],
            "overshoot_count": data["overshoot_count"],
        })
    return jsonify({"recoveries": rows})


@app.get("/api/recover/current")
def current_recovery() -> Response:
    ids = store.recovery_ids()
    if not ids:
        return jsonify({"recover_id": 0, "axis": "up", "samples": [], "empty": True})
    data = store.recovery_dataset(ids[0])
    return jsonify(data or {"recover_id": 0, "axis": "up", "samples": [], "empty": True})


@app.get("/api/recover/<int:recover_id>")
def recovery_data(recover_id: int) -> Response:
    data = store.recovery_dataset(recover_id)
    if not data:
        return jsonify({"ok": False, "error": "recovery not found"}), 404
    return jsonify(data)


@app.get("/api/stream")
def stream() -> Response:
    subscriber = store.subscribe()

    def generate():
        try:
            yield ": connected\n\n"
            while True:
                try:
                    event = subscriber.get(timeout=15)
                except queue.Empty:
                    yield ": keepalive\n\n"
                    continue
                yield f"data: {json.dumps(event, separators=(',', ':'))}\n\n"
        finally:
            store.unsubscribe(subscriber)

    return Response(
        generate(),
        mimetype="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/api/log.csv")
def raw_log() -> Response:
    return send_file(store.raw_log_path, as_attachment=True, download_name=store.raw_log_path.name)


@app.get("/api/events.csv")
def events_log() -> Response:
    return send_file(store.events_log_path, as_attachment=True, download_name=store.events_log_path.name)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True, threaded=True, use_reloader=False)
