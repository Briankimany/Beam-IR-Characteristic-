from __future__ import annotations

import csv
import json
import queue
import threading
import time
from collections import deque
from datetime import datetime
from pathlib import Path
from typing import Any

from parser import event_json, parse_line
from scan import analyze_scan
from serial_manager import SerialLine

MODE_NAMES = {0: "SAMPLE", 1: "HILL"}
STATUS_NAMES = {0: "IDLE", 1: "SAMPLING", 2: "SEEKING", 3: "CLIMBING", 4: "DONE", 5: "SCANNING", 6: "RECOVERING"}


def _as_int(value: Any) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return 0


def _as_float(value: Any) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return 0.0
    return number if number == number else 0.0


class SessionStore:
    def __init__(self, log_dir: str = "logs", history_limit: int = 20000):
        self._lock = threading.RLock()
        self._history: deque[dict[str, Any]] = deque(maxlen=history_limit)
        self._subscribers: set[queue.Queue] = set()
        self._seq = 0
        self._scans: dict[int, dict[str, Any]] = {}
        self._recoveries: dict[int, dict[str, Any]] = {}

        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        self.log_dir = Path(log_dir).resolve()
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.raw_log_path = self.log_dir / f"serial_{stamp}.log"
        self.events_log_path = self.log_dir / f"events_{stamp}.csv"

        self._raw_file = self.raw_log_path.open("a", encoding="utf-8", buffering=1)
        self._csv_file = self.events_log_path.open("a", encoding="utf-8", newline="")
        self._writer = csv.DictWriter(
            self._csv_file,
            fieldnames=["seq", "ts", "epoch", "direction", "source", "kind", "type", "raw", "fields"],
        )
        self._writer.writeheader()
        self._csv_file.flush()

        self._state: dict[str, Any] = self._default_state()

    def _default_state(self) -> dict[str, Any]:
        return {
            "mode": "SAMPLE",
            "mode_id": 0,
            "status": "IDLE",
            "status_id": 0,
            "on_mv": 0,
            "off_mv": 0,
            "diff_mv": 0,
            "max_mv": 0,
            "best_mv": 0,
            "best_pos_us": 0,
            "pos_us": 0,
            "capture_id": 0,
            "last_reading": None,
            "last_raw": None,
            "last_msample": None,
            "last_best": None,
            "last_pulse": None,
            "last_seekdir": None,
            "last_sampling": None,
            "last_acfg": None,
            "last_done": None,
            "last_scan_start": None,
            "last_scan_sample": None,
            "last_scan_end": None,
            "scan_top_ms": None,
            "scan_top_origin": "",
            "scan_start_label": "",
            "scan_travel_label": "",
            "scan_axis": "vertical",
            "scan": {
                "active": False,
                "id": 0,
                "axis": "vertical",
                "top_mark_origin": "",
                "start_label": "",
                "travel_label": "",
                "pulse_us": 0,
                "phase": None,
                "pass": "",
                "pass_id": 0,
                "mode": "LEGACY",
                "mode_id": 0,
                "pass_steps": 0,
                "cycle_index": 0,
                "sample_count": 0,
            },
            "led_on": False,
            "last_led": None,
            "last_recover_start": None,
            "last_recover_step": None,
            "last_recover_end": None,
            "recover": {
                "active": False,
                "id": 0,
                "pulse_us": 0,
                "period_us": 0,
                "duty_pct": 0,
                "step_count": 0,
                "target_mv": 0,
                "kp": 0,
                "gain": 0,
                "ki": 0,
                "kd": 0,
                "up_duty_pct": 0,
                "down_duty_pct": 0,
                "tol_mv": 0,
                "max_steps": 0,
                "filter_samples": 0,
                "noise_samples": 0,
                "interval_ms": 0,
                "stable_steps": 0,
                "overshoot_count": 0,
                "reason": None,
                "reason_name": None,
                "diff_mv": 0,
            },
            "last_command": None,
            "last_response": None,
            "events_seen": 0,
            "counts": {"RX": 0, "TX": 0, "SYS": 0},
            "labels": {"pulse_a": "D5", "pulse_b": "D6"},
            "manual": {"mod_on": False, "pin": 0, "pin_name": "OFF", "freq_hz": 10, "duty_pct": 50, "width_us": 50000},
            "last_note": None,
        }

    def add_line(self, line: SerialLine) -> dict[str, Any]:
        event = parse_line(line)
        with self._lock:
            self._seq += 1
            event["seq"] = self._seq
            self._history.append(event)
            self._update_state(event)

            self._raw_file.write(f"{event['ts']}\t{event['direction']}\t{event['source']}\t{event['raw']}\n")
            self._raw_file.flush()
            self._writer.writerow(
                {
                    "seq": event["seq"],
                    "ts": event["ts"],
                    "epoch": event["epoch"],
                    "direction": event["direction"],
                    "source": event["source"],
                    "kind": event["kind"],
                    "type": event["type"],
                    "raw": event["raw"],
                    "fields": json.dumps(event["fields"], separators=(",", ":")),
                }
            )
            self._csv_file.flush()
            subscribers = list(self._subscribers)

        for subscriber in subscribers:
            try:
                subscriber.put_nowait(event)
            except queue.Full:
                pass
        return event

    def subscribe(self) -> queue.Queue:
        subscriber: queue.Queue = queue.Queue(maxsize=500)
        with self._lock:
            self._subscribers.add(subscriber)
        return subscriber

    def unsubscribe(self, subscriber: queue.Queue) -> None:
        with self._lock:
            self._subscribers.discard(subscriber)

    def history(self, since: int = 0, limit: int = 1000) -> list[dict[str, Any]]:
        with self._lock:
            events = [event for event in self._history if event["seq"] > since]
            return events[-limit:]

    def analysis_events(self, limit: int = 20000) -> list[dict[str, Any]]:
        with self._lock:
            events = [event for event in self._history if event["type"] in ("READING", "BEST", "MAX", "PULSE", "SEEKDIR", "DONE")]
            return events[-limit:]

    def raw_events(self, limit: int = 1000) -> list[dict[str, Any]]:
        with self._lock:
            events = [event for event in self._history if event["type"] == "RAW"]
            return events[-limit:]

    def reading_events(self, limit: int = 20000) -> list[dict[str, Any]]:
        with self._lock:
            events = [event for event in self._history if event["type"] == "READING"]
            return events[-limit:]

    def scan_events(self, limit: int = 20000) -> list[dict[str, Any]]:
        with self._lock:
            events = [event for event in self._history
                      if event["type"] in ("SCAN_START", "SCAN_SAMPLE", "SCAN_END", "SCAN_TOP")]
            return events[-limit:]

    def scan_ids(self) -> list[int]:
        with self._lock:
            return sorted(self._scans, reverse=True)

    def scan_dataset(self, scan_id: int) -> dict[str, Any] | None:
        try:
            value = int(scan_id)
        except (TypeError, ValueError):
            return None
        with self._lock:
            record = self._scans.get(value)
            if not record:
                return None
            start_ms = record.get("start_ms")
            source_samples = list(record.get("samples", []))
            if start_ms is None and source_samples:
                start_ms = _as_int(source_samples[0].get("ms"))
            start_ms = _as_int(start_ms)
            samples = []
            for sample in source_samples:
                ms = _as_int(sample.get("ms"))
                samples.append({
                    "time_ms": max(0, ms - start_ms),
                    "cycle_index": _as_int(sample.get("cycle_index")),
                    "phase": sample.get("phase", "UNKNOWN"),
                    "phase_id": _as_int(sample.get("phase_id")),
                    "pass": sample.get("pass_name", ""),
                    "pass_id": _as_int(sample.get("pass_id")),
                    "pulse_direction": _as_int(sample.get("dir")),
                    "pulse_us": _as_int(sample.get("pulse_us")),
                    "capture_id": _as_int(sample.get("capture_id")),
                    "on_mv": _as_int(sample.get("on_mv")),
                    "off_mv": _as_int(sample.get("off_mv")),
                    "diff_mv": _as_int(sample.get("diff_mv")),
                })
            end_ms = record.get("end_ms")
            last_ms = _as_int(end_ms) if end_ms is not None else (
                _as_int(source_samples[-1].get("ms")) if source_samples else start_ms
            )
            duration_ms = max(0, last_ms - start_ms)
            return {
                "scan_id": value,
                "axis": record.get("axis", self._state["scan_axis"]),
                "pulse_width_us": _as_int(record.get("pulse_us")),
                "mode_id": _as_int(record.get("mode_id")),
                "mode": record.get("mode", "LEGACY"),
                "pass_steps": _as_int(record.get("pass_steps")),
                "top_set_manually": self._state["scan_top_ms"] is not None,
                "top_mark_ms": record.get("top_ms") if record.get("top_ms") is not None else self._state["scan_top_ms"],
                "top_origin": record.get("top_origin") or self._state["scan_top_origin"],
                "start_label": record.get("start_label") or self._state["scan_start_label"],
                "travel_label": record.get("travel_label") or self._state["scan_travel_label"],
                "label_a": self._state["labels"].get("pulse_a", ""),
                "label_b": self._state["labels"].get("pulse_b", ""),
                "direction": (record.get("start_label") or self._state["scan_start_label"]) + " → " +
                             (record.get("travel_label") or self._state["scan_travel_label"]) if
                             (record.get("start_label") or self._state["scan_start_label"]) and
                             (record.get("travel_label") or self._state["scan_travel_label"]) else "",
                "origin": record.get("top_origin") or self._state["scan_top_origin"],
                "started_ms": start_ms,
                "ended_ms": end_ms,
                "duration_ms": duration_ms,
                "reason": record.get("reason"),
                "reason_name": record.get("reason_name"),
                "sample_count": len(samples),
                "samples": samples,
            }

    def scan_analysis(self, scan_id: int) -> dict[str, Any] | None:
        data = self.scan_dataset(scan_id)
        if not data:
            return None
        snapshot = self.state()
        data["analysis"] = analyze_scan(data, snapshot.get("last_raw"), snapshot.get("last_sampling"))
        return data

    def recovery_events(self, limit: int = 20000) -> list[dict[str, Any]]:
        with self._lock:
            events = [event for event in self._history
                      if event["type"] in ("LED", "RECOVER_START", "RECOVER_STEP", "RECOVER_END")]
            return events[-limit:]

    def recovery_ids(self) -> list[int]:
        with self._lock:
            return sorted(self._recoveries, reverse=True)

    def recovery_dataset(self, recover_id: int) -> dict[str, Any] | None:
        try:
            value = int(recover_id)
        except (TypeError, ValueError):
            return None
        with self._lock:
            record = self._recoveries.get(value)
            if not record:
                return None
            source_samples = list(record.get("samples", []))
            start_ms = record.get("start_ms")
            if start_ms is None and source_samples:
                start_ms = _as_int(source_samples[0].get("ms"))
            start_ms = _as_int(start_ms)
            samples = []
            for sample in source_samples:
                ms = _as_int(sample.get("ms"))
                samples.append({
                    "time_ms": max(0, ms - start_ms),
                    "step": _as_int(sample.get("step")),
                    "pulse_direction": _as_int(sample.get("dir")),
                    "period_us": _as_int(sample.get("period_us")),
                    "pulse_us": _as_int(sample.get("pulse_us")),
                    "capture_id": _as_int(sample.get("capture_id")),
                    "diff_mv": _as_int(sample.get("diff_mv")),
                    "filtered_mv": _as_int(sample.get("filtered_mv")),
                    "error_mv": _as_int(sample.get("error_mv")),
                    "p_term_pct": _as_float(sample.get("p_term_pct")),
                    "i_term_pct": _as_float(sample.get("i_term_pct")),
                    "d_term_pct": _as_float(sample.get("d_term_pct")),
                    "output_duty_pct": _as_float(sample.get("output_duty_pct")),
                    "output_us": _as_int(sample.get("output_us", sample.get("pulse_us"))),
                    "stable_count": _as_int(sample.get("stable_count")),
                    "state": sample.get("state"),
                    "state_name": sample.get("state_name"),
                    "overshoot_count": _as_int(sample.get("overshoot_count")),
                })
            end_ms = record.get("end_ms")
            last_ms = _as_int(end_ms) if end_ms is not None else (
                _as_int(source_samples[-1].get("ms")) if source_samples else start_ms
            )
            return {
                "recover_id": value,
                "axis": "up",
                "started_ms": start_ms,
                "ended_ms": end_ms,
                "duration_ms": max(0, last_ms - start_ms),
                "target_mv": _as_int(record.get("target_mv")),
                "kp": _as_float(record.get("kp", record.get("gain", 0))),
                "gain": _as_float(record.get("gain", record.get("kp", 0))),
                "ki": _as_float(record.get("ki", 0)),
                "kd": _as_float(record.get("kd", 0)),
                "up_duty_pct": _as_float(record.get("up_duty_pct")),
                "down_duty_pct": _as_float(record.get("down_duty_pct")),
                "tol_mv": _as_int(record.get("tol_mv")),
                "max_steps": _as_int(record.get("max_steps")),
                "filter_samples": _as_int(record.get("filter_samples", record.get("noise_samples", 0))),
                "noise_samples": _as_int(record.get("noise_samples", record.get("filter_samples", 0))),
                "interval_ms": _as_int(record.get("interval_ms", 20)),
                "stable_steps": _as_int(record.get("stable_steps", 3)),
                "overshoot_count": _as_int(record.get("overshoot_count")),
                "reason": record.get("reason"),
                "reason_name": record.get("reason_name"),
                "sample_count": len(samples),
                "samples": samples,
            }

    def reset(self) -> None:
        with self._lock:
            labels = dict(self._state["labels"])
            manual = dict(self._state["manual"])
            scan_axis = self._state["scan_axis"]
            self._history.clear()
            self._scans.clear()
            self._recoveries.clear()
            self._seq = 0
            self._state = self._default_state()
            self._state["labels"] = labels
            self._state["manual"] = manual
            self._state["scan_axis"] = scan_axis
            self._state["scan"]["axis"] = scan_axis
            self._raw_file.seek(0)
            self._raw_file.truncate()
            self._raw_file.flush()
            self._csv_file.seek(0)
            self._csv_file.truncate()
            self._writer.writeheader()
            self._csv_file.flush()

    def state(self) -> dict[str, Any]:
        with self._lock:
            snapshot = dict(self._state)
            snapshot["counts"] = dict(self._state["counts"])
            snapshot["labels"] = dict(self._state["labels"])
            snapshot["manual"] = dict(self._state["manual"])
            snapshot["last_reading"] = self._copy_value(self._state["last_reading"])
            snapshot["last_raw"] = self._copy_value(self._state["last_raw"])
            snapshot["last_msample"] = self._copy_value(self._state["last_msample"])
            snapshot["last_best"] = self._copy_value(self._state["last_best"])
            snapshot["last_pulse"] = self._copy_value(self._state["last_pulse"])
            snapshot["last_seekdir"] = self._copy_value(self._state["last_seekdir"])
            snapshot["last_sampling"] = self._copy_value(self._state["last_sampling"])
            snapshot["last_acfg"] = self._copy_value(self._state["last_acfg"])
            snapshot["last_done"] = self._copy_value(self._state["last_done"])
            snapshot["last_scan_start"] = self._copy_value(self._state["last_scan_start"])
            snapshot["last_scan_sample"] = self._copy_value(self._state["last_scan_sample"])
            snapshot["last_scan_end"] = self._copy_value(self._state["last_scan_end"])
            snapshot["last_led"] = self._copy_value(self._state["last_led"])
            snapshot["last_recover_start"] = self._copy_value(self._state["last_recover_start"])
            snapshot["last_recover_step"] = self._copy_value(self._state["last_recover_step"])
            snapshot["last_recover_end"] = self._copy_value(self._state["last_recover_end"])
            snapshot["scan"] = dict(self._state["scan"])
            snapshot["recover"] = dict(self._state["recover"])
            return snapshot

    def close(self) -> None:
        with self._lock:
            self._raw_file.close()
            self._csv_file.close()

    def _copy_value(self, value: Any) -> Any:
        if isinstance(value, dict):
            return dict(value)
        if isinstance(value, list):
            return list(value)
        return value

    def _firmware_clock_offset_ms(self) -> float | None:
        candidates = [event for event in self._history
                      if event.get("type") != "SCAN_TOP" and event.get("epoch")
                      and "ms" in event.get("fields", {})]
        if not candidates:
            return None
        latest = max(candidates, key=lambda event: float(event["epoch"]))
        return float(latest["epoch"]) * 1000.0 - _as_int(latest["fields"]["ms"])

    def firmware_clock_ms(self) -> int | None:
        with self._lock:
            offset = self._firmware_clock_offset_ms()
            if offset is None:
                return None
            return round(time.time() * 1000.0 - offset)

    def _update_state(self, event: dict[str, Any]) -> None:
        fields = event["fields"]
        kind = event["kind"]
        event_type = event["type"]

        if event["direction"] in self._state["counts"]:
            self._state["counts"][event["direction"]] += 1
        else:
            self._state["counts"][event["direction"]] = 1
        self._state["events_seen"] = event["seq"]

        if kind == "system":
            if event_type == "CONNECTED":
                self._state["connection"] = "CONNECTED"
            elif event_type == "DISCONNECTED":
                self._state["connection"] = "DISCONNECTED"
            elif event_type == "SERIAL_ERROR":
                self._state["connection"] = "ERROR"
            elif event_type == "LABEL":
                key = fields.get("key")
                if key in self._state["labels"]:
                    self._state["labels"][key] = fields.get("value", "")
            elif event_type == "NOTE":
                self._state["last_note"] = fields.get("text", "")
            elif event_type == "SCAN_AXIS":
                axis = fields.get("axis", "vertical")
                if axis not in ("vertical", "horizontal"):
                    axis = "vertical"
                self._state["scan_axis"] = axis
                self._state["scan"]["axis"] = axis
            elif event_type == "SCAN_TOP":
                top_ms = _as_int(fields.get("ms"))
                origin = str(fields.get("origin", "")).strip().upper()
                if origin not in ("LEFT", "RIGHT", "UP", "DOWN"):
                    origin = ""
                if top_ms > 1_000_000_000_000:
                    offset = self._firmware_clock_offset_ms()
                    if offset is not None:
                        top_ms = round(float(event["epoch"]) * 1000.0 - offset)
                        fields["ms"] = top_ms
                        fields["raw"] = f"SCAN_TOP,{top_ms},{origin}"
                        event["raw"] = f"SCAN_TOP,{top_ms},{origin}"
                self._state["scan_top_ms"] = top_ms
                self._state["scan_top_origin"] = origin
                self._state["scan"]["top_mark_ms"] = top_ms
                self._state["scan"]["top_mark_origin"] = origin
                current_scan_id = _as_int(self._state["scan"].get("id"))
                if current_scan_id and current_scan_id in self._scans and self._state["scan"].get("active"):
                    self._scans[current_scan_id]["top_ms"] = top_ms
                    self._scans[current_scan_id]["top_origin"] = origin
            elif event_type == "SCAN_DIR":
                axis = fields.get("axis", "vertical")
                if axis not in ("vertical", "horizontal"):
                    axis = "vertical"
                start = str(fields.get("start", "")).strip().upper()
                travel = str(fields.get("travel", "")).strip().upper()
                valid = ("UP", "DOWN") if axis == "vertical" else ("LEFT", "RIGHT")
                start = start if start in valid else ""
                travel = travel if travel in valid else ""
                if start and travel and start != travel:
                    self._state["scan_axis"] = axis
                    self._state["scan"]["axis"] = axis
                    self._state["scan_start_label"] = start
                    self._state["scan_travel_label"] = travel
                    self._state["scan"]["start_label"] = start
                    self._state["scan"]["travel_label"] = travel
                    current_scan_id = _as_int(self._state["scan"].get("id"))
                    if current_scan_id and current_scan_id in self._scans and self._state["scan"].get("active"):
                        self._scans[current_scan_id]["start_label"] = start
                        self._scans[current_scan_id]["travel_label"] = travel

        elif event_type == "MODE":
            self._state["mode_id"] = fields.get("mode_id", 0)
            self._state["mode"] = fields.get("mode", MODE_NAMES.get(self._state["mode_id"], "UNKNOWN"))

        elif event_type == "STATUS":
            self._state["mode_id"] = fields.get("mode_id", self._state["mode_id"])
            self._state["mode"] = MODE_NAMES.get(self._state["mode_id"], self._state["mode"])
            self._state["status_id"] = fields.get("status_id", self._state["status_id"])
            self._state["status"] = STATUS_NAMES.get(self._state["status_id"], self._state["status"])
            for key in ("on_mv", "off_mv", "diff_mv", "max_mv"):
                if key in fields:
                    self._state[key] = fields[key]

        elif event_type == "READING":
            self._state["last_reading"] = dict(fields)
            self._state["capture_id"] = fields.get("capture_id", self._state["capture_id"])
            for key in ("on_mv", "off_mv", "diff_mv"):
                if key in fields:
                    self._state[key] = fields[key]

        elif event_type == "RAW":
            self._state["last_raw"] = {
                "capture_id": fields.get("capture_id", 0),
                "count": fields.get("count", 0),
                "values": list(fields.get("values", [])),
                "phases": list(fields.get("phases", [])),
                "valid": list(fields.get("valid", [])),
                "dt_us": fields.get("dt_us", 0),
            }

        elif event_type == "MANUAL":
            self._state["manual"] = dict(fields)

        elif event_type == "LED":
            on = bool(fields.get("on"))
            self._state["led_on"] = on
            self._state["last_led"] = dict(fields)
            self._state["manual"]["mod_on"] = on

        elif event_type == "MSAMPLE":
            self._state["last_msample"] = dict(fields)
            self._state["capture_id"] = fields.get("capture_id", self._state["capture_id"])

        elif event_type == "BEST":
            self._state["last_best"] = dict(fields)
            for key in ("best_mv", "best_pos_us", "pos_us"):
                if key in fields:
                    self._state[key] = fields[key]

        elif event_type == "MAX":
            self._state["max_mv"] = fields.get("max_mv", self._state["max_mv"])

        elif event_type == "PULSE":
            self._state["last_pulse"] = dict(fields)

        elif event_type == "SEEKDIR":
            self._state["last_seekdir"] = dict(fields)

        elif event_type == "SAMPLING":
            self._state["last_sampling"] = dict(fields)

        elif event_type == "ACFG":
            self._state["last_acfg"] = dict(fields)

        elif event_type == "DONE":
            self._state["last_done"] = dict(fields)

        elif event_type == "SCAN_START":
            scan_id = _as_int(fields.get("scan_id"))
            self._scans[scan_id] = {
                "id": scan_id,
                "axis": self._state["scan_axis"],
                "start_ms": _as_int(fields.get("ms")),
                "pulse_us": _as_int(fields.get("pulse_us")),
                "mode_id": _as_int(fields.get("mode_id")),
                "mode": fields.get("mode", "LEGACY"),
                "pass_steps": _as_int(fields.get("pass_steps")),
                "top_ms": self._state["scan_top_ms"],
                "top_origin": self._state["scan_top_origin"],
                "start_label": self._state["scan_start_label"],
                "travel_label": self._state["scan_travel_label"],
                "samples": [],
                "end_ms": None,
                "reason": None,
                "reason_name": None,
            }
            self._state["last_scan_start"] = dict(fields)
            self._state["last_scan_sample"] = None
            self._state["last_scan_end"] = None
            self._state["scan"] = {
                "active": True,
                "id": scan_id,
                "axis": self._state["scan_axis"],
                "pulse_us": _as_int(fields.get("pulse_us")),
                "phase": None,
                "pass": "",
                "pass_id": 0,
                "mode": fields.get("mode", "LEGACY"),
                "mode_id": _as_int(fields.get("mode_id")),
                "pass_steps": _as_int(fields.get("pass_steps")),
                "cycle_index": 0,
                "sample_count": 0,
                "top_mark_ms": self._state["scan_top_ms"],
                "top_mark_origin": self._state["scan_top_origin"],
                "start_label": self._state["scan_start_label"],
                "travel_label": self._state["scan_travel_label"],
            }

        elif event_type == "SCAN_SAMPLE":
            scan_id = _as_int(fields.get("scan_id"))
            record = self._scans.setdefault(scan_id, {
                "id": scan_id,
                "start_ms": 0,
                "pulse_us": _as_int(fields.get("pulse_us")),
                "mode_id": 0,
                "mode": "LEGACY",
                "pass_steps": 0,
                "samples": [],
                "end_ms": None,
                "reason": None,
                "reason_name": None,
            })
            record["samples"].append(dict(fields))
            if not record.get("pulse_us"):
                record["pulse_us"] = _as_int(fields.get("pulse_us"))
            self._state["last_scan_sample"] = dict(fields)
            scan_state = self._state["scan"]
            scan_state["active"] = True
            scan_state["id"] = scan_id
            scan_state["pulse_us"] = _as_int(fields.get("pulse_us"))
            scan_state["phase"] = fields.get("phase")
            scan_state["pass"] = fields.get("pass_name", "")
            scan_state["pass_id"] = _as_int(fields.get("pass_id"))
            scan_state["cycle_index"] = _as_int(fields.get("cycle_index"))
            scan_state["sample_count"] = len(record["samples"])

        elif event_type == "SCAN_END":
            scan_id = _as_int(fields.get("scan_id"))
            record = self._scans.setdefault(scan_id, {
                "id": scan_id,
                "start_ms": 0,
                "pulse_us": 0,
                "mode_id": 0,
                "mode": "LEGACY",
                "pass_steps": 0,
                "samples": [],
                "end_ms": None,
                "reason": None,
                "reason_name": None,
            })
            record["end_ms"] = _as_int(fields.get("ms"))
            record["reason"] = _as_int(fields.get("reason"))
            record["reason_name"] = fields.get("reason_name")
            self._state["last_scan_end"] = dict(fields)
            self._state["scan"]["active"] = False
            self._state["scan"]["sample_count"] = _as_int(fields.get("sample_count"))

        elif event_type == "RECOVER_START":
            recover_id = _as_int(fields.get("recover_id"))
            kp = fields.get("kp", fields.get("gain", 0))
            up_duty = _as_float(fields.get("up_duty_pct"))
            down_duty = _as_float(fields.get("down_duty_pct"))
            self._recoveries[recover_id] = {
                "id": recover_id,
                "start_ms": _as_int(fields.get("ms")),
                "target_mv": _as_int(fields.get("target_mv")),
                "kp": kp,
                "gain": fields.get("gain", kp),
                "ki": fields.get("ki", 0),
                "kd": fields.get("kd", 0),
                "up_duty_pct": up_duty,
                "down_duty_pct": down_duty,
                "tol_mv": _as_int(fields.get("tol_mv")),
                "max_steps": _as_int(fields.get("max_steps")),
                "filter_samples": _as_int(fields.get("filter_samples", fields.get("noise_samples", 0))),
                "noise_samples": _as_int(fields.get("noise_samples", fields.get("filter_samples", 0))),
                "interval_ms": _as_int(fields.get("interval_ms", 20)),
                "stable_steps": _as_int(fields.get("stable_steps", 3)),
                "overshoot_count": 0,
                "samples": [],
                "end_ms": None,
                "reason": None,
                "reason_name": None,
            }
            self._state["last_recover_start"] = dict(fields)
            self._state["last_recover_step"] = None
            self._state["last_recover_end"] = None
            self._state["recover"] = {
                "active": True,
                "id": recover_id,
                "pulse_us": int(up_duty * 1000.0 + 0.5),
                "period_us": 100000,
                "duty_pct": up_duty,
                "step_count": 0,
                "target_mv": _as_int(fields.get("target_mv")),
                "kp": kp,
                "gain": fields.get("gain", kp),
                "ki": fields.get("ki", 0),
                "kd": fields.get("kd", 0),
                "up_duty_pct": up_duty,
                "down_duty_pct": down_duty,
                "tol_mv": _as_int(fields.get("tol_mv")),
                "max_steps": _as_int(fields.get("max_steps")),
                "filter_samples": _as_int(fields.get("filter_samples", fields.get("noise_samples", 0))),
                "noise_samples": _as_int(fields.get("noise_samples", fields.get("filter_samples", 0))),
                "interval_ms": _as_int(fields.get("interval_ms", 20)),
                "stable_steps": _as_int(fields.get("stable_steps", 3)),
                "overshoot_count": 0,
                "reason": None,
                "reason_name": None,
                "diff_mv": 0,
            }

        elif event_type == "RECOVER_STEP":
            recover_id = _as_int(fields.get("recover_id"))
            record = self._recoveries.setdefault(recover_id, {
                "id": recover_id,
                "start_ms": 0,
                "target_mv": 0,
                "kp": 0,
                "gain": 0,
                "ki": 0,
                "kd": 0,
                "up_duty_pct": 0,
                "down_duty_pct": 0,
                "tol_mv": 0,
                "max_steps": 0,
                "filter_samples": 0,
                "noise_samples": 0,
                "interval_ms": 20,
                "stable_steps": 3,
                "overshoot_count": 0,
                "samples": [],
                "end_ms": None,
                "reason": None,
                "reason_name": None,
            })
            record["samples"].append(dict(fields))
            record["overshoot_count"] = _as_int(fields.get("overshoot_count"))
            self._state["last_recover_step"] = dict(fields)
            recover_state = self._state["recover"]
            recover_state["active"] = True
            recover_state["id"] = recover_id
            recover_state["pulse_us"] = _as_int(fields.get("pulse_us"))
            recover_state["period_us"] = _as_int(fields.get("period_us"))
            recover_state["duty_pct"] = _as_float(fields.get("output_duty_pct"))
            recover_state["step_count"] = len(record["samples"])
            recover_state["diff_mv"] = _as_int(fields.get("diff_mv"))
            recover_state["filtered_mv"] = _as_int(fields.get("filtered_mv"))
            recover_state["error_mv"] = _as_int(fields.get("error_mv"))
            recover_state["state"] = fields.get("state_name")
            recover_state["stable_count"] = _as_int(fields.get("stable_count"))
            recover_state["overshoot_count"] = _as_int(fields.get("overshoot_count"))

        elif event_type == "RECOVER_END":
            recover_id = _as_int(fields.get("recover_id"))
            record = self._recoveries.setdefault(recover_id, {
                "id": recover_id,
                "start_ms": 0,
                "target_mv": 0,
                "kp": 0,
                "gain": 0,
                "ki": 0,
                "kd": 0,
                "up_duty_pct": 0,
                "down_duty_pct": 0,
                "tol_mv": 0,
                "max_steps": 0,
                "filter_samples": 0,
                "noise_samples": 0,
                "interval_ms": 20,
                "stable_steps": 3,
                "overshoot_count": 0,
                "samples": [],
                "end_ms": None,
                "reason": None,
                "reason_name": None,
            })
            record["end_ms"] = _as_int(fields.get("ms"))
            record["reason"] = _as_int(fields.get("reason"))
            record["reason_name"] = fields.get("reason_name")
            record["overshoot_count"] = _as_int(fields.get("overshoot_count"))
            self._state["last_recover_end"] = dict(fields)
            self._state["recover"]["active"] = False
            self._state["recover"]["step_count"] = _as_int(fields.get("step_count"))
            self._state["recover"]["reason"] = _as_int(fields.get("reason"))
            self._state["recover"]["reason_name"] = fields.get("reason_name")
            self._state["recover"]["diff_mv"] = _as_int(fields.get("diff_mv"))
            self._state["recover"]["overshoot_count"] = _as_int(fields.get("overshoot_count"))

        elif kind == "command":
            self._state["last_command"] = fields.get("cmd")

        elif kind in ("ack", "error"):
            self._state["last_response"] = {"kind": kind, "cmd": fields.get("cmd")}
