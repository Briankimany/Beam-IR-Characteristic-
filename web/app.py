from __future__ import annotations

import json
import queue
import threading
import time

from flask import Flask, Response, jsonify, render_template, request, send_file

from serial_manager import SerialLine, SerialManager
from store import SessionStore

app = Flask(__name__)
app.config["DEBUG"] = True
store = SessionStore()
manager = SerialManager()


def pump_serial() -> None:
    while True:
        line = manager.get_line(0.2)
        if line is not None:
            store.add_line(line)


threading.Thread(target=pump_serial, daemon=True).start()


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
    else:
        return jsonify({"ok": False, "error": "invalid annotation type"}), 400

    store.add_line(SerialLine(time.time(), "SYS", "web", raw))
    return jsonify({"ok": True, "type": kind})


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
