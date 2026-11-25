from __future__ import annotations

import csv
import json
import queue
import threading
from collections import deque
from datetime import datetime
from pathlib import Path
from typing import Any

from parser import event_json, parse_line
from serial_manager import SerialLine

MODE_NAMES = {0: "SAMPLE", 1: "HILL"}
STATUS_NAMES = {0: "IDLE", 1: "SAMPLING", 2: "SEEKING", 3: "CLIMBING", 4: "DONE"}


class SessionStore:
    def __init__(self, log_dir: str = "logs", history_limit: int = 20000):
        self._lock = threading.RLock()
        self._history: deque[dict[str, Any]] = deque(maxlen=history_limit)
        self._subscribers: set[queue.Queue] = set()
        self._seq = 0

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

        self._state: dict[str, Any] = {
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
            "last_done": None,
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
            snapshot["last_done"] = self._copy_value(self._state["last_done"])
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
            }

        elif event_type == "MANUAL":
            self._state["manual"] = dict(fields)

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

        elif event_type == "DONE":
            self._state["last_done"] = dict(fields)

        elif kind == "command":
            self._state["last_command"] = fields.get("cmd")

        elif kind in ("ack", "error"):
            self._state["last_response"] = {"kind": kind, "cmd": fields.get("cmd")}
